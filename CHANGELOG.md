# Changelog

English | [简体中文](CHANGELOG.zh.md)

## 0.1.0

- Pair with the Linux x64 editor and its Python environment using the same MCP server.
- Find project files without opening the editor.
- Detect early editor failures and follow process output with `editor_log`.
- Attach compiled C# scripts to scene copies using Godot .NET.
- Read request and response sizes in tool metadata.

[Project tool examples](docs/project-tools.md)

One STDIO connection exposes 17 project tools with stock Godot. Pairing with Godot Agent Engine adds 15 runtime tools for 32 total. Enabling native diagnostics adds another nine.
