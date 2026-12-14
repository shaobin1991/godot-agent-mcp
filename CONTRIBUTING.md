# Contributing to Godot Agent MCP

English | [简体中文](CONTRIBUTING.zh.md)

Start with the MCP server and public Godot APIs. For work inside a running scene, try the existing runtime operations first. Propose a native change when those interfaces cannot provide the required behavior or would add substantial complexity. Include a minimal example or measurement that shows the constraint.

## Report a problem

Include the operating system, editor version, server revision and client. State whether you used a package or a source build. Share the smallest sequence of calls, expected behavior and actual result. Replace absolute paths and remove credentials, private assets and unrelated logs.

## Build and test

Use Node.js 20 or newer. Point `GODOT_PATH` at the editor and leave `GODOT_AGENT_ROOT` unset for standalone checks. From the repository root run

```sh
npm ci --ignore-scripts
npm run build
npm test
```

The development smoke test expects 17 tools. To check all 32 tools, use the [paired configuration](docs/setup.md) and repeat `npm test`. For runtime changes also run `agent/tools/verify_unified_mcp.py` in the paired engine checkout. Reserve stdout for MCP messages and send diagnostics to stderr.

## Submit a pull request

Describe the behavior change, compatibility impact and checks you ran. Include a regression test for a bug fix. Keep English and Chinese guides in sync and mark unreleased features. Preserve upstream attribution and identify the source and license of any third-party material.
