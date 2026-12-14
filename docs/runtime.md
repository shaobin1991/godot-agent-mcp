# Runtime sessions

English | [简体中文](runtime.zh.md)

[Documentation](README.md)

Use the [paired configuration](setup.md) with a trusted project. Replace the path and scene below with your own. Keep the returned `session_id` for every subsequent call.

## Open a paused scene · `engine_session_open`

```json
{"project_path":"C:/path/to/project","scene":"res://example.tscn","rendering":true,"width":320,"height":180}
```

## Advance 12 frames and return the image

Pass the following arguments to `engine_session_call` using the ID from a render-enabled `engine_session_open` call. The engine advances the scene and returns frame metadata and a PNG directly to the client. No sleep timer or second capture request is needed.

```json
{
  "session_id": "<id>",
  "operation": "observe",
  "params": { "steps": 12, "image": {} }
}
```

## Close the session · `engine_session_control`

```json
{"session_id":"<id>","operation":"close"}
```

Close the session when finished. To try the examples below, run them before closing.

## What the paired engine adds

| Capability | How an agent uses it |
| --- | --- |
| Offscreen rendering | Open a session with `rendering: true`. Receive a full viewport or cropped PNG as MCP image content without desktop capture or a separate file read. |
| Node queries | Filter by class, group and name with `query`. Use `limit: 0` for counts only. |
| Frame recording | Use `record` to sample at fixed physics intervals, save an APNG and return the final frame. |
| Frame stepping | Send input and use `step` to advance a specific number of physics frames. Use `observe` to combine advancement, property reads and capture in one tool call. |
| Snapshot and restore | Save a starting point with `snapshot_create`. Use `snapshot_restore` to recover the scene and declared state, then reacquire node handles and try another input sequence. |
| UI layout inspection | Pass `layout_handles` to `observe` to receive control layout alongside properties and a cropped image from the same frame. |
| Import reuse | Pass `reuse_import: true` on successive `engine_session_open` calls. An `import_status` of `hit` confirms that an unchanged project skipped editor import. |
| Job scheduling | Submit imports, previews or resource transactions with `engine_job_submit`. Set `after` for dependencies. Independent jobs can overlap while conflicting writes queue. |
| Resource batching | Collect related edits with `engine_resource_batch` and validate them in one import cycle before publication. |
| Preview refresh | Call `project_preview_refresh` after saving edits. If import fails, the previous working preview remains available. |
| Resource packaging | Set `package: true` in `engine_resource_transaction` to pack declared dependencies into a PCK and verify loading. |
| Call tracing | Group runtime calls with a shared `trace_id` and inspect phase timings with `engine_trace_events`. |

## Runtime examples

These `engine_session_call` examples require matching 0.1.0 builds.

### Count four filters in one request

With the paired engine, Godot can filter the scene locally. Open a session and pass these arguments to `engine_session_call`.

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

The response preserves filter order in `counts`. In the test scene it returned `[96, 3, 96, 1]`. A node may match several filters. Each request accepts 1–16 filters and scans up to 4,096 nodes in one paused scene.

Combining four separate counts into one request **reduced median latency from 44.86 ms to 10.88 ms** and response text from 1,166 to 279 bytes. The test ran ten rounds per method in an open scene with 100 children on Windows x64. Reproduce it with `agent/tools/verify_query_replay.py` in the paired engine repository.

### Receive an image only when it changes

Use `capture` to obtain the first PNG. Pass its `sha256` to `observe` to step, count nodes and check the picture in one call.

```json
{"session_id":"<id>","operation":"observe","params":{"steps":2,"counts":[{"group":"actors"}],"image":{"if_sha256":"<sha256>"}}}
```

When `image.unchanged` is true, reuse the last picture and read the fresh state and counts. When it changes, keep the new PNG and hash. Omit `if_sha256` to always get an image. You can also pass `image` to `snapshot_restore` to get the new root handle and restored picture in one response.

## Timeouts and cancellation

Each paired runtime request has a 300-second deadline. Clients may cancel earlier. Cancellation or timeout stops the wait. A dispatched write may still complete, so inspect project state before retrying. Reconnect the client if the bridge remains unresponsive.

The bridge stops accepting new requests when the pipe is full. It resumes after the buffer drains and terminates the bridge if the pipe remains blocked for 300 seconds. A serialized request plus queued input must fit within 32 MiB. Rejected requests are never replayed.
