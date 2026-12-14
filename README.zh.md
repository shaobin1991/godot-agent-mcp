# Godot Agent MCP

[English](README.md) | 简体中文

**通过一个 MCP 连接编辑 Godot 工程，逐帧检查运行结果，从快照重试输入，并验证资源修改。**

[接入配置](docs/setup.zh.md) · [工程工具](docs/project-tools.zh.md) · [运行时会话](docs/runtime.zh.md)

[参与贡献](CONTRIBUTING.zh.md) · [更新日志](CHANGELOG.zh.md) · [MIT 许可](LICENSE)

这个分支保留了 [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp/tree/1209744fad78f3998f98c7394fd0f6ef50da5281) 的 14 个工程工具。使用原版 Godot 时，Agent 可以编辑场景、启动工程、读取调试输出。接入 **Godot Agent Engine** 后，额外提供 15 个运行工具。

## 快速开始

**原版 Godot 4** · 安装 Node.js 20+ 后，在 MCP 源码目录运行以下命令。

```sh
npm ci --ignore-scripts
npm run build
```

在客户端添加一个 STDIO 服务，命令填 `node`，参数填 `build/index.js` 的绝对路径，环境变量 `GODOT_PATH` 指向编辑器。重新加载后调用 `get_godot_version`。

**Godot Agent Engine** · 运行包已内置 MCP。在解压目录运行安装命令，再把生成的 `godot-agent` 条目合并到客户端配置，只启用一个 Godot 服务。

| 运行包 | 安装与自检 | 客户端配置 |
| --- | --- | --- |
| Windows x64 ZIP | `.\setup-release.bat --verify` | `agent/artifacts/release/mcp-servers.json` |
| Linux x64 tar.gz | `python3.12 agent/tools/setup_linux.py --verify` | `agent/artifacts/linux/mcp-servers.json` |

重新加载客户端后，用 `{"operation":"list"}` 调用 `engine_session_control`，确认运行时连接正常。

## [文档目录](docs/README.zh.md)

| 指南 | 任务 |
| --- | --- |
| [接入配置](docs/setup.zh.md) | 从引擎运行包、npm 包或源码安装并验证连接。 |
| [工程工具](docs/project-tools.zh.md) | 查找文件、跟踪编辑器日志、用 Godot .NET 挂载 C# 脚本。 |
| [运行时会话](docs/runtime.zh.md) | 用配套引擎推进场景、查看画面和统计节点。 |

0.1.0 提供 17 个工程工具，其中新增 `list_project_files`、`editor_log` 和 `attach_csharp_script`。

## 连接模式

| 配置 | 可用工具 |
| --- | --- |
| Godot 4 编辑器，只设置 `GODOT_PATH` | 17 个工程工具，支持查询、编辑、运行和调试 |
| 配套引擎，设置两个环境变量 | 共 32 个工具，包含会话、预览、资源事务、任务和追踪 |
| 配套引擎，在脚本路径后追加 `--diagnostics` | 共 41 个工具，含 9 个诊断工具，需要构建原生诊断程序 |

## 如何减少运行时的往返请求？

配套引擎可以在同一帧用一次 `query` 统计四个条件。Windows x64 暂停会话的十轮测试中，回复从 1,166 字节降至 279 字节，中位耗时从 44.86 ms 降至 10.88 ms，不含启动和导入。用 `observe` 传入上一张图片的哈希，还能省去未变化 PNG 的传输。

## 调用开销

在 Windows x64 上，各用 10 组新工程测试添加节点并另存场景。原版 Godot 4.7.2 与上游 MCP 0.1.1 的中位耗时为 632 毫秒，配套引擎和本服务为 624 毫秒。样本波动大于两者差距。使用配套模式的主要收益是能在一条请求内完成步进、读取属性和获取 PNG。

## 参与贡献

请在对应组件的仓库中提交可复现的问题或改进建议。[参与贡献](CONTRIBUTING.zh.md) · [更新日志](CHANGELOG.zh.md)

## 许可

采用 [MIT](LICENSE) 许可，基于 [Coding-Solo/godot-mcp](https://github.com/Coding-Solo/godot-mcp/tree/1209744fad78f3998f98c7394fd0f6ef50da5281)。
