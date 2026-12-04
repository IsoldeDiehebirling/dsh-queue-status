# Queue Status for DeepSeek Harness

[简体中文](README.md)

Open **Settings → Queue Status** in DeepSeek Harness to see queue counts, the runner's state, and heartbeat freshness. You can also ask for the snapshot from a workspace chat using `dsh_queue_status`.

| | Without the plugin | With the plugin |
| --- | --- | --- |
| Queue | Open the directory and count the files, or ask the assistant to inspect them manually. | Open Settings or call `dsh_queue_status` for `.cmd` and `.ps1` counts and queue markers in one result. |
| Runner state | Compare the lock, heartbeat record, and process manually. | See signs of a running process, an expired heartbeat, or a stale lock. A recent matching record also reports user or admin mode. |

## Install

1. In DeepSeek Harness Desktop, open **Plugins → Add plugin**.
2. Enter `github:IsoldeDiehebirling/dsh-queue-status#v0.3.2`. To install from a file, download `dsh-queue-status-0.3.2.tgz` and enter its absolute path in the same field. [GitHub Releases](https://github.com/IsoldeDiehebirling/dsh-queue-status/releases/tag/v0.3.2)
3. Follow the prompts to install and enable the plugin, then open **Settings → Queue Status**. If several registered workspaces contain queues, open a chat in the desired workspace and ask it to call `dsh_queue_status`.

Verified on Windows with both DeepSeek Harness `0.2.3-alpha.2` and `0.2.2-rc.5`: the Settings page and the chat tool work on both. Older versions are untested. No third-party dependencies or build step are required for the plugin.

## Read the result

- Counts come from files still present in `tools/jobs` and can include jobs already in progress. The plugin checks the session's starting directory first. If the queue is missing there, it checks the nearest registered workspace that contains that directory. `queueScope` reports which location supplied the queue.
- Heartbeat age comes from the timestamp inside `_alive.txt`. A record younger than 15 seconds is `fresh`. Updating the filesystem timestamp alone leaves this result unchanged. `stopRequested` reports the presence of a stop marker.
- `running` means the recorded lock PID exists and matches a recent heartbeat. `runnerMode` reports `user` or `admin` from that record. PID reuse can occur, so the result is evidence of activity.
- `stale_lock` means the recorded process has exited. `heartbeat_stale`, `heartbeat_missing`, and `pid_mismatch` describe an existing lock process with an expired, absent, or mismatched heartbeat. `no_lock` means the lock record is absent. Restricted access and invalid records produce `unknown`.
- The plugin reports when the queue is missing or unreadable. It checks the canonical path of `tools` and `jobs` individually and returns `unsafe_queue_path` for symbolic links, Windows junctions, or other redirects.

The plugin reads directory entries and two fixed-format status records, then checks whether the lock PID exists. Settings refreshes use an authenticated status query. The result contains counts, statuses, heartbeat age, and the reported runner mode. PIDs, script contents, filenames, absolute paths, and logs stay local.

[MIT License](LICENSE)
