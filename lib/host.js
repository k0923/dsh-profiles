/** Host half of Profile switcher: profile registry, host spawning and the owner RPC channel. */
import { spawn } from 'node:child_process'
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, statSync } from 'node:fs'
import { connect } from 'node:net'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  applySharedToDefault,
  detachProfileHomePatch,
  ensureSharedModels,
  modelSummary,
  setupModelSharing,
  sharedPatchPath,
} from './models.js'
import {
  desktopUserData,
  focusDesktop,
  isDesktopInstanceAlive,
  launchDesktop,
  resolveDesktopApp,
  stopDesktop,
} from './desktop.js'
import {
  setModelsShared,
  setupSharingPolicyWatcher,
  sharedModelsEnabled,
} from './sharing.js'
import {
  ProfileError,
  countBundles,
  countWorkspaces,
  delay,
  detectCurrentName,
  isHostAlive,
  isProcessAlive,
  profileHome,
  readLogSince,
  readDesktopState,
  readRegistry,
  readState,
  redactToken,
  registryPath,
  resolveRegistryRoot,
  scaffoldDesktopProfile,
  scaffoldProfile,
  updateState,
  updateDesktopState,
  validateLabel,
  validateOpenWith,
  validateProfileName,
  withRootLock,
  writeJsonAtomic,
} from './store.js'

export const CHANNEL = '/profile-switcher'
const SPAWN_TIMEOUT_MS = 45_000
const pendingSpawns = new Map()

/** @param {unknown} value */
function ok(value) {
  return { ok: true, value }
}

/** @param {string} code @param {string} message */
function fail(code, message) {
  return { ok: false, error: { code, message, details: {} } }
}

/** @param {string} packageDir */
function bundleNameOf(packageDir) {
  try {
    const manifest = JSON.parse(readFileSync(join(packageDir, 'package.json'), 'utf8'))
    if (typeof manifest.name === 'string' && manifest.name !== '') return manifest.name
  } catch {}
  return '@local/profile-switcher'
}

/**
 * Remember owner login links. A managed browser host records itself so that
 * "Open" can create another page for the current profile without spawning a
 * second host over the same DSH_HOME.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 */
async function rememberDefaultHost(ctx, root) {
  const profileContext = ctx.profileContext
  if (!profileContext || typeof profileContext.home !== 'string') return
  const registry = readRegistry(root)
  const currentName = detectCurrentName(root, registry, profileContext.home)
  let loginUrl
  const gateway = typeof ctx.get === 'function' ? ctx.get('typertGateway') : undefined
  const remote = typeof ctx.get === 'function' ? ctx.get('remoteConnection') : undefined
  if (remote && gateway && typeof gateway.invoke === 'function' && ctx.connection && ctx.connection.browserPeer) {
    try {
      const value = await gateway.invoke({
        namespace: 'remoteConnection',
        method: 'loginUrl',
        args: {},
        peer: ctx.connection.browserPeer,
        signal: AbortSignal.timeout(3_000),
      })
      if (typeof value === 'string' && value !== '') loginUrl = value
    } catch (error) {
      console.warn('[profile-switcher] could not read the default login link:', error instanceof Error ? error.message : String(error))
    }
  }
  if (typeof loginUrl !== 'string' || loginUrl === '') return
  if (currentName !== null) {
    if (profileContext.name !== 'web') return
    const existing = readState(root).hosts[currentName]
    if (existing && existing.home === profileContext.home && existing.pid === process.pid && isProcessAlive(existing.pid)) return
    let port
    try { port = Number(new URL(loginUrl).port) } catch { return }
    if (!Number.isInteger(port) || port <= 0) return
    await updateState(root, (state) => {
      state.hosts[currentName] = {
        pid: process.pid,
        port,
        url: loginUrl,
        startedAt: new Date().toISOString(),
        home: profileContext.home,
      }
    })
    return
  }
  const current = readState(root).defaultHost
  if (current && current.pid === process.pid && current.url === loginUrl
    && current.home === profileContext.home && current.dshProfile === profileContext.name) return
  await updateState(root, (state) => {
    state.defaultHost = {
      pid: process.pid,
      home: profileContext.home,
      dshProfile: profileContext.name || '',
      url: loginUrl,
      updatedAt: new Date().toISOString(),
    }
  })
}

/** @param {import('@deepseek-ai/cordis').Context} ctx */
async function snapshot(ctx, root, config) {
  await rememberDefaultHost(ctx, root)
  await ensureSharedModels(ctx, root)
  const registry = readRegistry(root)
  const state = readState(root)
  const desktopState = readDesktopState(root)
  const profileContext = ctx.profileContext
  const currentName = detectCurrentName(root, registry, profileContext && profileContext.home)
  const profiles = Object.values(registry.profiles)
    .sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)) || left.name.localeCompare(right.name))
    .map((entry) => {
      const home = profileHome(root, entry.name)
      const host = state.hosts[entry.name]
      const app = desktopState.apps[entry.name]
      const hostAlive = isHostAlive(host) && host.home === home
      const appAlive = isDesktopInstanceAlive(app) && app.home === home
      return {
        name: entry.name,
        label: entry.label,
        createdAt: entry.createdAt,
        lastUsedAt: entry.lastUsedAt,
        home,
        workspaceCount: countWorkspaces(home),
        bundleCount: countBundles(home),
        openWith: desktopState.preferences.profiles[entry.name]
          || (entry.name === currentName
            ? ((profileContext && profileContext.name) === 'desktop' ? 'desktop' : 'browser')
            : 'ask'),
        isCurrent: entry.name === currentName,
        running: hostAlive || appAlive,
        runningMode: appAlive ? 'desktop' : hostAlive ? 'browser' : null,
      }
    })
  const defaultHost = state.defaultHost
  const desktopApp = resolveDesktopApp(config)
  const sharing = currentName === null ? null : { models: sharedModelsEnabled(root) }
  return {
    root,
    current: {
      name: currentName,
      label: currentName === null ? null : (registry.profiles[currentName] && registry.profiles[currentName].label) || currentName,
      home: (profileContext && profileContext.home) || null,
      dshProfile: (profileContext && profileContext.name) || null,
    },
    default: defaultHost === null
      ? null
      : {
          home: defaultHost.home,
          dshProfile: defaultHost.dshProfile,
          running: isProcessAlive(defaultHost.pid),
          isCurrent: currentName === null,
        },
    preferences: { defaultOpenWith: desktopState.preferences.defaultOpenWith },
    capabilities: {
      platform: process.platform,
      desktopApp,
      sharing: currentName !== null,
    },
    sharing,
    profiles,
  }
}

/**
 * Create the fresh profile files and register the new profile.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 * @param {{name?: unknown, label?: unknown}} payload
 * @param {string} packageDir
 * @param {string} bundleName
 */
async function createProfile(ctx, root, payload, packageDir, bundleName, config) {
  const name = validateProfileName(payload && payload.name)
  const label = validateLabel(payload && payload.label, name)
  const openWith = validateOpenWith(payload && payload.openWith)
  await withRootLock(root, () => {
    const registry = readRegistry(root)
    if (registry.profiles[name] || existsSync(profileHome(root, name))) {
      throw new ProfileError('already-exists', `A profile named "${name}" already exists.`)
    }
    scaffoldProfile({ root, name, bundleDir: packageDir, bundleName })
    scaffoldDesktopProfile({ root, name, bundleDir: packageDir, bundleName })
    registry.profiles[name] = {
      name,
      label,
      createdAt: new Date().toISOString(),
      lastUsedAt: null,
    }
    writeJsonAtomic(registryPath(root), registry)
  })
  await updateDesktopState(root, (state) => {
    state.preferences.profiles[name] = openWith
  })
  return await snapshot(ctx, root, config)
}

/** @param {string} text */
function extractWebUrl(text) {
  const clean = text.replace(/\u001b\[[0-9;]*m/gu, '')
  const match = clean.match(/https?:\/\/[^\s"'<>]+\?token=[^\s"'<>]+/u)
  return match ? match[0] : null
}

/** @param {number} port @param {number} [timeoutMs] */
function canConnect(port, timeoutMs = 800) {
  if (!Number.isInteger(port) || port <= 0) return Promise.resolve(false)
  return new Promise((resolvePromise) => {
    let settled = false
    const socket = connect({ host: '127.0.0.1', port })
    const finish = (value) => {
      if (settled) return
      settled = true
      socket.destroy()
      resolvePromise(value)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
    socket.setTimeout(timeoutMs, () => finish(false))
  })
}

/**
 * Build the environment for a managed host. DSH launch facts from this host
 * (profile, session, URL, install anchor) must not leak into the child.
 * @param {string} home @param {string} name @param {string} root
 */
function childEnvironment(home, name, root) {
  const env = { ...process.env }
  const keep = new Set(['DSH_AGENTS_HOME', 'DSH_TELEMETRY_DISABLED'])
  for (const key of Object.keys(env)) {
    if (key.startsWith('DSH_') && !keep.has(key)) delete env[key]
  }
  env.DSH_HOME = home
  env.DSH_PROFILE_SWITCHER_ROOT = root
  env.DSH_PROFILE_SWITCHER_PROFILE = name
  if (process.versions.electron) env.ELECTRON_RUN_AS_NODE = '1'
  return env
}

/**
 * Spawn a `web` host for a managed DSH_HOME and wait for its token URL.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 * @param {string} name
 * @param {string} home
 */
async function spawnHost(ctx, root, name, home) {
  const profileContext = ctx.profileContext
  const installAnchor = profileContext && profileContext.installAnchor
  if (typeof installAnchor !== 'string') {
    throw new ProfileError('spawn-failed', 'The DSH installation path is unavailable in this host.')
  }
  const binPath = join(dirname(installAnchor), 'lib', 'bin.js')
  if (!existsSync(binPath)) {
    throw new ProfileError('spawn-failed', `The DSH CLI entry was not found at ${binPath}.`)
  }
  const logsDir = join(root, 'logs')
  mkdirSync(logsDir, { recursive: true, mode: 0o700 })
  const logPath = join(logsDir, `${name}.log`)
  let startOffset = 0
  try { startOffset = statSync(logPath).size } catch {}
  const fd = openSync(logPath, 'a', 0o600)
  try { chmodSync(logPath, 0o600) } catch {}
  let child
  try {
    child = spawn(process.execPath, [binPath, '--profile', 'web', '--port', '0', '--no-open'], {
      cwd: home,
      env: childEnvironment(home, name, root),
      stdio: ['ignore', fd, fd],
      detached: process.platform !== 'win32',
      windowsHide: true,
    })
  } finally {
    closeSync(fd)
  }
  let spawnError = null
  child.on('error', (error) => { spawnError = error })
  const deadline = Date.now() + SPAWN_TIMEOUT_MS
  try {
    for (;;) {
      const text = readLogSince(logPath, startOffset)
      const url = extractWebUrl(text)
      if (url) {
        const parsed = new URL(url)
        const port = Number(parsed.port)
        await updateState(root, (state) => {
          state.hosts[name] = {
            pid: child.pid,
            port,
            url,
            startedAt: new Date().toISOString(),
            home,
          }
        })
        child.unref()
        return url
      }
      if (spawnError) {
        throw new ProfileError('spawn-failed', `Could not start the profile host: ${spawnError.message}`)
      }
      if (child.exitCode !== null || child.signalCode !== null) {
        const tail = redactToken(readLogSince(logPath, startOffset, 1500)).trim()
        throw new ProfileError('spawn-failed', `The profile host exited before it was ready.${tail ? ` ${tail}` : ''} Log: ${logPath}`)
      }
      if (Date.now() > deadline) {
        try { child.kill('SIGTERM') } catch {}
        throw new ProfileError('spawn-failed', `Timed out waiting for the profile host. Log: ${logPath}`)
      }
      await delay(150)
    }
  } catch (error) {
    try { child.kill('SIGTERM') } catch {}
    throw error
  }
}

/**
 * Reuse a live host for the profile or start a new one.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root @param {string} name @param {string} home
 */
async function ensureHost(ctx, root, name, home) {
  const state = readState(root)
  const existing = state.hosts[name]
  if (existing && existing.home === home && isProcessAlive(existing.pid) && await canConnect(existing.port)) {
    return { url: existing.url, reused: true }
  }
  const key = `${root}\u0000${name}`
  let pending = pendingSpawns.get(key)
  if (pending === undefined) {
    pending = (async () => {
      const url = await spawnHost(ctx, root, name, home)
      return { url, reused: false }
    })().finally(() => { pendingSpawns.delete(key) })
    pendingSpawns.set(key, pending)
  }
  return pending
}

/**
 * Resolve a managed profile's URL, spawning its host when needed.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 * @param {{name?: unknown}} payload
 */
async function switchProfile(ctx, root, payload, { allowCurrent = false } = {}) {
  const name = validateProfileName(payload && payload.name)
  const registry = readRegistry(root)
  const entry = registry.profiles[name]
  if (!entry) throw new ProfileError('not-found', `Profile "${name}" does not exist.`)
  const currentName = detectCurrentName(root, registry, ctx.profileContext && ctx.profileContext.home)
  if (currentName === name && !allowCurrent) {
    throw new ProfileError('already-current', `You are already using "${entry.label}".`)
  }
  const home = profileHome(root, name)
  const app = readDesktopState(root).apps[name]
  if (isDesktopInstanceAlive(app) && app.home === home) {
    throw new ProfileError('desktop-running', `"${entry.label}" is already running as a Mac app. Stop it before switching in the browser.`)
  }
  const starting = readDesktopState(root).starting[name]
  if (starting && Date.now() - Date.parse(starting.startedAt) < 90_000) {
    throw new ProfileError('launch-pending', `"${entry.label}" is already starting.`)
  }
  if (!existsSync(join(home, 'profiles', 'web', 'package.json'))) {
    throw new ProfileError('not-found', `The profile directory for "${name}" is missing.`)
  }
  const host = await ensureHost(ctx, root, name, home)
  await withRootLock(root, () => {
    const latest = readRegistry(root)
    if (latest.profiles[name]) {
      latest.profiles[name].lastUsedAt = new Date().toISOString()
      writeJsonAtomic(registryPath(root), latest)
    }
  })
  await updateDesktopState(root, (state) => { state.preferences.profiles[name] = 'browser' })
  return { name, label: entry.label, url: host.url, reused: host.reused }
}

/**
 * Return to the unmanaged default environment through the owner login link
 * that environment recorded while it was running.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 */
async function switchDefault(ctx, root) {
  const registry = readRegistry(root)
  const currentName = detectCurrentName(root, registry, ctx.profileContext && ctx.profileContext.home)
  if (currentName === null) {
    throw new ProfileError('already-current', 'You are already using the default environment.')
  }
  const host = readState(root).defaultHost
  if (!host) {
    throw new ProfileError('default-not-running', 'The default environment has not been recorded. Open its Settings → Profiles page first.')
  }
  if (!isProcessAlive(host.pid)) {
    throw new ProfileError('default-not-running', 'The default environment is not running. Open its original DSH window first.')
  }
  return { name: null, label: 'Default', url: host.url, reused: true }
}

/**
 * Start this managed profile in its own DeepSeek Harness Desktop process.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 * @param {any} config
 * @param {{name?: unknown}} payload
 * @param {string} packageDir
 * @param {string} bundleName
 */
async function launchProfile(ctx, root, config, payload, packageDir, bundleName) {
  const name = validateProfileName(payload && payload.name)
  const registry = readRegistry(root)
  const entry = registry.profiles[name]
  if (!entry) throw new ProfileError('not-found', `Profile "${name}" does not exist.`)
  const app = resolveDesktopApp(config)
  if (!app.supported) throw new ProfileError('desktop-unsupported', 'Mac app instances are only available on macOS.')
  if (!app.available) {
    throw new ProfileError('app-unavailable', 'The installed DeepSeek Harness macOS app could not be found. Set desktopAppPath or install the app.')
  }
  const home = profileHome(root, name)
  if (!existsSync(join(home, 'profiles', 'web', 'package.json'))) {
    throw new ProfileError('not-found', `The profile directory for "${name}" is missing.`)
  }
  await withRootLock(root, () => {
    const state = readState(root)
    const host = state.hosts[name]
    const desktopState = readDesktopState(root)
    const previous = desktopState.apps[name]
    if (isHostAlive(host) && host.home === home) {
      throw new ProfileError('browser-running', `"${entry.label}" is already running in the browser. Stop it before launching the Mac app.`)
    }
    if (isDesktopInstanceAlive(previous) && previous.home === home) {
      throw new ProfileError('already-running', `"${entry.label}" is already running as a Mac app.`)
    }
    const starting = desktopState.starting[name]
    if (starting && Date.now() - Date.parse(starting.startedAt) < 90_000) {
      throw new ProfileError('launch-pending', `"${entry.label}" is already starting.`)
    }
  })
  scaffoldDesktopProfile({ root, name, bundleDir: packageDir, bundleName })
  await updateDesktopState(root, (state) => {
    const pending = state.starting[name]
    if (pending && Date.now() - Date.parse(pending.startedAt) < 90_000) {
      throw new ProfileError('launch-pending', `"${entry.label}" is already starting.`)
    }
    const host = readState(root).hosts[name]
    const previous = state.apps[name]
    if (isHostAlive(host) && host.home === home) {
      throw new ProfileError('browser-running', `"${entry.label}" is already running in the browser.`)
    }
    if (isDesktopInstanceAlive(previous) && previous.home === home) {
      throw new ProfileError('already-running', `"${entry.label}" is already running as a Mac app.`)
    }
    state.starting[name] = {
      home,
      userData: desktopUserData(root, name),
      startedAt: new Date().toISOString(),
    }
  })
  let launched
  try {
    launched = await launchDesktop({
      executable: app.executable,
      appPath: app.path || dirname(dirname(dirname(app.executable))),
      root,
      name,
      home,
    })
  } catch (error) {
    await updateDesktopState(root, (state) => { delete state.starting[name] }).catch(() => {})
    throw new ProfileError('spawn-failed', error instanceof Error ? error.message : String(error))
  }
  await updateDesktopState(root, (state) => {
    state.apps[name] = { ...launched, home, startedAt: new Date().toISOString() }
    delete state.starting[name]
  })
  await withRootLock(root, () => {
    const latest = readRegistry(root)
    if (latest.profiles[name]) {
      latest.profiles[name].lastUsedAt = new Date().toISOString()
      writeJsonAtomic(registryPath(root), latest)
    }
  })
  await updateDesktopState(root, (state) => { state.preferences.profiles[name] = 'desktop' })
  return { name, label: entry.label, pid: launched.pid, mode: 'desktop' }
}

/**
 * Open a profile using its remembered mode, or an explicitly requested mode
 * for the first open. Browser opens reuse the running Host and let the page
 * create another tab. A running Mac app is focused instead of launched again.
 */
async function openProfile(ctx, root, config, payload, packageDir, bundleName) {
  const name = validateProfileName(payload && payload.name)
  const registry = readRegistry(root)
  const entry = registry.profiles[name]
  if (!entry) throw new ProfileError('not-found', `Profile "${name}" does not exist.`)
  const home = profileHome(root, name)
  const currentName = detectCurrentName(root, registry, ctx.profileContext && ctx.profileContext.home)
  const desktopState = readDesktopState(root)
  const host = readState(root).hosts[name]
  const app = desktopState.apps[name]
  const runningApp = isDesktopInstanceAlive(app) && app.home === home
  const runningHost = isHostAlive(host) && host.home === home
  let mode = payload && payload.mode
  if (mode === undefined || mode === null || mode === '') {
    const remembered = desktopState.preferences.profiles[name]
    if (remembered === 'browser' || remembered === 'desktop') mode = remembered
    else if (runningApp) mode = 'desktop'
    else if (runningHost) mode = 'browser'
    else if (currentName === name) mode = (ctx.profileContext && ctx.profileContext.name) === 'desktop' ? 'desktop' : 'browser'
  }
  if (mode !== 'browser' && mode !== 'desktop') {
    throw new ProfileError('choose-mode', `Choose how to open "${entry.label}".`)
  }
  if (mode === 'browser') {
    if (currentName === name) await rememberDefaultHost(ctx, root)
    const result = await switchProfile(ctx, root, { name }, { allowCurrent: true })
    return { ...result, mode: 'browser' }
  }
  const desktopApp = resolveDesktopApp(config)
  if (!desktopApp.supported) throw new ProfileError('desktop-unsupported', 'Mac app instances are only available on macOS.')
  if (!desktopApp.available) {
    throw new ProfileError('app-unavailable', 'The installed DeepSeek Harness macOS app could not be found.')
  }
  if (runningApp) {
    try {
      focusDesktop({
        appPath: desktopApp.path || dirname(dirname(dirname(desktopApp.executable))),
        root,
        name,
        home,
      })
    } catch (error) {
      throw new ProfileError('spawn-failed', error instanceof Error ? error.message : String(error))
    }
    await updateDesktopState(root, (state) => { state.preferences.profiles[name] = 'desktop' })
    return { name, label: entry.label, mode: 'desktop', focused: true, pid: app.pid }
  }
  const result = await launchProfile(ctx, root, config, { name }, packageDir, bundleName)
  return { ...result, mode: 'desktop' }
}

/** @param {string} root @param {{name?: unknown, openWith?: unknown}} payload */
async function setOpenWith(root, payload) {
  const openWith = validateOpenWith(payload && payload.openWith)
  if (payload && (payload.name === undefined || payload.name === null)) {
    await updateDesktopState(root, (state) => { state.preferences.defaultOpenWith = openWith })
    return
  }
  const name = validateProfileName(payload.name)
  await withRootLock(root, () => {
    const registry = readRegistry(root)
    if (!registry.profiles[name]) throw new ProfileError('not-found', `Profile "${name}" does not exist.`)
  })
  await updateDesktopState(root, (state) => { state.preferences.profiles[name] = openWith })
}

/** @param {string} root @param {boolean} enabled */
async function changeModelSharing(root, enabled) {
  await setModelsShared(root, enabled)
  const registry = readRegistry(root)
  for (const profile of Object.values(registry.profiles)) {
    const home = profileHome(root, profile.name)
    try {
      if (!enabled) detachProfileHomePatch(home, sharedPatchPath(root))
    } catch (error) {
      console.warn(`[profile-switcher] could not detach shared models for ${profile.name}:`, error)
    }
  }
}

/**
 * Stop another managed profile's running host. The current host cannot be stopped from here.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {string} root
 * @param {{name?: unknown}} payload
 */
async function stopProfile(ctx, root, payload, config) {
  const name = validateProfileName(payload && payload.name)
  const registry = readRegistry(root)
  if (!registry.profiles[name]) throw new ProfileError('not-found', `Profile "${name}" does not exist.`)
  const currentName = detectCurrentName(root, registry, ctx.profileContext && ctx.profileContext.home)
  if (currentName === name) {
    throw new ProfileError('cannot-stop-current', 'You cannot stop the profile you are currently using.')
  }
  const state = readState(root)
  const app = readDesktopState(root).apps[name]
  if (isDesktopInstanceAlive(app) && app.home === profileHome(root, name)) {
    let result
    try {
      result = await stopDesktop(app)
    } catch (error) {
      throw new ProfileError('stop-failed', error instanceof Error ? error.message : String(error))
    }
    if (!result.stopped) {
      throw new ProfileError('stop-pending', 'The Mac app is still running. It may be waiting for its quit confirmation.')
    }
    if (isDesktopInstanceAlive(app)) {
      throw new ProfileError('stop-failed', `Could not stop the Mac app (${app.pid}).`)
    }
    await updateDesktopState(root, (latest) => {
      if (latest.apps[name] && latest.apps[name].pid === app.pid) delete latest.apps[name]
    })
  } else if (app) {
    await updateDesktopState(root, (latest) => {
      if (latest.apps[name] && latest.apps[name].pid === app.pid) delete latest.apps[name]
    })
  }
  const host = state.hosts[name]
  if (host) {
    if (isProcessAlive(host.pid)) {
      try {
        process.kill(host.pid, 'SIGTERM')
      } catch (error) {
        if (!error || error.code !== 'ESRCH') {
          throw new ProfileError('stop-failed', `Could not stop the host process (${host.pid}).`)
        }
      }
      const deadline = Date.now() + 4_000
      while (isProcessAlive(host.pid) && Date.now() < deadline) await delay(100)
      if (isProcessAlive(host.pid)) {
        try { process.kill(host.pid, 'SIGKILL') } catch {}
        await delay(100)
      }
    }
    await updateState(root, (latest) => {
      if (latest.hosts[name] && latest.hosts[name].pid === host.pid) delete latest.hosts[name]
    })
  }
  return await snapshot(ctx, root, config)
}

/**
 * Change one sharing policy and immediately reconcile this host's own profile.
 * @param {any} ctx
 * @param {string} root
 * @param {any} payload
 * @param {any} config
 */
async function changeSharing(ctx, root, payload, config) {
  const kind = payload && payload.kind
  if (kind !== 'models') {
    throw new ProfileError('invalid-sharing', 'Only model sharing can be configured.')
  }
  await changeModelSharing(root, payload.enabled === true)
  if (payload.enabled === true) {
    await ensureSharedModels(ctx, root)
    await applySharedToDefault(ctx, root)
  }
  return await snapshot(ctx, root, config)
}

/**
 * Register the owner-only RPC channel used by the settings page.
 * @param {import('@deepseek-ai/cordis').Context} ctx
 * @param {{registryRoot?: string} | undefined} config
 */
export function applyHost(ctx, config) {
  const root = resolveRegistryRoot(config && config.registryRoot)
  const packageDir = dirname(dirname(fileURLToPath(import.meta.url)))
  const bundleName = bundleNameOf(packageDir)
  ctx.connection.rpc.handle(CHANNEL, async (method, payload, _signal, peer) => {
    if (!peer || peer.principal.kind !== 'owner') {
      return fail('profile-switcher/forbidden', 'Only the host owner can manage profiles.')
    }
    try {
      switch (method) {
        case 'list':
          return ok(await snapshot(ctx, root, config))
        case 'create':
          return ok(await createProfile(ctx, root, payload || {}, packageDir, bundleName, config))
        case 'switch':
          return ok(await switchProfile(ctx, root, payload || {}))
        case 'switch-default':
          return ok(await switchDefault(ctx, root))
        case 'open':
          return ok(await openProfile(ctx, root, config, payload || {}, packageDir, bundleName))
        case 'launch':
          return ok(await launchProfile(ctx, root, config, payload || {}, packageDir, bundleName))
        case 'set-open-with':
          await setOpenWith(root, payload || {})
          return ok(await snapshot(ctx, root, config))
        case 'set-sharing':
          return ok(await changeSharing(ctx, root, payload || {}, config))
        case 'model-summary':
          return ok(modelSummary(ctx, root))
        case 'stop':
          return ok(await stopProfile(ctx, root, payload || {}, config))
        default:
          return fail('profile-switcher/unknown-method', `Unknown profile-switcher method: ${String(method)}`)
      }
    } catch (error) {
      if (error instanceof ProfileError) return fail(`profile-switcher/${error.code}`, error.message)
      console.warn('[profile-switcher] request failed:', error)
      return fail('profile-switcher/internal', error instanceof Error ? error.message : String(error))
    }
  })
  if (typeof ctx.inject === 'function') {
    ctx.inject(['settings', 'configEditor'], (scope) => {
      setupModelSharing(ctx, scope, root)
      setupSharingPolicyWatcher(scope, root, async () => {
        if (sharedModelsEnabled(root)) {
          await ensureSharedModels(ctx, root)
          await applySharedToDefault(ctx, root)
        }
      })
    })
  }
}
