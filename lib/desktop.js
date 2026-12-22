/**
 * macOS app-instance launcher.
 *
 * Electron scopes its single-instance lock to `app.getPath('userData')`.
 * A managed DSH_HOME alone is therefore not enough to run a second Desktop
 * instance. Each launched clone receives its own userData directory in
 * addition to its DSH_HOME. The installed application is never copied.
 */
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { delay, isProcessAlive, redactToken } from './store.js'

/** @param {string} appPath */
function readableAppExecutable(appPath) {
  const executableDir = join(appPath, 'Contents', 'MacOS')
  try {
    const plist = readFileSync(join(appPath, 'Contents', 'Info.plist'), 'utf8')
    const match = plist.match(/<key>CFBundleExecutable<\/key>\s*<string>([^<]+)<\/string>/u)
    const name = match ? match[1] : basename(appPath, '.app')
    const candidate = join(executableDir, name)
    return existsSync(candidate) ? candidate : null
  } catch {
    return null
  }
}

/**
 * Locate the installed DeepSeek Harness macOS application.
 * @param {{desktopAppPath?: string} | undefined} config
 * @returns {{supported: boolean, available: boolean, path: string | null, executable: string | null, reason: string | null}}
 */
export function resolveDesktopApp(config) {
  if (process.platform !== 'darwin') {
    return { supported: false, available: false, path: null, executable: null, reason: 'macos-only' }
  }
  const candidates = []
  const configured = config && typeof config.desktopAppPath === 'string' ? config.desktopAppPath.trim() : ''
  if (configured !== '') candidates.push(configured)
  if (typeof process.env.DSH_PROFILE_SWITCHER_DESKTOP_APP === 'string') {
    candidates.push(process.env.DSH_PROFILE_SWITCHER_DESKTOP_APP)
  }
  const running = process.execPath.match(/^(.*\.app)\/Contents\/MacOS\//u)
  if (running) candidates.push(running[1])
  candidates.push('/Applications/DeepSeek Harness.app', join(homedir(), 'Applications', 'DeepSeek Harness.app'))
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || candidate.trim() === '') continue
    const appPath = candidate.trim()
    if (!existsSync(appPath)) continue
    const executable = readableAppExecutable(appPath)
    if (executable) return { supported: true, available: true, path: appPath, executable, reason: null }
  }
  return { supported: true, available: false, path: null, executable: null, reason: 'app-not-found' }
}

/** @param {string} root @param {string} name */
export function desktopUserData(root, name) {
  return join(root, 'instances', name, 'desktop-user-data')
}

/** @param {Record<string, string | undefined>} base */
function desktopBaseEnvironment(base) {
  const env = { ...base }
  for (const key of Object.keys(env)) {
    if (key.startsWith('DSH_') || key.startsWith('ELECTRON_')) delete env[key]
  }
  return env
}

/**
 * Environment for a child Desktop main process. Node-mode and the current
 * Host's launch facts must not leak into the new application.
 * @param {Record<string, string | undefined>} base
 * @param {{root: string, name: string, home: string}} input
 */
export function desktopEnvironment(base, { root, name, home }) {
  const env = desktopBaseEnvironment(base)
  env.DSH_HOME = home
  env.DSH_PROFILE_SWITCHER_ROOT = root
  env.DSH_PROFILE_SWITCHER_PROFILE = name
  return env
}

/**
 * Environment for reopening the unmanaged default Desktop environment. It
 * keeps the shared switcher root but deliberately omits the managed-profile
 * marker, so the new process remains the default environment.
 * @param {Record<string, string | undefined>} base
 * @param {{root: string, home: string}} input
 */
export function defaultDesktopEnvironment(base, { root, home }) {
  const env = desktopBaseEnvironment(base)
  env.DSH_HOME = home
  env.DSH_PROFILE_SWITCHER_ROOT = root
  return env
}

/**
 * Whether a recorded PID is still our Desktop process. Checking only kill(pid,
 * 0) could mistake a recycled PID for the clone.
 * @param {any} record
 * @param {{alive?: (pid: number) => boolean, commandOf?: (pid: number) => string}} [probe]
 */
export function isDesktopInstanceAlive(record, probe = {}) {
  if (!record || !Number.isInteger(record.pid) || record.pid <= 0) return false
  const alive = probe.alive ?? isProcessAlive
  if (!alive(record.pid)) return false
  if (process.platform !== 'darwin' && !probe.commandOf) return true
  try {
    const command = probe.commandOf
      ? probe.commandOf(record.pid)
      : execFileSync('/bin/ps', ['-p', String(record.pid), '-o', 'command='], { encoding: 'utf8', timeout: 2_000 })
    return typeof command === 'string' && command.includes(`--user-data-dir=${record.userData}`)
  } catch {
    return false
  }
}

/**
 * Launch one independent Desktop process. The short settle window catches an
 * immediate single-instance or startup failure before reporting success.
 * @param {object} input
 * @param {string} input.executable
 * @param {string} input.root
 * @param {string} input.name
 * @param {string} input.home
 * @param {string} [input.logPath]
 * @param {Record<string, string | undefined>} [input.env]
 * @param {string} input.appPath
 * @param {(command: string, args: string[], options: object) => unknown} [input.runOpen]
 * @param {() => string} [input.readProcesses]
 * @param {number} [input.settleMs]
 * @returns {Promise<{pid: number, processGroup: number, userData: string, logPath: string}>}
 */
export async function launchDesktop({
  executable,
  appPath,
  root,
  name,
  home,
  logPath = join(root, 'logs', `desktop-${name}.log`),
  runOpen = (command, args, options) => execFileSync(command, args, options),
  readProcesses = () => execFileSync('/bin/ps', ['-ax', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 3_000 }),
  settleMs = 1_500,
}) {
  const userData = desktopUserData(root, name)
  mkdirSync(userData, { recursive: true, mode: 0o700 })
  mkdirSync(dirname(logPath), { recursive: true, mode: 0o700 })
  const stdoutPath = `${logPath}.out`
  writeFileSync(logPath, '', { mode: 0o600 })
  writeFileSync(stdoutPath, '', { mode: 0o600 })
  const env = desktopEnvironment(process.env, { root, name, home })
  const args = [
    '-n',
    '-a', appPath,
    '--stdout', stdoutPath,
    '--stderr', logPath,
    '--env', `DSH_HOME=${home}`,
    '--env', `DSH_PROFILE_SWITCHER_ROOT=${root}`,
    '--env', `DSH_PROFILE_SWITCHER_PROFILE=${name}`,
    '--args',
    `--user-data-dir=${userData}`,
  ]
  try {
    runOpen('/usr/bin/open', args, { timeout: 10_000, env })
  } catch (error) {
    const detail = error && (error.stderr || error.message)
    throw new Error(`Could not launch the DeepSeek Harness app with open: ${detail || 'unknown error'}`)
  }
  await delay(settleMs)
  let processes = ''
  try { processes = readProcesses() } catch {}
  const pid = findDesktopProcess(processes, executable, userData)
  if (pid === null) {
    let tail = ''
    try { tail = redactToken(readFileSync(logPath, 'utf8').slice(-1200)).trim() } catch {}
    throw new Error(`The DeepSeek Harness app exited before it was ready.${tail ? ` ${tail}` : ''} Log: ${logPath}`)
  }
  return { pid, processGroup: pid, userData, logPath }
}

/**
 * Open the installed app with its normal Electron userData, so it reopens the
 * original default environment rather than one of the managed clones.
 * @param {object} input
 * @param {string} input.executable
 * @param {string} input.appPath
 * @param {string} input.root
 * @param {string} input.home
 * @param {string} [input.logPath]
 * @param {(command: string, args: string[], options: object) => unknown} [input.runOpen]
 * @param {() => string} [input.readProcesses]
 * @param {number} [input.settleMs]
 * @returns {Promise<{pid: number, logPath: string}>}
 */
export async function launchDefaultDesktop({
  executable,
  appPath,
  root,
  home,
  logPath = join(root, 'logs', 'desktop-default.log'),
  runOpen = (command, args, options) => execFileSync(command, args, options),
  readProcesses = () => execFileSync('/bin/ps', ['-ax', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 3_000 }),
  settleMs = 1_500,
}) {
  mkdirSync(dirname(logPath), { recursive: true, mode: 0o700 })
  const stdoutPath = `${logPath}.out`
  writeFileSync(logPath, '', { mode: 0o600 })
  writeFileSync(stdoutPath, '', { mode: 0o600 })
  const env = defaultDesktopEnvironment(process.env, { root, home })
  const args = [
    '-n',
    '-a', appPath,
    '--stdout', stdoutPath,
    '--stderr', logPath,
    '--env', `DSH_HOME=${home}`,
    '--env', `DSH_PROFILE_SWITCHER_ROOT=${root}`,
  ]
  try {
    runOpen('/usr/bin/open', args, { timeout: 10_000, env })
  } catch (error) {
    const detail = error && (error.stderr || error.message)
    throw new Error(`Could not reopen the DeepSeek Harness app with open: ${detail || 'unknown error'}`)
  }
  await delay(settleMs)
  let processes = ''
  try { processes = readProcesses() } catch {}
  const pid = findDefaultDesktopProcess(processes, executable)
  if (pid === null) {
    let tail = ''
    try { tail = redactToken(readFileSync(logPath, 'utf8').slice(-1200)).trim() } catch {}
    throw new Error(`The default DeepSeek Harness app exited before it was ready.${tail ? ` ${tail}` : ''} Log: ${logPath}`)
  }
  return { pid, logPath }
}

/**
 * Ask the already-running clone to show itself. A second launch with the same
 * userData fails Electron's single-instance lock and emits `second-instance`
 * in the primary process, whose handler focuses the existing window.
 * @param {{appPath: string, root: string, name: string, home: string, runOpen?: Function}} input
 */
export function focusDesktop({
  appPath,
  root,
  name,
  home,
  runOpen = (command, args, options) => execFileSync(command, args, options),
}) {
  const userData = desktopUserData(root, name)
  const args = [
    '-n',
    '-a', appPath,
    '--env', `DSH_HOME=${home}`,
    '--env', `DSH_PROFILE_SWITCHER_ROOT=${root}`,
    '--env', `DSH_PROFILE_SWITCHER_PROFILE=${name}`,
    '--args',
    `--user-data-dir=${userData}`,
  ]
  try {
    runOpen('/usr/bin/open', args, {
      timeout: 10_000,
      env: desktopEnvironment(process.env, { root, name, home }),
    })
  } catch (error) {
    const detail = error && (error.stderr || error.message)
    throw new Error(`Could not show the DeepSeek Harness app: ${detail || 'unknown error'}`)
  }
}

/**
 * Wake the already-running default window through Electron's normal
 * second-instance handler. No custom userData is passed, so this only targets
 * the original unmanaged app instance.
 * @param {{appPath: string, root: string, home: string, runOpen?: Function}} input
 */
export function focusDefaultDesktop({
  appPath,
  root,
  home,
  runOpen = (command, args, options) => execFileSync(command, args, options),
}) {
  const args = [
    '-n',
    '-a', appPath,
    '--env', `DSH_HOME=${home}`,
    '--env', `DSH_PROFILE_SWITCHER_ROOT=${root}`,
  ]
  try {
    runOpen('/usr/bin/open', args, {
      timeout: 10_000,
      env: defaultDesktopEnvironment(process.env, { root, home }),
    })
  } catch (error) {
    const detail = error && (error.stderr || error.message)
    throw new Error(`Could not show the default DeepSeek Harness app: ${detail || 'unknown error'}`)
  }
}

/**
 * Pick the main process, not its Chromium helpers, for this clone's userData.
 * @param {string} processes
 * @param {string} executable
 * @param {string} userData
 */
export function findDesktopProcess(processes, executable, userData) {
  const marker = `--user-data-dir=${userData}`
  const matches = []
  for (const line of String(processes).split('\n')) {
    const match = line.match(/^\s*(\d+)\s+(.+)$/u)
    if (!match) continue
    const pid = Number(match[1])
    const command = match[2]
    if (!command.includes(marker) || command.includes(' --type=')) continue
    if (command.trim() === executable || command.includes(executable + ' ')) matches.push(pid)
  }
  return matches.length === 0 ? null : Math.min(...matches)
}

/**
 * Pick the main process of the ordinary app instance. Managed clones always
 * carry a custom userData argument, and Desktop Hosts are Node-mode children
 * started from the same executable. Neither belongs to the default app.
 * @param {string} processes
 * @param {string} executable
 */
export function findDefaultDesktopProcess(processes, executable) {
  const matches = []
  for (const line of String(processes).split('\n')) {
    const match = line.match(/^\s*(\d+)\s+(.+)$/u)
    if (!match) continue
    const pid = Number(match[1])
    const command = match[2]
    if (command.includes(' --type=') || command.includes('--user-data-dir=')) continue
    if (command.includes('--expose-internals') || command.includes('dsh-desktop-host')) continue
    if (/(?:^|\s)\S+\.m?js(?:\s|$)/u.test(command)) continue
    if (command.trim() === executable || command.includes(executable + ' ')) matches.push(pid)
  }
  return matches.length === 0 ? null : Math.min(...matches)
}

/**
 * Find the default Desktop app's main process. The process scan is
 * best-effort, just like the managed-clone probe above.
 * @param {string} executable
 * @param {() => string} [readProcesses]
 */
export function findRunningDefaultDesktop(executable, readProcesses = () => execFileSync('/bin/ps', ['-ax', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 3_000 })) {
  try {
    return findDefaultDesktopProcess(readProcesses(), executable)
  } catch {
    return null
  }
}

/**
 * Whether the default Desktop app is currently running. The process scan is
 * best-effort, just like the managed-clone probe above.
 * @param {string} executable
 * @param {() => string} [readProcesses]
 */
export function isDefaultDesktopAlive(executable, readProcesses) {
  return findRunningDefaultDesktop(executable, readProcesses) !== null
}

/**
 * Ask macOS to terminate exactly one running application through its normal
 * Cocoa quit path. Sending SIGTERM to the Electron process group also kills
 * Chromium's renderer, which the Desktop main process reports as a renderer
 * crash while it is still handling the signal.
 * @param {number} pid
 * @param {{run?: (command: string, args: string[], options: object) => unknown, timeoutMs?: number}} [options]
 */
export function requestDesktopQuit(pid, options = {}) {
  const run = options.run ?? ((command, args, settings) => execFileSync(command, args, settings))
  const script = [
    'ObjC.import("AppKit")',
    'function run(argv) {',
    '  var pid = Number(argv[0])',
    '  var app = $.NSRunningApplication.runningApplicationWithProcessIdentifier(pid)',
    '  if (!app || app.terminated) return "missing"',
    '  if (!app.terminate) throw new Error("macOS refused the quit request")',
    '  return "requested"',
    '}',
  ].join('\n')
  let result
  try {
    result = run('/usr/bin/osascript', ['-l', 'JavaScript', '-e', script, String(pid)], {
      encoding: 'utf8',
      timeout: options.timeoutMs ?? 5_000,
    })
  } catch (error) {
    const detail = error && (error.stderr || error.message)
    throw new Error(`Could not ask the DeepSeek Harness app to quit: ${detail || 'unknown error'}`)
  }
  if (String(result).trim() === 'requested') return true
  if (String(result).trim() === 'missing') return false
  throw new Error('Could not ask the DeepSeek Harness app to quit: unexpected response')
}

/**
 * Stop exactly the recorded instance, after rechecking that it is still the
 * one with the expected userData argument. Prefer the app's own quit path so
 * its windows and renderer shut down normally. Do not force-kill a running app
 * that is waiting for the user to answer its quit confirmation.
 * @param {any} record
 * @param {{probe?: any, quit?: (pid: number) => boolean, sleep?: (ms: number) => Promise<void>, graceMs?: number}} [options]
 */
export async function stopDesktop(record, options = {}) {
  const probe = options.probe ?? {}
  const quit = options.quit ?? ((pid) => requestDesktopQuit(pid))
  const sleep = options.sleep ?? delay
  const graceMs = options.graceMs ?? 8_000
  if (!isDesktopInstanceAlive(record, probe)) return { stopped: false, wasRunning: false }
  if (!quit(record.pid)) return { stopped: true, wasRunning: true }
  const deadline = Date.now() + graceMs
  while (isDesktopInstanceAlive(record, probe) && Date.now() < deadline) await sleep(100)
  return { stopped: !isDesktopInstanceAlive(record, probe), wasRunning: true }
}

/**
 * Stop the original default Desktop app through macOS. It has no custom
 * userData argument, so liveness is checked by its main PID rather than the
 * managed-clone marker.
 * @param {any} record
 * @param {{alive?: (pid: number) => boolean, quit?: (pid: number) => boolean, sleep?: (ms: number) => Promise<void>, graceMs?: number}} [options]
 */
export async function stopDefaultDesktop(record, options = {}) {
  const alive = options.alive ?? isProcessAlive
  const quit = options.quit ?? ((pid) => requestDesktopQuit(pid))
  const sleep = options.sleep ?? delay
  const graceMs = options.graceMs ?? 8_000
  if (!record || !Number.isInteger(record.pid) || !alive(record.pid)) return { stopped: false, wasRunning: false }
  if (!quit(record.pid)) return { stopped: true, wasRunning: true }
  const deadline = Date.now() + graceMs
  while (alive(record.pid) && Date.now() < deadline) await sleep(100)
  return { stopped: !alive(record.pid), wasRunning: true }
}
