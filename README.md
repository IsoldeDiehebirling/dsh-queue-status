# 本地队列状态 · DeepSeek Harness 插件

[English](README.en.md)

在 DeepSeek Harness 的 **设置 → 本地队列状态** 可以查看队列文件数、执行器状态和心跳。也可以在工作区对话里说「帮我查一下本地队列状态」，让助手调用 `dsh_queue_status`。

| | 未安装 | 已安装 |
| --- | --- | --- |
| 查看队列 | 手动打开 `tools/jobs` 统计，或临时让助手检查文件。 | 打开设置页或在对话中调用 `dsh_queue_status`，一次查看 `.cmd`、`.ps1` 数量与标记状态。 |
| 判断执行器状态 | 手动对照锁文件、心跳记录和进程。 | 区分正常运行迹象、心跳过期和失效锁。匹配且新鲜的记录还会显示普通用户或管理员模式。 |

## 安装

1. 在 DeepSeek Harness 桌面版侧栏打开 **插件 → 添加插件**。
2. 在软件包输入框填入 `github:IsoldeDiehebirling/dsh-queue-status#v0.3.2`。也可以下载 `dsh-queue-status-0.3.2.tgz`，填入该文件的绝对路径。 [GitHub Releases](https://github.com/IsoldeDiehebirling/dsh-queue-status/releases/tag/v0.3.2)
3. 按界面提示安装并启用。在 **设置 → 本地队列状态** 查看概况。如果多个已注册工作区都有队列，进入想查看的工作区，在对话里用 `dsh_queue_status` 查询。

本插件面向 **DeepSeek Harness**。在 Windows `0.2.3-alpha.2` 和 `0.2.2-rc.5` 上均验证可用（设置页与对话工具都正常），更低版本未测试。源码已包含可加载的 JavaScript，无需为插件安装第三方依赖或执行构建脚本。

## 如何读结果

- `cmdFiles` 和 `powershellFiles` 统计 `tools/jobs` 中仍可见的文件，可能包含正在处理的任务。`queueScope` 为 `session` 表示队列位于会话起始目录下。若该处缺少队列，则只检查包含该目录的最近一个已注册工作区。找到时返回 `registered_workspace`。
- `heartbeat` 使用 `_alive.txt` 记录内的时间戳。距今少于 15 秒记为 `fresh`。仅修改文件的系统时间不会刷新这个状态。`stopRequested` 表示停止标记文件存在。
- `runnerStatus` 为 `running` 表示系统可确认锁中的 PID 存在，且近期心跳的 PID 与它一致。`runnerMode` 是该心跳报告的 `user` 或 `admin`。PID 可能被系统复用，因此这些是运行迹象。
- `stale_lock` 表示锁记录的进程已不存在。`heartbeat_stale`、`heartbeat_missing` 和 `pid_mismatch` 分别表示进程仍存在但心跳过期、缺失或 PID 对不上。`no_lock` 表示缺少锁文件。访问受限或记录无效时返回 `unknown`。
- 目录未找到或无法读取时，工具返回对应的 `status`。插件会分别校验 `tools` 和 `jobs` 的真实路径。符号链接、Windows junction 或其他重定向会返回 `unsafe_queue_path`。

插件读取目录项和两份固定格式的状态记录，并检查锁记录中的 PID 是否存在。设置页的刷新只向 Harness 发起经过认证的状态查询。返回值包括数量、状态、时间差和报告的运行模式。PID、脚本内容、文件名、绝对路径与日志留在本地。

源码采用 [MIT 许可](LICENSE)。
