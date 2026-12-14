import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

assert.ok(process.env.GODOT_PATH, 'Set GODOT_PATH to the editor executable.');
const client = new Client({ name: 'connection-check', version: '0.1.0' });
const args = [fileURLToPath(new URL('../build/index.js', import.meta.url))];
const paired = Boolean(process.env.GODOT_AGENT_ROOT);
const scratch = await mkdtemp(join(tmpdir(), 'mcp-check-'));
const env = { ...process.env, GODOT_AGENT_ARTIFACT_ROOT: scratch };
try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args, env }));
  const { tools } = await client.listTools();
  const names = new Set(tools.map(tool => tool.name));
  assert.equal(names.size, tools.length);
  assert.equal(names.size, paired ? 32 : 17);
  assert.equal(names.has('engine_session_control'), paired);
  assert.ok(names.has('add_node') && names.has('save_scene'));
  const projectPath = await mkdtemp(join(tmpdir(), 'project check-'));
  try {
    await writeFile(join(projectPath, 'project.godot'), 'config_version=5');
    await writeFile(join(projectPath, 'level.tscn'), '[gd_scene format=3]');
    const result = await client.callTool({ name: 'list_project_files', arguments: { projectPath, kind: 'scene' } });
    assert.deepEqual(JSON.parse(result.content[0].text).files, ['res://level.tscn']);
  } finally {
    await rm(projectPath, { recursive: true });
  }
  const version = await client.callTool({ name: 'get_godot_version', arguments: {} });
  assert.ok(!version.isError);
  if (paired) {
    const result = await client.callTool({ name: 'engine_session_control', arguments: { operation: 'list' } });
    assert.ok(!result.isError);
  }
  console.log(names.size, 'tools, editor', version.content[0].text);
} finally {
  await client.close();
  await rm(scratch, { recursive: true, maxRetries: 3 });
}
