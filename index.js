import fs from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, parse, sep } from 'node:path'
import { readRunnerStatus } from './runner-status.js'

export const name = 'dsh-queue-status'
export const inject = ['tools']

const settingsPath = '/api/dsh-queue-status/status'
const statusValues = ['available', 'no_workspace', 'queue_missing', 'unsafe_queue_path', 'queue_unreadable']
const heartbeatValues = ['fresh', 'stale', 'missing', 'unavailable']
const runnerStatusValues = ['running', 'heartbeat_stale', 'stale_lock', 'heartbeat_missing', 'pid_mismatch', 'no_lock', 'unknown']

function isQualifiedPath(value) {
  return typeof value === 'string' && isAbsolute(value)
    && (process.platform !== 'win32' || !['\\', '/'].includes(parse(value).root))
}

function nearestRegisteredWorkspace(sessionRoot, records) {
  let nearest
  for (const { path } of records) {
    if (!isQualifiedPath(path) || path === parse(path).root) continue
    if (path === sessionRoot || sessionRoot.startsWith(path + sep)) {
      if (nearest === undefined || path.length > nearest.length) nearest = path
    }
  }
  return nearest
}

async function directChildDirectory(parent, name) {
  const path = join(parent, name)
  const entry = await fs.lstat(path)
  if (!entry.isDirectory() || entry.isSymbolicLink()) return undefined

  const resolved = await fs.realpath(path)
  if (resolved === path) return resolved
  const resolvedName = basename(resolved)
  if (process.platform !== 'win32' || dirname(resolved) !== parent || resolvedName.toLowerCase() !== name) {
    return undefined
  }

  // Accept Windows' stored casing only when it identifies one unambiguous child.
  const matches = (await fs.readdir(parent)).filter(child => child.toLowerCase() === name)
  return matches.length === 1 && matches[0] === resolvedName ? resolved : undefined
}

async function inspectQueue(workspace, queueScope, signal) {
  try {
    signal?.throwIfAborted()
    const tools = await directChildDirectory(workspace, 'tools')
    if (tools === undefined) return { status: 'unsafe_queue_path' }
    const jobs = await directChildDirectory(tools, 'jobs')
    if (jobs === undefined) return { status: 'unsafe_queue_path' }

    let cmdFiles = 0
    let powershellFiles = 0
    let lockPresent = false
    let stopRequested = false
    const directory = await fs.opendir(jobs)
    for await (const entry of directory) {
      signal?.throwIfAborted()
      if (!entry.isFile()) continue
      const filename = entry.name.toLowerCase()
      if (filename === '_runner.lock') lockPresent = true
      if (filename === '_stop') stopRequested = true
      if (filename.startsWith('_') || filename.startsWith('.')) continue
      const extension = extname(filename)
      if (extension === '.cmd') cmdFiles += 1
      if (extension === '.ps1') powershellFiles += 1
    }

    const runner = await readRunnerStatus(jobs)
    signal?.throwIfAborted()
    return { status: 'available', queueScope, cmdFiles, powershellFiles, lockPresent, stopRequested, ...runner }
  } catch (error) {
    signal?.throwIfAborted()
    return { status: error.code === 'ENOENT' ? 'queue_missing' : 'queue_unreadable' }
  }
}

async function inspectSession(cwd, getWorkspaces, signal) {
  if (!isQualifiedPath(cwd)) return { status: 'no_workspace' }
  signal?.throwIfAborted()
  let root
  try {
    root = await fs.realpath(cwd)
  } catch (error) {
    signal?.throwIfAborted()
    return { status: error.code === 'ENOENT' ? 'queue_missing' : 'queue_unreadable' }
  }

  const direct = await inspectQueue(root, 'session', signal)
  if (direct.status !== 'queue_missing') return direct

  const parent = nearestRegisteredWorkspace(root, getWorkspaces())
  if (parent === undefined || parent === root) return direct
  return inspectRegisteredWorkspace(parent, signal)
}

async function inspectRegisteredWorkspace(workspace, signal) {
  signal?.throwIfAborted()
  // The registry canonicalizes paths on registration. A replaced alias must not redirect a lookup.
  try {
    if (await fs.realpath(workspace) !== workspace) return { status: 'unsafe_queue_path' }
  } catch (error) {
    signal?.throwIfAborted()
    return { status: error.code === 'ENOENT' ? 'queue_missing' : 'queue_unreadable' }
  }
  return inspectQueue(workspace, 'registered_workspace', signal)
}

async function inspectSettings(getWorkspaces, signal) {
  const workspaces = new Set(getWorkspaces().map(({ path }) => path)
    .filter(path => isQualifiedPath(path) && path !== parse(path).root))
  if (workspaces.size === 0) return { status: 'no_workspace' }

  let queue
  let unavailable = { status: 'queue_missing' }
  for (const workspace of workspaces) {
    const result = await inspectRegisteredWorkspace(workspace, signal)
    if (result.status === 'available') {
      if (queue) return { status: 'multiple_workspaces' }
      queue = result
    } else if (result.status !== 'queue_missing') {
      unavailable = result
    }
  }
  return queue ?? unavailable
}

function sendJson(response, status, data, headers = {}) {
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    ...headers,
  })
  response.end(JSON.stringify(data))
}

function registerSettingsRoute(ctx, getWorkspaces) {
  ctx.inject?.(['webServer'], webCtx => {
    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: settingsPath,
      auth: 'required',
      async handler(request, response, peer) {
        // 0.2.2-rc.5 的 webserver 不传 peer，也没有 auth 字段：本地只读访问直接放行。
        // 0.2.3+ 由 auth: 'required' 完成认证，peer 存在时仍只允许 owner。
        const principal = peer?.principal?.kind
        if (principal !== undefined && principal !== 'owner') {
          sendJson(response, 403, { status: 'forbidden' })
          return
        }
        if (request.method !== 'GET') {
          sendJson(response, 405, { status: 'method_not_allowed' }, { allow: 'GET' })
          return
        }

        const controller = new AbortController()
        response.once('close', () => controller.abort())
        try {
          const result = await inspectSettings(getWorkspaces, controller.signal)
          if (!controller.signal.aborted) sendJson(response, 200, result)
        } catch {
          if (!controller.signal.aborted && !response.headersSent) {
            sendJson(response, 500, { status: 'queue_unreadable' })
          }
        }
      },
    }), 'dsh-queue-status settings route')
  })
}

export function apply(ctx) {
  const getWorkspaces = () => ctx.get?.('workspaceRegistry')?.list() ?? []
  registerSettingsRoute(ctx, getWorkspaces)
  ctx.tools.register({
    name: 'dsh_queue_status',
    description: 'Read tools/jobs under the original session directory or its nearest registered workspace. '
      + 'Returns script counts, heartbeat age and a runner diagnosis based on the lock PID and heartbeat record. '
      + 'Counts can include in-progress jobs. A running diagnosis is evidence from the markers and PID, not process identity verification.',
    parameters: { type: 'object', properties: {}, additionalProperties: false },
    output: {
      schema: {
        type: 'object',
        additionalProperties: false,
        required: ['status'],
        properties: {
          status: { type: 'string', enum: statusValues },
          queueScope: { type: 'string', enum: ['session', 'registered_workspace'] },
          cmdFiles: { type: 'integer' },
          powershellFiles: { type: 'integer' },
          lockPresent: { type: 'boolean' },
          stopRequested: { type: 'boolean' },
          heartbeat: { type: 'string', enum: heartbeatValues },
          heartbeatAgeSeconds: { type: 'integer' },
          runnerStatus: { type: 'string', enum: runnerStatusValues },
          runnerMode: { type: 'string', enum: ['user', 'admin'] },
        },
      },
      render: (_args, value) => [{ type: 'text', text: JSON.stringify(value, null, 2) }],
    },
    async execute(_args, execution) {
      return inspectSession(execution.agent?.session.header.cwd, getWorkspaces, execution.signal)
    },
  })
}
