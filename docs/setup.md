# Connect an MCP client

English | [简体中文](setup.zh.md)

[Documentation](README.md)

## Install from a package

The engine package includes this server. After extracting it, run `setup-release.bat --verify` on Windows x64 or `python3.12 agent/tools/setup_linux.py --verify` on Linux x64. Load the generated settings and enable only one Godot server.

For a standalone installation, run `npm install ./godot-agent-mcp-0.1.0.tgz` in your project directory. In the example below, use the absolute path to `node_modules/godot-agent-mcp/build/index.js`.

## Connect from source

Use Node.js 20 or newer. Build in this directory, then adapt the JSON for a local STDIO client. Use absolute paths. For stock Godot, omit `GODOT_AGENT_ROOT` and point `GODOT_PATH` at your editor.

```sh
npm ci --ignore-scripts
npm run build
```

```json
{
  "mcpServers": {
    "godot-agent": {
      "command": "node",
      "args": [
        "C:/path/to/godot-agent-mcp/build/index.js"
      ],
      "env": {
        "GODOT_PATH": "C:/path/to/godot-agent-engine/bin/godot.windows.editor.x86_64.agent_editor.exe",
        "GODOT_AGENT_ROOT": "C:/path/to/godot-agent-engine"
      }
    }
  }
}
```

For the paired profile, build the Windows x64 or Linux x64 editor and install its Python 3.12 environment using the engine build guide. The runtime ZIP already includes this server and generates the settings during setup. Disable previous Godot entries to avoid duplicate tools.

## Verify a connection

Call `get_godot_version`. In paired mode, call `engine_session_control` with `{"operation":"list"}`. If startup fails, check that the editor belongs to the configured engine root, that its Python environment exists (`.venv/Scripts/python.exe` on Windows or `.venv/bin/python` on Linux), and that `agent/tools/runtime_bridge.py` exists there. Restart the client after correcting the paths.

Editing tools write to the selected project. Use trusted projects only. Sessions load saved files into private copies. Reopen a session to pick up subsequent edits. The Node server owns a private Python child for the lifetime of the paired connection.

[Project tools](project-tools.md) · [Runtime sessions](runtime.md)

## Linux x64

Use the same client configuration with Linux paths. The editor is `bin/godot.linuxbsd.editor.x86_64.agent_editor` and Python is `.venv/bin/python` under `GODOT_AGENT_ROOT`. Paths are case-sensitive. The Linux runtime installer generates `agent/artifacts/linux/mcp-servers.json`. Rendering requires Xvfb, xauth and OpenGL.
