# 接入 MCP 客户端

[English](setup.md) | 简体中文

[文档目录](README.zh.md)

## 使用安装包

完整引擎包已包含 MCP。解压后，Windows x64 运行 `setup-release.bat --verify`，Linux x64 运行 `python3.12 agent/tools/setup_linux.py --verify`。加载生成的配置，只启用一个 Godot 服务。

单独使用 MCP 时，在项目目录执行 `npm install ./godot-agent-mcp-0.1.0.tgz`。将下方配置中的脚本路径替换为 `node_modules/godot-agent-mcp/build/index.js` 的绝对路径。

## 从源码接入

使用 Node.js 20 或更高版本。在本目录构建，再将示例中的绝对路径替换为本机路径，配置支持 STDIO 的客户端。使用原版 Godot 时，删除 `GODOT_AGENT_ROOT` 并将 `GODOT_PATH` 指向原版编辑器。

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

配套模式需按引擎构建指南准备 Windows x64 或 Linux x64 编辑器和 Python 3.12 虚拟环境。引擎运行包已内置此服务，安装时会生成配置。请停用旧的 Godot 服务条目，以免工具重复。

## 检查连接

调用 `get_godot_version`。配套模式还可用 `{"operation":"list"}` 调用 `engine_session_control`。如果启动失败，检查编辑器是否属于指定引擎目录，Python 环境是否存在（Windows 为 `.venv/Scripts/python.exe`，Linux 为 `.venv/bin/python`），以及其中是否存在 `agent/tools/runtime_bridge.py`。修正路径后重启客户端。

工程编辑会写入目标目录，请只操作可信工程。会话加载已保存文件的隔离副本，后续编辑需要重新打开会话才能生效。配套连接期间，Node 服务负责启动和关闭内部 Python 子进程。

[工程工具](project-tools.zh.md) · [运行时会话](runtime.zh.md)

## Linux x64

使用相同的客户端配置并填写 Linux 路径。编辑器为 `GODOT_AGENT_ROOT` 下的 `bin/godot.linuxbsd.editor.x86_64.agent_editor`，Python 为 `.venv/bin/python`，路径区分大小写。Linux 安装器会生成 `agent/artifacts/linux/mcp-servers.json`。渲染需要 Xvfb、xauth 和 OpenGL。
