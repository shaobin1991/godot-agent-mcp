# 运行时会话

[English](runtime.md) | 简体中文

[文档目录](README.zh.md)

使用[配套引擎配置](setup.zh.md)，选择可信工程。把示例路径和场景换成实际值，后续调用都使用返回的 `session_id`。

## 打开暂停的场景 · `engine_session_open`

```json
{"project_path":"C:/path/to/project","scene":"res://example.tscn","rendering":true,"width":320,"height":180}
```

## 推进 12 帧并返回画面

用 `engine_session_open` 打开启用渲染的会话，将返回的会话 ID 填入下面的 `engine_session_call` 参数。引擎推进场景后直接返回帧信息和 PNG，省去定时等待和单独的截图请求。

```json
{
  "session_id": "<id>",
  "operation": "observe",
  "params": { "steps": 12, "image": {} }
}
```

## 关闭会话 · `engine_session_control`

```json
{"session_id":"<id>","operation":"close"}
```

完成操作后关闭会话。如需测试下方的配套示例，请在关闭前运行。

## 配套引擎增加了哪些能力？

| 能力 | Agent 如何使用 |
| --- | --- |
| 离屏渲染 | 打开会话时设置 `rendering: true`，通过 MCP 直接接收完整视口或指定区域的 PNG，无需截取桌面或另行读取图片文件。 |
| 节点筛选 | `query` 按类型、分组和名称筛选。用 `limit: 0` 只返回统计信息。 |
| 连续观测 | `record` 在指定物理帧间隔采样，保存 APNG，并返回最后一帧。 |
| 精确步进 | 发送输入后使用 `step` 推进指定数量的物理帧。使用 `observe` 可以在一次调用中完成步进、属性读取和截图。 |
| 快照与恢复 | 用 `snapshot_create` 记录起点，通过 `snapshot_restore` 恢复场景和已声明的状态，重新获取节点句柄后尝试另一组输入。 |
| UI 布局检查 | 在 `observe` 中指定 `layout_handles`，将控件布局与同一帧的属性和局部图像一起返回。 |
| 导入复用 | 为每次 `engine_session_open` 设置 `reuse_import: true`。当工程和编辑器未变时，`import_status: "hit"` 表示跳过了重复导入。 |
| 任务调度 | 通过 `engine_job_submit` 提交导入、预览或资源事务，用 `after` 声明依赖。独立任务可并行执行，写入冲突时排队。 |
| 资源批处理 | 通过 `engine_resource_batch` 收集相关修改，在发布前合并为一轮导入和验证。 |
| 预览刷新 | 修改并保存场景后调用 `project_preview_refresh`。导入失败时保留上一次成功的预览。 |
| 资源打包 | 调用 `engine_resource_transaction` 时设置 `package: true`，生成包含声明依赖的 PCK 并验证加载。 |
| 调用追踪 | 用相同的 `trace_id` 关联运行工具调用，再用 `engine_trace_events` 查看各阶段耗时。 |

## 配套示例

以下 `engine_session_call` 示例需要配套的 MCP 和引擎。

### 一次请求统计四个条件

配套引擎可以在引擎内完成节点筛选。打开场景会话后，将以下参数传给 `engine_session_call`。

```json
{
  "session_id": "<id>",
  "operation": "query",
  "params": {
    "counts": [
      { "name_contains": "Enemy" },
      { "class": "Timer" },
      { "group": "actors" },
      { "class": "Control" }
    ]
  }
}
```

结果中的 `counts` 按输入顺序返回。在测试场景里，结果是 `[96, 3, 96, 1]`。同一节点可以同时符合多个条件。每次支持 1–16 组，使用同一份暂停场景，最多扫描 4,096 个节点。

四次独立计数合成一次请求后，**耗时中位数从 44.86 ms 降至 10.88 ms**，返回文本从 1,166 降至 279 字节。数据来自 Windows x64 上已打开的 100 个子节点场景，各测 10 轮。配套引擎仓库的 `agent/tools/verify_query_replay.py` 可复测。

### 画面变化时才接收图片

用 `capture` 取得首张 PNG。将上次的 `sha256` 填入下一次 `observe`，就能在同一次请求中推进、计数并检查画面。

```json
{"session_id":"<id>","operation":"observe","params":{"steps":2,"counts":[{"group":"actors"}],"image":{"if_sha256":"<sha256>"}}}
```

当 `image.unchanged` 为真时，沿用上张图片，读取本次的状态和计数。画面改变后保存返回的新 PNG 和哈希。需要每次都收到图像时，省略 `if_sha256`。恢复快照时也可传入 `image`，一次取得新根句柄和恢复后的画面。

## 请求超时与取消

配套运行时的每次桥接请求最多等待 300 秒，客户端可提前取消。超时或取消只结束等待，已发出的写入仍可能完成。重试前先核对工程状态。若桥接服务持续无响应，请重新连接客户端。

管道写满时，桥接服务拒绝新请求，待缓冲区排空后恢复。若持续阻塞 300 秒，服务会终止桥接进程。单次请求序列化后与已排队数据合计不得超过 32 MiB。被拒绝的请求不会自动重放。
