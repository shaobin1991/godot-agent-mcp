import { spawn, ChildProcessWithoutNullStreams } from 'node:child_process';
import { createInterface } from 'node:readline';
import { join, resolve } from 'node:path';
import { existsSync } from 'node:fs';
import { ToolSchema, type Tool, type CallToolResult } from '@modelcontextprotocol/sdk/types.js';

// Bound the entire serialized frame, including UTF-8 expansion and its newline.
const MAX_PIPE_BYTES = 32 * 1024 * 1024;

type Waiting = { resolve: (value: any) => void; reject: (error: Error) => void };

/** One private runtime per client. Only the TypeScript server speaks MCP. */
export class Runtime {
  constructor(private readonly timeoutMs = 300_000) {}

  private child?: ChildProcessWithoutNullStreams;
  private waiting = new Map<number, Waiting>();
  private next = 0;
  private failure?: Error;
  private clearBackpressure?: () => void;
  tools: Tool[] = [];

  async start(editor: string) {
    const configured = process.env.GODOT_AGENT_ROOT;
    if (!configured) return;
    const root = resolve(configured);
    const windows = process.platform === 'win32';
    if ((!windows && process.platform !== 'linux') || process.arch !== 'x64')
      throw new Error('Paired mode requires Windows x64 or Linux x64.');
    const expected = join(root, 'bin', windows
      ? 'godot.windows.editor.x86_64.agent_editor.exe'
      : 'godot.linuxbsd.editor.x86_64.agent_editor');
    const python = windows
      ? join(root, '.venv', 'Scripts', 'python.exe')
      : join(root, '.venv', 'bin', 'python');
    const bridge = join(root, 'agent', 'tools', 'runtime_bridge.py');
    const matches = windows ? resolve(editor).toLowerCase() === expected.toLowerCase() : resolve(editor) === expected;
    if (!matches ||
        ![expected, python, bridge].every(existsSync)) {
      throw new Error('Check GODOT_AGENT_ROOT, its Python environment and the matching GODOT_PATH.');
    }
    const args = [bridge];
    if (process.argv.includes('--diagnostics')) args.push('--diagnostics');
    const child = this.child = spawn(python, args, { cwd: root, windowsHide: true });
    child.stderr.pipe(process.stderr, { end: false });
    child.on('error', error => this.fail(error));
    child.stdin.on('error', error => this.fail(error));
    child.on('close', () => this.fail(new Error('Runtime closed. Reconnect to start a new session.')));
    createInterface({ input: child.stdout, crlfDelay: Infinity }).on('line', line => {
      try {
        this.receive(JSON.parse(line));
      } catch (error) {
        this.fail(error as Error);
        this.close();
      }
    });
    try {
      const catalog = await this.request({ op: 'catalog' });
      this.tools = catalog.map((entry: unknown) => ToolSchema.parse(entry));
      if (new Set(this.tools.map(t => t.name)).size !== this.tools.length)
        throw new Error('Duplicate runtime tool');
    } catch (error) {
      this.close();
      throw error;
    }
  }

  private receive(reply: {id: number, error?: string, result?: unknown}) {
    if (!Number.isSafeInteger(reply.id) || reply.id < 1 || reply.id > this.next)
      throw new Error('Unexpected runtime response ID');
    // IDs are never reused. A cancelled or expired call may still finish in Python.
    const item = this.waiting.get(reply.id);
    if (!item) return;
    if (reply.error !== undefined) item.reject(new Error(reply.error));
    else item.resolve(reply.result);
  }

  private pauseWrites(child: ChildProcessWithoutNullStreams) {
    // write(false) already accepted this frame. Never enqueue a second copy.
    const resume = () => {
      clearTimeout(timer);
      child.stdin.off('drain', resume);
      this.clearBackpressure = undefined;
    };
    const timer = setTimeout(() => {
      this.fail(new Error('Runtime pipe stalled. Reconnect and check state before retrying.'));
      child.stdin.destroy();
      child.kill();
    }, this.timeoutMs);
    timer.unref();
    this.clearBackpressure = resume;
    child.stdin.once('drain', resume);
  }

  private fail(error: Error) {
    this.clearBackpressure?.();
    this.failure = error;
    for (const pending of this.waiting.values()) pending.reject(error);
    this.waiting.clear();
  }

  private request(message: object, signal?: AbortSignal): Promise<any> {
    if (signal?.aborted) return Promise.reject(new Error('Runtime request cancelled before dispatch'));
    if (this.failure) return Promise.reject(this.failure);
    const child = this.child;
    if (!child || this.waiting.size >= 64 || this.clearBackpressure || child.stdin.writableNeedDrain)
      return Promise.reject(new Error('Runtime unavailable or busy. Request not dispatched.'));
    const id = ++this.next;
    const data = JSON.stringify({ id, ...message }) + '\n';
    if (Buffer.byteLength(data) + (child.stdin.writableLength ?? 0) > MAX_PIPE_BYTES)
      return Promise.reject(new Error('Runtime pipe exceeds 32 MiB. Request not dispatched.'));
    return new Promise((resolve, reject) => {
      const stop = (reason: string) => {
        this.waiting.get(id)?.reject(new Error(
          `Runtime request ${reason}. Work may still finish. Check state before retrying.`));
      };
      const abort = () => stop('cancelled');
      const timer = setTimeout(() => stop('timed out'), this.timeoutMs);
      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', abort);
        this.waiting.delete(id);
      };
      this.waiting.set(id, {
        resolve(value) { cleanup(); resolve(value); },
        reject(error) { cleanup(); reject(error); },
      });
      signal?.addEventListener('abort', abort, { once: true });
      try {
        if (child.stdin.write(data) === false) this.pauseWrites(child);
      } catch (error) {
        cleanup();
        reject(error);
      }
    });
  }

  async call(name: string, args: Record<string, unknown> = {}, signal?: AbortSignal): Promise<CallToolResult> {
    try {
      return await this.request({ op: 'call', name, arguments: args }, signal);
    } catch (error) {
      return { isError: true, content: [{ type: 'text', text: String(error) }] };
    }
  }

  close() {
    const child = this.child;
    if (!child) return;
    this.child = undefined;
    this.fail(new Error('Runtime is shutting down'));
    child.stdin.end();
    const timer = setTimeout(() => child.kill(), 10000);
    timer.unref();
    child.once('close', () => clearTimeout(timer));
  }
}
