# Godot Agent MCP

English | [简体中文](README.zh.md)

**Edit Godot projects, inspect individual frames, retry inputs from snapshots and validate resource changes over one MCP connection.**

[Setup](docs/setup.md) · [Project tools](docs/project-tools.md) · [Runtime sessions](docs/runtime.md)

[Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md) · [MIT license](LICENSE)

This fork retains the 14 project tools from [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp/tree/1209744fad78f3998f98c7394fd0f6ef50da5281). With stock Godot, agents can edit scenes, launch projects and read debug output. Pairing it with **Godot Agent Engine** adds 15 runtime tools.

## Quick start

**Stock Godot 4** · With Node.js 20+ installed, run these commands in the server source directory.

```sh
npm ci --ignore-scripts
npm run build
```

Configure a single STDIO server with `node`, the absolute path to `build/index.js` and `GODOT_PATH` pointing to your editor. Reload the client and call `get_godot_version`.

**Godot Agent Engine** · The runtime includes the server. Run the installer from the extracted package, then merge the generated `godot-agent` entry into your client. Keep one Godot server enabled.

| Package | Install and verify | Client configuration |
| --- | --- | --- |
| Windows x64 ZIP | `.\setup-release.bat --verify` | `agent/artifacts/release/mcp-servers.json` |
| Linux x64 tar.gz | `python3.12 agent/tools/setup_linux.py --verify` | `agent/artifacts/linux/mcp-servers.json` |

After reloading the client, call `engine_session_control` with `{"operation":"list"}` to verify the runtime connection.

## [Documentation](docs/README.md)

| Guide | Task |
| --- | --- |
| [Setup](docs/setup.md) | Install from an engine package, npm tarball or source and verify the connection. |
| [Project tools](docs/project-tools.md) | Find files, follow editor logs and attach a C# script with Godot .NET. |
| [Runtime sessions](docs/runtime.md) | Step a scene, inspect pixels and count nodes with Godot Agent Engine. |

Version 0.1.0 includes 17 project tools. The three additions are `list_project_files`, `editor_log` and `attach_csharp_script`.

## Connection modes

| Configuration | Available tools |
| --- | --- |
| Godot 4 editor with `GODOT_PATH` only | 17 project tools for discovery, editing, running and debugging |
| Matching engine with both variables | 32 tools including sessions, previews, resource transactions, jobs and tracing |
| Paired engine with `--diagnostics` after the script path | 41 tools including nine diagnostics. Requires the native diagnostic build |

## What changes in a running scene?

With the paired engine, a single `query` counts four filters at the same tick. In a paused Windows x64 test, this cut the response from 1,166 to 279 bytes and median latency from 44.86 to 10.88 ms across ten rounds. Startup and import were excluded. Use `observe` with the previous image hash to skip unchanged PNG transfers.

## Call overhead

Across ten fresh projects per configuration on Windows x64, adding a node and saving a copy took a median 632 ms with stock Godot 4.7.2 and upstream MCP 0.1.1, and 624 ms with the paired engine and this server. The difference was smaller than the variation between runs. The paired profile lets agents combine stepping, property reads and a PNG in one request.

## Contributing

Report a reproducible problem or propose a change in the component that owns it. [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## License

[MIT](LICENSE). Derived from [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp/tree/1209744fad78f3998f98c7394fd0f6ef50da5281).
