# Godot Agent MCP documentation

English | [简体中文](README.zh.md)

[Project home](../README.md)

| Guide | Task |
| --- | --- |
| [Setup](setup.md) | Install from a ZIP, npm tarball or source and verify the connection. |
| [Project tools](project-tools.md) | Find files, follow editor logs and attach a C# script with Godot .NET. |
| [Runtime sessions](runtime.md) | Step a scene, inspect pixels and count nodes with Godot Agent Engine. |

Start with the stock editor for project work. Add the paired engine for frame-level control. The same server exposes both tool sets.

## Connection modes

| Configuration | Available tools |
| --- | --- |
| Godot 4 editor with `GODOT_PATH` only | 17 project tools for discovery, editing, running and debugging |
| Matching engine with both variables | 32 tools including sessions, previews, resource transactions, jobs and tracing |
| Paired engine with `--diagnostics` after the script path | 41 tools including nine diagnostics. Requires the native diagnostic build |

## Project information

[Contributing](../CONTRIBUTING.md) · [Changelog](../CHANGELOG.md) · [MIT license](../LICENSE)
