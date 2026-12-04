import { constants } from 'node:fs'
import { lstat, open } from 'node:fs/promises'
import { join } from 'node:path'

const maxMarkerBytes = 128
const freshHeartbeatSeconds = 15
const openFlags = constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0)

async function readMarker(path) {
  const unavailable = { state: 'unavailable' }
  try {
    const entry = await lstat(path, { bigint: true })
    if (!entry.isFile() || entry.nlink !== 1n || entry.size > BigInt(maxMarkerBytes)) return unavailable

    const file = await open(path, openFlags)
    try {
      const before = await file.stat({ bigint: true })
      if (!before.isFile() || before.nlink !== 1n || before.dev !== entry.dev || before.ino !== entry.ino) {
        return unavailable
      }
      const buffer = Buffer.alloc(maxMarkerBytes + 1)
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0)
      const after = await file.stat({ bigint: true })
      if (bytesRead > maxMarkerBytes || BigInt(bytesRead) !== before.size
        || before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ctimeNs !== after.ctimeNs) {
        return unavailable
      }
      return { state: 'available', text: buffer.toString('utf8', 0, bytesRead) }
    } finally {
      await file.close()
    }
  } catch (error) {
    return error.code === 'ENOENT' ? { state: 'missing' } : unavailable
  }
}

function parsePid(value) {
  if (!/^[1-9]\d{0,9}$/.test(value)) return undefined
  const pid = Number(value)
  return pid <= 0x7fffffff ? pid : undefined
}

function parseHeartbeat(marker) {
  if (marker.state !== 'available') return { heartbeat: marker.state }
  const record = /^(\d{1,12}(?:\.\d{1,6})?)\r?\n([1-9]\d{0,9})\r?\n(admin|user)(?:\r?\n)?$/.exec(marker.text)
  if (!record) return { heartbeat: 'unavailable' }

  const [, timestamp, rawPid, mode] = record
  const pid = parsePid(rawPid)
  const elapsed = Date.now() - Number(timestamp) * 1000
  if (pid === undefined || Number(timestamp) === 0 || elapsed < -1000) return { heartbeat: 'unavailable' }

  const heartbeatAgeSeconds = Math.floor(Math.max(0, elapsed) / 1000)
  return {
    heartbeat: heartbeatAgeSeconds < freshHeartbeatSeconds ? 'fresh' : 'stale',
    heartbeatAgeSeconds,
    pid,
    mode,
  }
}

function probeProcess(pid) {
  try {
    // Signal 0 only checks whether the PID exists and is accessible.
    process.kill(pid, 0)
    return 'present'
  } catch (error) {
    return error.code === 'ESRCH' ? 'missing' : 'unknown'
  }
}

function classifyRunner(lock, heartbeat) {
  if (lock.state === 'missing') return { runnerStatus: 'no_lock' }
  const pid = lock.state === 'available' ? parsePid(lock.text.trim()) : undefined
  if (pid === undefined) return { runnerStatus: 'unknown' }

  const processState = probeProcess(pid)
  if (processState === 'missing') return { runnerStatus: 'stale_lock' }
  if (processState === 'unknown') return { runnerStatus: 'unknown' }
  if (heartbeat.heartbeat === 'missing') return { runnerStatus: 'heartbeat_missing' }
  if (heartbeat.heartbeat === 'unavailable') return { runnerStatus: 'unknown' }
  if (heartbeat.pid !== pid) return { runnerStatus: 'pid_mismatch' }
  if (heartbeat.heartbeat === 'stale') return { runnerStatus: 'heartbeat_stale' }
  return { runnerStatus: 'running', runnerMode: heartbeat.mode }
}

export async function readRunnerStatus(jobs) {
  const [lock, marker] = await Promise.all([
    readMarker(join(jobs, '_runner.lock')),
    readMarker(join(jobs, '_alive.txt')),
  ])
  const heartbeat = parseHeartbeat(marker)
  const { pid, mode, ...publicHeartbeat } = heartbeat
  return { ...publicHeartbeat, ...classifyRunner(lock, heartbeat) }
}
