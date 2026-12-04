window.__ModuleLoader__.load({
  id: 'dsh-queue-status',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const namespace = 'dsh-queue-status'
    const refreshInterval = 5000
    const requestTimeout = 4500
    const en = {
      title: "Queue Status",
      description: "Read-only diagnostics for a registered local workspace.",
      runner: "Runner",
      heartbeat: "Heartbeat",
      commandFiles: "Command queue files",
      powershellFiles: "PowerShell queue files",
      refresh: "Refresh",
      loading: "Loading queue status…",
      error: "Queue status could not be loaded.",
      unauthorized: "Sign in to view this workspace’s queue status.",
      noWorkspace: "No eligible registered workspace has a queue.",
      multipleWorkspaces: "Several registered workspaces have queues. Query the queue from a chat in the workspace you want.",
      queueMissing: "The queue directory was not found.",
      unsafeQueue: "The queue path could not be verified.",
      unreadableQueue: "The queue could not be read.",
      statusRunning: "Running",
      statusStaleLock: "Stale lock",
      statusHeartbeatStale: "Heartbeat expired",
      statusHeartbeatMissing: "Heartbeat missing",
      statusPidMismatch: "Lock and heartbeat disagree",
      statusNoLock: "No lock file",
      statusUnknown: "Unknown",
      heartbeatFresh: "Recent",
      heartbeatStale: "Expired",
      heartbeatMissing: "Missing",
      heartbeatUnavailable: "Unavailable",
      heartbeatAge: "{state} · {seconds} s ago",
      modeUser: "Standard user",
      modeAdmin: "Administrator",
      stopMarker: "Stop requested",
    }
    const zh = {
      title: "本地队列状态",
      description: "查看已注册本地工作区的队列和执行器状态。",
      runner: "执行器",
      heartbeat: "心跳",
      commandFiles: "CMD 队列文件",
      powershellFiles: "PowerShell 队列文件",
      refresh: "刷新",
      loading: "正在读取队列状态…",
      error: "无法读取队列状态。",
      unauthorized: "请登录后查看队列状态。",
      noWorkspace: "没有找到带有队列的已注册工作区。",
      multipleWorkspaces: "多个已注册工作区都有队列。请在要查看的工作区对话中查询。",
      queueMissing: "未找到队列目录。",
      unsafeQueue: "无法验证队列路径。",
      unreadableQueue: "无法读取队列。",
      statusRunning: "运行中",
      statusStaleLock: "失效锁",
      statusHeartbeatStale: "心跳已过期",
      statusHeartbeatMissing: "缺少心跳",
      statusPidMismatch: "锁与心跳记录不一致",
      statusNoLock: "无锁文件",
      statusUnknown: "状态未知",
      heartbeatFresh: "近期更新",
      heartbeatStale: "已过期",
      heartbeatMissing: "缺失",
      heartbeatUnavailable: "无法读取",
      heartbeatAge: "{state} · {seconds} 秒前",
      modeUser: "普通用户",
      modeAdmin: "管理员",
      stopMarker: "已检测到停止标记",
    }

    const CSS = `
      .dsh-qs-panel { max-width: 640px; color: var(--dsw-alias-label-primary); }
      .dsh-qs-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-bottom: 16px; }
      .dsh-qs-title { font-size: 16px; font-weight: 600; margin: 0 0 4px; }
      .dsh-qs-description, .dsh-qs-message { color: var(--dsw-alias-label-secondary); margin: 0; line-height: 1.5; }
      .dsh-qs-refresh { background: transparent; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; padding: 7px 12px; color: inherit; font: inherit; cursor: pointer; }
      .dsh-qs-refresh:disabled { cursor: default; opacity: .6; }
      .dsh-qs-refresh:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
      .dsh-qs-card { background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; padding: 16px; }
      .dsh-qs-details { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px 16px; margin: 0; }
      .dsh-qs-details dt { color: var(--dsw-alias-label-secondary); }
      .dsh-qs-details dd { margin: 0; text-align: end; }
      .dsh-qs-stop { color: var(--dsw-alias-label-secondary); margin: 12px 0 0; }
    `

    const statuses = {
      running: 'statusRunning',
      stale_lock: 'statusStaleLock',
      heartbeat_stale: 'statusHeartbeatStale',
      heartbeat_missing: 'statusHeartbeatMissing',
      pid_mismatch: 'statusPidMismatch',
      no_lock: 'statusNoLock',
    }
    const heartbeats = {
      fresh: 'heartbeatFresh',
      stale: 'heartbeatStale',
      missing: 'heartbeatMissing',
      unavailable: 'heartbeatUnavailable',
    }
    const emptyStates = {
      no_workspace: 'noWorkspace',
      multiple_workspaces: 'multipleWorkspaces',
      queue_missing: 'queueMissing',
      unsafe_queue_path: 'unsafeQueue',
      queue_unreadable: 'unreadableQueue',
    }

    async function fetchStatus(signal) {
      const response = await fetch('/api/dsh-queue-status/status', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
        signal,
      })
      if (response.status === 401 || response.status === 403) return { message: 'unauthorized' }
      if (!response.ok) return { message: 'error' }
      const data = await response.json()
      if (data?.status === 'available') return { data }
      return { message: Object.hasOwn(emptyStates, data?.status) ? emptyStates[data.status] : 'error' }
    }

    function QueueDetails({ data, tr }) {
      const status = tr(Object.hasOwn(statuses, data.runnerStatus) ? statuses[data.runnerStatus] : 'statusUnknown')
      const mode = data.runnerMode === 'admin' ? tr('modeAdmin') : data.runnerMode === 'user' ? tr('modeUser') : undefined
      const heartbeat = tr(Object.hasOwn(heartbeats, data.heartbeat) ? heartbeats[data.heartbeat] : 'heartbeatUnavailable')
      const count = value => Number.isSafeInteger(value) && value >= 0 ? value : '—'
      return h(React.Fragment, null,
        h('dl', { className: 'dsh-qs-details' },
          h('dt', null, tr('runner')), h('dd', null, mode ? `${status} · ${mode}` : status),
          h('dt', null, tr('heartbeat')), h('dd', null, Number.isSafeInteger(data.heartbeatAgeSeconds)
            ? tr('heartbeatAge', { state: heartbeat, seconds: data.heartbeatAgeSeconds }) : heartbeat),
          h('dt', null, tr('commandFiles')), h('dd', null, count(data.cmdFiles)),
          h('dt', null, tr('powershellFiles')), h('dd', null, count(data.powershellFiles))),
        data.stopRequested === true ? h('p', { className: 'dsh-qs-stop' }, tr('stopMarker')) : null)
    }

    function Settings({ t: tr }) {
      const [state, setState] = React.useState({ loading: true })
      const pending = React.useRef()
      const refresh = React.useCallback(async (manual = false) => {
        if (pending.current) return
        const request = new AbortController()
        pending.current = request
        const timeout = setTimeout(() => request.abort(), requestTimeout)
        if (manual) setState(current => ({ ...current, loading: true }))
        try {
          const result = await fetchStatus(request.signal)
          if (pending.current === request) setState(result)
        } catch {
          if (pending.current === request) setState({ message: 'error' })
        } finally {
          clearTimeout(timeout)
          if (pending.current === request) pending.current = undefined
        }
      }, [])

      React.useEffect(() => {
        void refresh()
        const timer = setInterval(refresh, refreshInterval)
        return () => {
          clearInterval(timer)
          const request = pending.current
          pending.current = undefined
          request?.abort()
        }
      }, [refresh])

      return h('section', { className: 'dsh-qs-panel', 'aria-label': tr('title') },
        h('style', null, CSS),
        h('header', { className: 'dsh-qs-header' },
          h('div', null,
            h('h2', { className: 'dsh-qs-title' }, tr('title')),
            h('p', { className: 'dsh-qs-description' }, tr('description'))),
          h('button', { type: 'button', className: 'dsh-qs-refresh', disabled: state.loading, onClick: () => refresh(true) }, tr('refresh'))),
        h('div', { className: 'dsh-qs-card', 'aria-busy': Boolean(state.loading) },
          state.data ? h(QueueDetails, { data: state.data, tr })
            : h('p', { className: 'dsh-qs-message', role: 'status' }, tr(state.loading ? 'loading' : state.message))))
    }

    function SettingsIcon({ size = 18 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true },
        h('path', { d: 'M4 6h16M4 12h5l2-3 3 6 2-3h4M4 18h16' }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const t = ctx.locale.bind(namespace)
        ctx.effect(() => ctx.locale.register(namespace, { en, zh }), 'dsh-queue-status: dictionaries')
        ctx.slots.inject('settings.section', () => ctx.slots.register({
          name: 'settings.section',
          id: namespace,
          order: 200,
          label: () => t('title'),
          locale: namespace,
        }, Settings))
        ctx.slots.inject('settings.section.icon', () => ctx.slots.register({
          name: 'settings.section.icon',
          id: namespace,
          order: 200,
          locale: namespace,
        }, SettingsIcon))
      },
    }
  },
})
