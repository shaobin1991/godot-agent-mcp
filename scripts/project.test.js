import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { launchEditor, observeStartup, projectFiles, usage, editorLog } from '../build/project.js';

test('filtered pages exclude caches, ignored folders and redirected directories', async t => {
  const base = await mkdtemp(join(tmpdir(), 'Godot test-'));
  t.after(() => rm(base, { recursive: true }));
  const projectPath = join(base, '界面');
  for (const sub of ['', '.godot', 'hidden', '子目录', 'node_modules']) {
    await mkdir(join(projectPath, sub), { recursive: true });
  }
  await writeFile(join(base, 'outside.gd'), '');
  await symlink(base, join(projectPath, 'link'), 'junction');
  await assert.rejects(projectFiles({ projectPath }));
  for (const name of ['project.godot', '.godot/tmp.gd', 'hidden/.gdignore', 'hidden/tmp.gd',
    'node_modules/x.gd', '子目录/b.tscn', 'a.scn', 'x.gd', 'x.gd.uid', 'y.cs', 'x.tres', 'y.res', 'x.png.import']) {
    await writeFile(join(projectPath, name), '');
  }
  const list = args => projectFiles({ projectPath, ...args });
  assert.equal((await list({})).total, 7);
  assert.deepEqual((await list({ kind: 'script' })).files, ['res://x.gd', 'res://y.cs']);
  assert.deepEqual((await list({ kind: 'resource' })).files, ['res://x.tres', 'res://y.res']);
  const first = await list({ kind: 'scene', limit: 1 });
  assert.deepEqual(first.files, ['res://a.scn']);
  const cursor = first.nextCursor;
  assert.deepEqual(await list({ cursor, kind: 'scene' }),
    { files: ['res://子目录/b.tscn'], nextCursor: null, total: 2 });
  for (const args of [{ cursor }, { cursor: 'invalid' }, { limit: 0 }, { limit: 201 }, { kind: 'unknown' }]) {
    await assert.rejects(list(args));
  }
  await writeFile(join(projectPath, 'new.tscn'), '');
  await assert.rejects(list({ cursor, kind: 'scene' }), /stale/);
});

test('missing executable rejects instead of reporting success', async () => {
  await assert.rejects(launchEditor(join(tmpdir(), 'no-such-editor.exe'), '.'), /spawn failed/);
});

function observe(t, code, wait = 1000) {
  const child = spawn(process.execPath, ['-e', code], { stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill();
  });
  return observeStartup(child, wait);
}

test('early exit preserves bounded stderr and exit code', async t => {
  // These children exit on their own. Bound a hung fixture without timing Node startup.
  const exitDeadline = 10000;
  await assert.rejects(observe(t, "console.error('x'.repeat(10000) + 'bad scene'); process.exitCode = 7", exitDeadline), e =>
    e.message.length < 4300 && e.message.includes('startup: 7') && e.message.includes('bad scene'));
  await assert.rejects(observe(t, "console.log('done')", exitDeadline), /startup: 0/);
});

test('a live process is not proof of readiness', async t => {
  const status = await observe(t, "console.log('loading'); setTimeout(()=>{},10000)");
  assert.match(status, /readiness unverified/);
  assert.match(status, /loading/);
  const pid = Number(status.match(/PID (\d+)/)[1]);
  const log = editorLog({ pid });
  assert.match(log.text, /loading/);
  assert.equal(editorLog({ pid, cursor: log.nextCursor }).text, '');
  assert.throws(() => editorLog({ pid, cursor: -1 }));
});

test('startup script errors survive noisy logs while the editor remains running', async t => {
  await assert.rejects(observe(t, "console.error('SCRIPT ERROR: missing function'); console.error('x'.repeat(9000)); setTimeout(()=>{},10000)"),
    /still running[\s\S]*missing function/);
});

test('launch_editor returns a tool error on early exit and keeps MCP usable', async t => {
  const projectPath = await mkdtemp(join(tmpdir(), 'early exit-'));
  t.after(() => rm(projectPath, { recursive: true }));
  await writeFile(join(projectPath, 'project.godot'), 'config_version=5');
  const client = new Client({ name: 'startup-test', version: '1' });
  const env = { ...process.env, GODOT_PATH: process.execPath };
  delete env.GODOT_AGENT_ROOT;
  // Node accepts --version but rejects the editor arguments.
  const args = [fileURLToPath(new URL('../build/index.js', import.meta.url))];
  await client.connect(new StdioClientTransport({ command: process.execPath, args, env, stderr: 'ignore' }));
  try {
    const result = await client.callTool({ name: 'launch_editor', arguments: { projectPath } });
    assert.ok(result.isError);
    assert.match(result.content[0].text, /exited during startup/);
    const page = await client.callTool({ name: 'list_project_files', arguments: { projectPath } });
    assert.deepEqual(JSON.parse(page.content[0].text).files, ['res://project.godot']);
  } finally {
    await client.close();
  }
});

test('usage distinguishes text from image payloads', () => {
  assert.deepEqual(usage({}, [{ type: 'text', text: '日志' }, { type: 'image', data: 'AQID' }]),
    { requestBytes: 2, textBytes: 6, imageBytes: 3, estimatedTextTokens: 2 });
});
