# 更新日志

[English](CHANGELOG.md) | 简体中文

## 0.1.0

- 同一个 MCP 服务可连接 Linux x64 编辑器和对应的 Python 环境。
- 无需启动编辑器即可查找工程文件。
- 检测编辑器启动失败，通过 `editor_log` 跟踪进程输出。
- 使用 Godot .NET 将已编译的 C# 脚本挂载到场景副本。
- 从工具元数据读取请求及响应大小。

[工程工具示例](docs/project-tools.zh.md)

通过一个 STDIO 连接使用原版 Godot 的 17 个工程工具。配套引擎增加 15 个运行时工具，共 32 个。启用原生诊断后另有 9 个工具。
