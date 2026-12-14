import { spawn, type ChildProcessByStdio } from 'node:child_process';
import type { Readable } from 'node:stream';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, constants, lstat, opendir, realpath, unlink } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

const groups = {
  scene: ['.tscn', '.scn'],
  script: ['.gd', '.cs'],
  resource: ['.res', '.tres'],
};

export const discovery = {
  name: 'list_project_files',
  description: 'List res:// paths in a Godot project. Optional kind filters scenes, scripts or serialized resources. Pass nextCursor as cursor for more.',
  inputSchema: {
    type: 'object' as const,
    properties: {
      projectPath: { type: 'string' },
      kind: { type: 'string', enum: ['all', ...Object.keys(groups)], default: 'all' },
      limit: { type: 'integer', minimum: 1, maximum: 200, default: 50 },
      cursor: { type: 'string' },
    },
    required: ['projectPath'],
    additionalProperties: false,
  },
};

export async function projectFiles(args: Record<string, unknown>) {
  const { projectPath, kind = 'all', limit = 50, cursor } = args;
  if (Object.keys(args).some(k => !Object.hasOwn(discovery.inputSchema.properties, k)) ||
      typeof projectPath !== 'string' || !projectPath.trim() ||
      typeof kind !== 'string' || !discovery.inputSchema.properties.kind.enum.includes(kind) ||
      typeof limit !== 'number' || !Number.isInteger(limit) || limit < 1 || limit > 200 ||
      (cursor !== undefined && typeof cursor !== 'string')) {
    throw new Error('Invalid projectPath, kind, limit or cursor');
  }
  const root = resolve(projectPath);
  if ((await lstat(root)).isSymbolicLink() || !(await lstat(join(root, 'project.godot'))).isFile()) {
    throw new Error('Expected a project directory with a regular project.godot');
  }
  const base = await realpath(root);
  const files: string[] = [];
  const pending = [''];
  let scanned = 0;
  while (pending.length) {
    const prefix = pending.pop()!;
    const folder = resolve(base, prefix);
    // Windows directory junctions can be reported as directories by opendir.
    if (await realpath(folder) !== folder) {
      if (prefix) continue;
      throw new Error('Project directory changed during scan');
    }
    if (prefix) {
      try {
        await lstat(join(folder, '.gdignore'));
        continue;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    for await (const entry of await opendir(folder)) {
      if (++scanned > 100000) throw new Error('Project scan exceeded 100000 entries');
      const name = entry.name;
      if (name.startsWith('.') || entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!['node_modules', '__pycache__'].includes(name)) pending.push(prefix + name + '/');
      } else if (entry.isFile()) {
        const ext = extname(name).toLowerCase();
        if (ext === '.uid' || ext === '.import') continue;
        if (kind === 'all' || groups[kind as keyof typeof groups].includes(ext)) {
          files.push('res://' + prefix + name);
        }
      }
    }
  }
  files.sort();
  const digest = createHash('sha256').update(JSON.stringify([base, kind, files])).digest('hex');
  let offset = 0;
  if (cursor !== undefined) {
    const match = /^([a-f0-9]{64}):([1-9][0-9]{0,5})$/.exec(cursor);
    if (!match || match[1] !== digest || Number(match[2]) >= files.length) {
      throw new Error('Invalid or stale cursor. Restart without cursor.');
    }
    offset = Number(match[2]);
  }
  const end = offset + limit;
  return { files: files.slice(offset, end), total: files.length,
    nextCursor: end < files.length ? digest + ':' + end : null };
}

// Observe only early startup. Keep draining pipes after replying so the editor cannot block on output.
export function launchEditor(binary: string, project: string, observeMs = 2000) {
  const child = spawn(binary, ['-e', '--path', resolve(project)], { stdio: ['ignore', 'pipe', 'pipe'] });
  return observeStartup(child, observeMs);
}

export function observeStartup(child: ChildProcessByStdio<null, Readable, Readable>, observeMs: number) {
  return new Promise<string>((resolveLaunch, reject) => {
    let timer: NodeJS.Timeout | undefined;
    let finished = false;
    const record = { pid: child.pid, running: true, tail: '', received: 0, exit: '' };
    let log = '';
    let firstError = '';
    const collect = (chunk: string) => {
      record.received += chunk.length;
      record.tail = (record.tail + chunk).slice(-16384);
      if (finished) return;
      const combined = log + chunk;
      firstError ||= combined.match(/(?:^|\n)\s*(?:(?:SCRIPT |USER )?ERROR|FATAL):[^\r\n]*/i)?.[0].trim().slice(0, 512) ?? '';
      log = combined.slice(-4096);
    };
    for (const stream of [child.stdout, child.stderr]) {
      stream.setEncoding('utf8');
      stream.on('data', collect);
      stream.on('error', error => collect(error.message));
    }
    const finish = (failure?: string) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      const details = log.trim() ? '\nStartup output (tail)\n' + log.trim() : '';
      log = '';
      const cause = firstError && !details.includes(firstError) ? '\n' + firstError : '';
      if (failure) reject(new Error(failure + cause + details));
      else resolveLaunch('Editor process running (PID ' + child.pid + '). Project readiness unverified.' + details);
    };
    child.once('error', error => finish('Editor spawn failed: ' + error.message));
    child.once('spawn', () => {
      if (child.pid) {
        if (editors.size >= 8) editors.delete(editors.keys().next().value!);
        editors.set(child.pid, record);
      }
      timer = setTimeout(() => {
        if (child.exitCode !== null || child.signalCode !== null) {
          finish('Editor exited during startup: ' + (child.signalCode ?? child.exitCode));
        } else if (firstError) {
          finish('Editor still running (PID ' + child.pid + ') but reported an error.');
        } else finish();
      }, observeMs);
    });
    child.once('close', (code, signal) => {
      record.running = false;
      record.exit = String(signal ?? code);
      finish('Editor exited during startup: ' + record.exit);
    });
  });
}

const editors = new Map<number, { running: boolean; tail: string; received: number; exit: string }>();

export const editorLogTool = {
  name: 'editor_log',
  description: 'Poll bounded stdout and stderr for a launch_editor PID on this connection.',
  inputSchema: { type: 'object' as const, properties: {
    pid: { type: 'integer' }, cursor: { type: 'integer', minimum: 0 },
  }, required: ['pid'], additionalProperties: false },
};

export function editorLog({ pid, cursor }: Record<string, unknown>) {
  const record = typeof pid === 'number' && editors.get(pid);
  if (!record) throw new Error('Unknown or expired editor PID');
  const start = record.received - record.tail.length;
  const from = cursor ?? start;
  if (typeof from !== 'number' || !Number.isInteger(from) || from < 0 || from > record.received) {
    throw new Error('Invalid editor log cursor');
  }
  return { pid, running: record.running, exit: record.exit, nextCursor: record.received,
    truncated: ((cursor ?? 0) as number) < start, text: record.tail.slice(Math.max(0, from - start)) };
}

export const attachTool = {
  name: 'attach_csharp_script',
  description: 'Attach a compiled C# script in a trusted .NET project and save a new root-level scene. Use . for the root node.',
  inputSchema: { type: 'object' as const, properties: {
    projectPath: { type: 'string' }, scenePath: { type: 'string' }, scriptPath: { type: 'string' },
    nodePath: { type: 'string' }, newPath: { type: 'string' },
  }, required: ['projectPath', 'scenePath', 'scriptPath', 'newPath'], additionalProperties: false },
};

export async function attachScript(args: Record<string, unknown>,
  run: (params: Record<string, string>, root: string) => Promise<{stdout: string; stderr: string}>) {
  const { projectPath, nodePath = '.', newPath } = args;
  if (typeof projectPath !== 'string' || !projectPath.trim() || typeof nodePath !== 'string' ||
      !nodePath || nodePath.startsWith('/') || nodePath.includes(':') || nodePath.includes('..') ||
      typeof newPath !== 'string' || !/^[\p{L}\p{N}_ -]+\.tscn$/u.test(newPath)) throw new Error('Invalid project, node or new scene name');
  const root = await realpath(projectPath);
  if (!(await lstat(join(root, 'project.godot'))).isFile()) throw new Error('Expected project.godot');
  async function resource(value: unknown, suffix: string) {
    if (typeof value !== 'string') throw new Error('Expected scene and script paths');
    const path = value.replace(/^res:\/\//, '');
    if (!path.endsWith(suffix) || path.includes(':') || path.includes('\\') ||
        path.split('/').some(part => !part || part.startsWith('.'))) throw new Error('Invalid resource path');
    const file = join(root, path);
    if (await realpath(file) !== file || !(await lstat(file)).isFile()) throw new Error('Expected local project file');
    return 'res://' + path;
  }
  const scenePath = await resource(args.scenePath, '.tscn');
  const scriptPath = await resource(args.scriptPath, '.cs');
  const temp = 'agent_' + randomUUID() + '.tscn';
  try {
    const result = await run({ scenePath, scriptPath, nodePath, output: 'res://' + temp }, root);
    if (result.stderr.trim() || !result.stdout.includes('AGENT_SCRIPT_VERIFIED')) {
      throw new Error(result.stderr.slice(-2048) || 'Script could not be verified. Build the .NET project first.');
    }
    await copyFile(join(root, temp), join(root, newPath), constants.COPYFILE_EXCL);
    return { scene: 'res://' + newPath, nodePath, scriptPath };
  } finally {
    await unlink(join(root, temp)).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

export function usage(args: unknown, content: Array<{type: string; text?: string; data?: string}>) {
  const requestBytes = Buffer.byteLength(JSON.stringify(args ?? {}));
  let textBytes = 0, imageBytes = 0;
  for (const part of content) {
    if (part.type === 'text') textBytes += Buffer.byteLength(part.text || '');
    if (part.type === 'image') imageBytes += Buffer.byteLength(part.data || '', 'base64');
  }
  return { requestBytes, textBytes, imageBytes, estimatedTextTokens: Math.ceil((requestBytes + textBytes) / 4) };
}
