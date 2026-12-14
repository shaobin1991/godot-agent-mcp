# Project tools

English | [简体中文](project-tools.zh.md)

[Documentation](README.md)

Version 0.1.0 adds three tools to the 14 upstream project tools.

## Discover project files and diagnose editor startup

Call `list_project_files` with these arguments to find scenes without launching the editor.

```json
{ "projectPath": "/path/to/project", "kind": "scene", "limit": 50 }
```

The result includes sorted `res://` paths in `files`, a matching `total` and a `nextCursor`. Pass that value as `cursor` with the same project and filter until it is null. Each page rescans the project. Restart if the matching paths change.

- `kind` defaults to `all`. Choose `scene` (.tscn, .scn), `script` (.gd, .cs) or `resource` (.res, .tres). Pages hold 1–200 results. Each scan examines up to 100,000 entries.
- The scan skips hidden entries, links, subdirectories with `.gdignore`, node_modules, `__pycache__` and .uid or .import sidecars.
- `launch_editor` observes the first two seconds and returns up to 4,096 characters of trailing output. Spawn failures, early exits and detected error lines return tool errors. A live process gets a PID. Project loading may still be in progress and later logs are outside this response.

## Logs and response size

Pass the PID from `launch_editor` to `editor_log`. Supply the returned `nextCursor` as `cursor` on subsequent polls. The connection keeps the last 16,384 UTF-16 code units from each of the eight most recent launches. Check `truncated` for missed output. Only piped process output is available.

Tool replies include `_meta["godot/usage"]` with argument JSON bytes, returned text bytes and decoded image bytes. The rough text token estimate divides combined UTF-8 argument and text bytes by four and rounds up. It excludes tool descriptions and images and does not measure model-specific tokenization or billing.

## Attach a C# script

Use trusted projects only. In standalone mode, point `GODOT_PATH` to a Godot .NET editor and compile the project first. Example arguments for `attach_csharp_script` follow.

```json
{"projectPath":"/path/to/project","scenePath":"base.tscn","nodePath":"Target","scriptPath":"Marker.cs","newPath":"copy.tscn"}
```

The target must be compatible and have no existing script. Omit the node path to select the root. Loading can execute project code. The tool verifies the saved scene by reloading it and writes a new file at the project root without overwriting existing files. Run `node scripts/check-csharp.js` with the .NET SDK and Godot 4.7.2 .NET to check this workflow.

[Check the editor configuration](setup.md)
