import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const projectPath = await mkdtemp(join(tmpdir(), 'Godot CSharp-'));
const client = new Client({ name: 'script-verification', version: '1' });
try {
  const files = {
    'project.godot': 'config_version=5\n[application]\nconfig/name="Sample"\n[dotnet]\nproject/assembly_name="Sample"\n',
    'Sample.csproj': '<Project Sdk="Godot.NET.Sdk/4.7.2"><PropertyGroup><TargetFramework>net8.0</TargetFramework><EnableDynamicLoading>true</EnableDynamicLoading></PropertyGroup></Project>',
    'Marker.cs': 'using Godot; public partial class Marker : Node2D { public override void _Ready() { GD.Print("MARKER_READY"); GetTree().Quit(); } }',
    'base.tscn': '[gd_scene format=3]\n[node name="Root" type="Node"]\n[node name="Target" type="Node2D" parent="."]\n',
  };
  for (const [name, value] of Object.entries(files)) await writeFile(join(projectPath, name), value);
  const options = { cwd: projectPath, timeout: 90000, encoding: 'utf8' };
  execFileSync('dotnet', ['build', '-p:NuGetAudit=false'], { ...options, stdio: 'inherit' });
  const env = { ...process.env };
  delete env.GODOT_AGENT_ROOT;
  const args = [fileURLToPath(new URL('../build/index.js', import.meta.url))];
  await client.connect(new StdioClientTransport({ command: process.execPath, args, env }));
  const attach = (overrides = {}) => client.callTool({ name: 'attach_csharp_script', arguments: {
    projectPath, scenePath: 'base.tscn', nodePath: 'Target', scriptPath: 'Marker.cs', newPath: 'copy.tscn', ...overrides,
  } });
  const reply = await attach();
  assert.ok(!reply.isError, JSON.stringify(reply));
  assert.ok(reply._meta['godot/usage'].textBytes > 0);
  assert.ok((await attach({ newPath: '../bad.tscn' })).isError);
  assert.ok((await attach({ newPath: 'base.tscn' })).isError);
  assert.equal(await readFile(join(projectPath, 'base.tscn'), 'utf8'), files['base.tscn']);
  const output = execFileSync(env.GODOT_PATH, ['--headless', '--path', projectPath, '--quit-after', '5', 'res://copy.tscn'], options);
  assert.match(output, /MARKER_READY/);
  console.log('Compiled, attached, reloaded and ran Marker.cs.');
} finally {
  await client.close();
  await rm(projectPath, { recursive: true, maxRetries: 5 });
}
