# 工程工具

[English](project-tools.md) | 简体中文

[文档目录](README.zh.md)

0.1.0 在上游 14 个工程工具的基础上增加了以下三个工具。

## 查找工程文件与诊断启动错误

调用 `list_project_files` 时传入以下参数即可查找场景。无需启动编辑器。

```json
{ "projectPath": "/path/to/project", "kind": "scene", "limit": 50 }
```

响应包含排序后的 `res://` 路径列表 `files`、匹配总数 `total` 和 `nextCursor`。下一页沿用工程和筛选条件，将 `nextCursor` 作为 `cursor` 传入，返回空值时结束。每页重新扫描，匹配路径变化后需从头查询。

- `kind` 默认 `all`。可选 `scene`（.tscn、.scn）、`script`（.gd、.cs）或 `resource`（.res、.tres）。每页 1–200 项，每次最多扫描 100,000 个目录项。
- 跳过隐藏项、链接、含 `.gdignore` 的子目录、node_modules、`__pycache__` 和 .uid、.import 附属文件。
- `launch_editor` 观察启动后最初两秒，返回最多 4,096 个字符的输出尾部。进程创建失败、提前退出或检测到错误行时返回工具错误。进程仍在运行时会给出 PID，工程加载可能尚未完成，后续日志不在此次响应范围内。

## 启动后日志与开销

用 `editor_log` 传入 `launch_editor` 返回的 `pid`，后续传入上次的 `nextCursor` 作为 `cursor`。当前连接保留最近 8 次启动，每次保留末尾 16,384 个 UTF-16 代码单元。若早期输出已被覆盖，`truncated` 为真。仅包含子进程输出到管道的内容。

工具响应的 `_meta["godot/usage"]` 包括参数 JSON 字节数、返回文本字节数和图像解码字节数。文本 token 粗估为参数和返回文本的 UTF-8 总字节数除以 4 后向上取整。模型分词、工具描述、图像和计费均不在估算内。

## 给节点挂载 C# 脚本

仅用于可信工程。独立模式下将 `GODOT_PATH` 指向 Godot .NET 编辑器，先编译工程。调用 `attach_csharp_script` 时可传入以下参数。

```json
{"projectPath":"/path/to/project","scenePath":"base.tscn","nodePath":"Target","scriptPath":"Marker.cs","newPath":"copy.tscn"}
```

目标必须兼容且没有脚本。省略节点路径时选择根节点。加载会执行工程代码。工具在重载验证后将结果保存到工程根目录的新文件，拒绝覆盖。用 `node scripts/check-csharp.js` 在安装了 .NET SDK 和 Godot 4.7.2 .NET 的环境中运行验证。

[检查编辑器配置](setup.zh.md)
