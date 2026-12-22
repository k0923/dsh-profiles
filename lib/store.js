/**
 * Filesystem-backed registry and scaffolding for isolated DSH profiles.
 *
 * A profile managed here is a complete DSH_HOME (`<root>/profiles/<name>`)
 * with its own standard `web` DSH profile. Nothing in this module touches the
 * default DSH_HOME unless a caller explicitly points it there.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, relative, resolve, sep } from 'node:path'

export const PROFILE_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/
export const LABEL_MAX = 60
export const DEFAULT_WEB_BUNDLES = ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app']
export const DEFAULT_DESKTOP_BUNDLES = [
  '@deepseek-ai/dsh-base',
  '@deepseek-ai/dsh-web-app',
  '@deepseek-ai/dsh-desktop-host',
]
export const OPEN_WITH_VALUES = ['ask', 'browser', 'desktop']
const LOCK_STALE_MS = 30_000
const LOCK_TIMEOUT_MS = 5_000

/** Error carrying a stable code that the Host can return to the Client. */
export class ProfileError extends Error {
  /**
   * @param {string} code - machine-readable reason, without the plugin prefix.
   * @param {string} message - owner-facing explanation.
   */
  constructor(code, message) {
    super(message)
    this.name = 'ProfileError'
    this.code = code
  }
}

/** @param {number} ms */
export function delay(ms) {
  return new Promise(resolvePromise => setTimeout(resolvePromise, ms))
}

/** Expand only the current user's bare tilde forms. @param {string} value */
export function expandHome(value) {
  if (value === '~') return homedir()
  if (value.startsWith('~/') || value.startsWith('~\\')) return join(homedir(), value.slice(2))
  return value
}

/**
 * Resolve the shared registry root. Explicit plugin config wins, then the
 * launch environment, then `~/.dsh-profiles`.
 * @param {unknown} configured - the plugin's `registryRoot` config value.
 * @param {Record<string, string | undefined>} [env] - environment to read.
 */
export function resolveRegistryRoot(configured, env = process.env) {
  const pick = (value) => {
    if (typeof value !== 'string') return undefined
    const trimmed = value.trim()
    return trimmed === '' ? undefined : resolve(expandHome(trimmed))
  }
  return pick(configured) ?? pick(env.DSH_PROFILE_SWITCHER_ROOT) ?? join(homedir(), '.dsh-profiles')
}

/** @param {string} root @param {string} name */
export function profileHome(root, name) {
  return join(root, 'profiles', name)
}

/** @param {string} root */
export function registryPath(root) {
  return join(root, 'registry.json')
}

/** @param {string} root */
export function statePath(root) {
  return join(root, 'state.json')
}

/** @param {string} root */
export function ensureRoot(root) {
  mkdirSync(root, { recursive: true, mode: 0o700 })
}

/**
 * Read and parse JSON, treating only a missing file as the fallback.
 * @template T
 * @param {string} file
 * @param {T} fallback
 * @returns {T}
 */
export function readJson(file, fallback) {
  let text
  try {
    text = readFileSync(file, 'utf8')
  } catch (error) {
    if (error && error.code === 'ENOENT') return fallback
    throw error
  }
  try {
    return JSON.parse(text)
  } catch (error) {
    throw new ProfileError('store-corrupt', `Cannot read ${file}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

/**
 * Replace a JSON file atomically with owner-only permissions.
 * @param {string} file
 * @param {unknown} value
 * @param {number} [mode]
 */
export function writeJsonAtomic(file, value, mode = 0o600) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 })
  const temporary = `${file}.${process.pid}.${Math.random().toString(36).slice(2)}.tmp`
  try {
    writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, { mode })
    renameSync(temporary, file)
  } catch (error) {
    try { rmSync(temporary, { force: true }) } catch {}
    throw error
  }
}

/**
 * Run a read-modify-write against the shared root under a small directory lock.
 * @template T
 * @param {string} root
 * @param {() => T | Promise<T>} operation
 * @returns {Promise<T>}
 */
export async function withRootLock(root, operation) {
  ensureRoot(root)
  const lock = join(root, '.lock')
  const deadline = Date.now() + LOCK_TIMEOUT_MS
  for (;;) {
    try {
      mkdirSync(lock)
      break
    } catch (error) {
      if (!error || error.code !== 'EEXIST') throw error
      try {
        const stat = statSync(lock)
        if (Date.now() - stat.mtimeMs > LOCK_STALE_MS) rmSync(lock, { recursive: true, force: true })
      } catch {}
      if (Date.now() > deadline) throw new ProfileError('busy', 'The profile store is busy. Try again.')
      await delay(40)
    }
  }
  try {
    return await operation()
  } finally {
    try { rmSync(lock, { recursive: true, force: true }) } catch {}
  }
}

/** @param {string} root */
export function readRegistry(root) {
  const raw = readJson(registryPath(root), null)
  if (raw === null) return { version: 1, profiles: {} }
  if (typeof raw !== 'object' || raw === null || typeof raw.profiles !== 'object' || raw.profiles === null) {
    throw new ProfileError('store-corrupt', `The profile registry at ${registryPath(root)} is malformed.`)
  }
  const profiles = {}
  for (const [name, value] of Object.entries(raw.profiles)) {
    if (!PROFILE_NAME_RE.test(name) || typeof value !== 'object' || value === null) continue
    const label = typeof value.label === 'string' && value.label.trim() !== '' ? value.label : name
    profiles[name] = {
      name,
      label,
      createdAt: typeof value.createdAt === 'string' ? value.createdAt : new Date(0).toISOString(),
      lastUsedAt: typeof value.lastUsedAt === 'string' ? value.lastUsedAt : null,
    }
  }
  return { version: 1, profiles }
}

/** @param {unknown} value */
export function validateOpenWith(value, fallback = 'ask') {
  if (value === undefined || value === null || value === '') return fallback
  if (typeof value !== 'string' || !OPEN_WITH_VALUES.includes(value)) {
    throw new ProfileError('invalid-open-with', 'Open with must be "ask", "browser", or "desktop".')
  }
  return value
}

/** @param {string} root */
export function readState(root) {
  const raw = readJson(statePath(root), null)
  if (raw === null) return { version: 1, hosts: {}, defaultHost: null }
  if (typeof raw !== 'object' || raw === null || typeof raw.hosts !== 'object' || raw.hosts === null) {
    return { version: 1, hosts: {}, defaultHost: null }
  }
  const hosts = {}
  for (const [name, value] of Object.entries(raw.hosts)) {
    if (!PROFILE_NAME_RE.test(name) || typeof value !== 'object' || value === null) continue
    if (!Number.isInteger(value.pid) || value.pid <= 0) continue
    if (typeof value.url !== 'string' || typeof value.home !== 'string') continue
    hosts[name] = {
      pid: value.pid,
      port: Number.isInteger(value.port) ? value.port : Number(new URL(value.url).port),
      url: value.url,
      startedAt: typeof value.startedAt === 'string' ? value.startedAt : new Date(0).toISOString(),
      home: value.home,
    }
  }
  let defaultHost = null
  const candidate = raw.defaultHost
  if (typeof candidate === 'object' && candidate !== null
    && Number.isInteger(candidate.pid) && candidate.pid > 0
    && typeof candidate.home === 'string' && typeof candidate.url === 'string'
    && typeof candidate.dshProfile === 'string') {
    defaultHost = {
      pid: candidate.pid,
      home: candidate.home,
      dshProfile: candidate.dshProfile,
      url: candidate.url,
      updatedAt: typeof candidate.updatedAt === 'string' ? candidate.updatedAt : new Date(0).toISOString(),
    }
  }
  return { version: 1, hosts, defaultHost }
}

/** @param {string} root @param {(state: {version: number, hosts: Record<string, any>, defaultHost: any}) => void | Promise<void>} mutate */
export async function updateState(root, mutate) {
  return withRootLock(root, async () => {
    const state = readState(root)
    await mutate(state)
    writeJsonAtomic(statePath(root), state)
    return state
  })
}

/** @param {string} root */
export function desktopStatePath(root) {
  return join(root, 'desktop.json')
}

/**
 * Desktop instances and opening preferences live beside, not inside, the
 * legacy running-host state. Older running switchers can keep rewriting
 * state.json without dropping these fields.
 * @param {string} root
 */
export function readDesktopState(root) {
  const blank = { version: 1, apps: {}, starting: {}, defaultApp: null, preferences: { defaultOpenWith: 'ask', profiles: {} }, sharingStatus: {} }
  let raw
  try {
    raw = JSON.parse(readFileSync(desktopStatePath(root), 'utf8'))
  } catch (error) {
    if (error && error.code === 'ENOENT') return blank
    if (error instanceof SyntaxError) throw new ProfileError('store-corrupt', `The desktop state at ${desktopStatePath(root)} is malformed.`)
    return blank
  }
  if (typeof raw !== 'object' || raw === null) return blank
  const apps = {}
  for (const [name, value] of Object.entries(typeof raw.apps === 'object' && raw.apps !== null ? raw.apps : {})) {
    if (!PROFILE_NAME_RE.test(name) || typeof value !== 'object' || value === null) continue
    if (!Number.isInteger(value.pid) || value.pid <= 0) continue
    if (typeof value.home !== 'string' || typeof value.userData !== 'string') continue
    apps[name] = {
      pid: value.pid,
      processGroup: Number.isInteger(value.processGroup) && value.processGroup > 0 ? value.processGroup : value.pid,
      home: value.home,
      userData: value.userData,
      startedAt: typeof value.startedAt === 'string' ? value.startedAt : new Date(0).toISOString(),
      logPath: typeof value.logPath === 'string' ? value.logPath : '',
    }
  }
  const starting = {}
  for (const [name, value] of Object.entries(typeof raw.starting === 'object' && raw.starting !== null ? raw.starting : {})) {
    if (!PROFILE_NAME_RE.test(name) || typeof value !== 'object' || value === null) continue
    starting[name] = {
      home: typeof value.home === 'string' ? value.home : '',
      userData: typeof value.userData === 'string' ? value.userData : '',
      startedAt: typeof value.startedAt === 'string' ? value.startedAt : new Date(0).toISOString(),
    }
  }
  let defaultApp = null
  const rawDefaultApp = raw.defaultApp
  if (typeof rawDefaultApp === 'object' && rawDefaultApp !== null
    && Number.isInteger(rawDefaultApp.pid) && rawDefaultApp.pid > 0
    && typeof rawDefaultApp.home === 'string' && rawDefaultApp.home !== '') {
    defaultApp = {
      pid: rawDefaultApp.pid,
      home: rawDefaultApp.home,
      startedAt: typeof rawDefaultApp.startedAt === 'string' ? rawDefaultApp.startedAt : new Date(0).toISOString(),
      logPath: typeof rawDefaultApp.logPath === 'string' ? rawDefaultApp.logPath : '',
    }
  }
  const profiles = {}
  const rawPreferences = raw.preferences && typeof raw.preferences === 'object' ? raw.preferences : {}
  for (const [name, value] of Object.entries(rawPreferences.profiles && typeof rawPreferences.profiles === 'object' ? rawPreferences.profiles : {})) {
    if (PROFILE_NAME_RE.test(name) && OPEN_WITH_VALUES.includes(value)) profiles[name] = value
  }
  return {
    version: 1,
    apps,
    starting,
    defaultApp,
    preferences: {
      defaultOpenWith: OPEN_WITH_VALUES.includes(rawPreferences.defaultOpenWith) ? rawPreferences.defaultOpenWith : 'ask',
      profiles,
    },
    sharingStatus: raw.sharingStatus && typeof raw.sharingStatus === 'object' ? raw.sharingStatus : {},
  }
}

/** @param {string} root @param {(state: any) => void | Promise<void>} mutate */
export async function updateDesktopState(root, mutate) {
  return withRootLock(root, async () => {
    const state = readDesktopState(root)
    await mutate(state)
    writeJsonAtomic(desktopStatePath(root), state)
    return state
  })
}

/** @param {unknown} raw */
export function validateProfileName(raw) {
  if (typeof raw !== 'string') throw new ProfileError('invalid-name', 'Profile name is required.')
  const name = raw.trim()
  if (!PROFILE_NAME_RE.test(name)) {
    throw new ProfileError('invalid-name', 'Use 1–32 lowercase letters, digits, "-" or "_", starting with a letter or digit.')
  }
  return name
}

/** @param {unknown} raw @param {string} fallback */
export function validateLabel(raw, fallback) {
  if (raw === undefined || raw === null) return fallback
  if (typeof raw !== 'string') throw new ProfileError('invalid-label', 'Display name must be text.')
  const cleaned = raw.replace(/[\u0000-\u001f\u007f]/gu, ' ').trim().slice(0, LABEL_MAX)
  return cleaned === '' ? fallback : cleaned
}

/**
 * Create the files of a fresh managed profile.
 *
 * @param {object} input
 * @param {string} input.root - shared registry root.
 * @param {string} input.name - validated profile name.
 * @param {string} input.label - display name (not written; registry owns it).
 * @param {string} input.bundleDir - absolute directory of this bundle.
 * @param {string} input.bundleName - package name of this bundle.
 * @returns {string} the new profile's DSH_HOME.
 */
export function scaffoldProfile({ root, name, bundleDir, bundleName }) {
  const home = profileHome(root, name)
  const profileDir = join(home, 'profiles', 'web')
  const manifestPath = join(profileDir, 'package.json')
  if (existsSync(manifestPath)) {
    throw new ProfileError('already-exists', `A profile directory already exists at ${home}.`)
  }
  mkdirSync(profileDir, { recursive: true, mode: 0o700 })

  const manifest = {
    name: 'dsh-profile-web',
    private: true,
    dependencies: {
      [bundleName]: `link:${bundleDir}`,
    },
    dsh: {
      profile: {
        bundles: [...DEFAULT_WEB_BUNDLES, bundleName],
      },
    },
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 })

  const patch = [
    '# Managed by Profile switcher. This profile owns a separate DSH_HOME, so its',
    '# workspace registry, sessions and installed plugins stay independent.',
    '- id: profile-switcher',
    '  config:',
    `    registryRoot: ${JSON.stringify(root)}`,
    '',
  ].join('\n')
  writeFileSync(join(profileDir, 'cordis.patch.yml'), patch, { mode: 0o600 })
  writeFileSync(
    join(profileDir, 'pnpm-workspace.yaml'),
    'packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n',
    { mode: 0o600 },
  )

  const relativeLink = relative(profileDir, bundleDir).split(sep).join('/')
  const lockfile = [
    "lockfileVersion: '9.0'",
    '',
    'settings:',
    '  autoInstallPeers: false',
    '  excludeLinksFromLockfile: false',
    '',
    'importers:',
    '',
    '  .:',
    '    dependencies:',
    `      ${JSON.stringify(bundleName)}:`,
    `        specifier: ${JSON.stringify(`link:${bundleDir}`)}`,
    `        version: ${JSON.stringify(`link:${relativeLink}`)}`,
    '',
  ].join('\n')
  writeFileSync(join(profileDir, 'pnpm-lock.yaml'), lockfile, { mode: 0o600 })

  const linkPath = join(home, 'node_modules', ...bundleName.split('/'))
  mkdirSync(dirname(linkPath), { recursive: true, mode: 0o700 })
  try {
    symlinkSync(bundleDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error
  }
  return home
}

/**
 * Prepare the Desktop profile for a managed DSH home. Existing compositions
 * are left alone: a user who customised the Desktop profile keeps that choice.
 * @param {object} input
 * @param {string} input.root
 * @param {string} input.name
 * @param {string} input.bundleDir
 * @param {string} input.bundleName
 * @returns {boolean} whether a new Desktop profile was written.
 */
export function scaffoldDesktopProfile({ root, name, bundleDir, bundleName }) {
  const home = profileHome(root, name)
  const profileDir = join(home, 'profiles', 'desktop')
  const manifestPath = join(profileDir, 'package.json')
  if (existsSync(manifestPath)) return false
  mkdirSync(profileDir, { recursive: true, mode: 0o700 })
  const bundles = [...DEFAULT_DESKTOP_BUNDLES, bundleName]
  const manifest = {
    name: 'dsh-profile-desktop',
    private: true,
    dependencies: {
      [bundleName]: `link:${bundleDir}`,
    },
    dsh: { profile: { bundles } },
  }
  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 })
  const patch = [
    '# Managed by Profile switcher. This Desktop profile belongs to a separate DSH_HOME.',
    '- id: profile-switcher',
    '  config:',
    `    registryRoot: ${JSON.stringify(root)}`,
    '',
  ].join('\n')
  writeFileSync(join(profileDir, 'cordis.patch.yml'), patch, { mode: 0o600 })
  writeFileSync(
    join(profileDir, 'pnpm-workspace.yaml'),
    'packages:\n  - .\n\nnodeLinker: hoisted\nautoInstallPeers: false\n',
    { mode: 0o600 },
  )
  const relativeLink = relative(profileDir, bundleDir).split(sep).join('/')
  const lockfile = [
    "lockfileVersion: '9.0'",
    '',
    'settings:',
    '  autoInstallPeers: false',
    '  excludeLinksFromLockfile: false',
    '',
    'importers:',
    '',
    '  .:',
    '    dependencies:',
    `      ${JSON.stringify(bundleName)}:`,
    `        specifier: ${JSON.stringify(`link:${bundleDir}`)}`,
    `        version: ${JSON.stringify(`link:${relativeLink}`)}`,
    '',
  ].join('\n')
  writeFileSync(join(profileDir, 'pnpm-lock.yaml'), lockfile, { mode: 0o600 })
  const linkPath = join(home, 'node_modules', ...bundleName.split('/'))
  mkdirSync(dirname(linkPath), { recursive: true, mode: 0o700 })
  try {
    symlinkSync(bundleDir, linkPath, process.platform === 'win32' ? 'junction' : 'dir')
  } catch (error) {
    if (!error || error.code !== 'EEXIST') throw error
  }
  return true
}

/** @param {string} file */
function countJsonFilesInDirectory(file) {
  try {
    return readdirSync(file).filter(name => name.endsWith('.json')).length
  } catch {
    return 0
  }
}

/** Count the workspace records a profile currently has. @param {string} home */
export function countWorkspaces(home) {
  try {
    const raw = JSON.parse(readFileSync(join(home, 'storages', 'workspace.json'), 'utf8'))
    const table = raw && raw.tables && raw.tables.workspaces
    if (table && typeof table === 'object') return Object.keys(table).length
  } catch {}
  return countJsonFilesInDirectory(join(home, 'storages', 'workspace', 'workspaces'))
}

/** Count the bundle layers the managed web profile starts with. @param {string} home */
export function countBundles(home) {
  try {
    const manifest = JSON.parse(readFileSync(join(home, 'profiles', 'web', 'package.json'), 'utf8'))
    const bundles = manifest && manifest.dsh && manifest.dsh.profile && manifest.dsh.profile.bundles
    return Array.isArray(bundles) ? bundles.length : 0
  } catch {
    return 0
  }
}

/** @param {number} pid */
export function isProcessAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    return Boolean(error && error.code === 'EPERM')
  }
}

/** @param {any} host */
export function isHostAlive(host) {
  return Boolean(host && isProcessAlive(host.pid))
}

/** @param {string} file */
export function canonicalPath(file) {
  try {
    return realpathSync(file)
  } catch {
    return resolve(file)
  }
}

/**
 * Find the managed profile represented by this host, if any.
 * @param {string} root
 * @param {{profiles: Record<string, any>}} registry
 * @param {string | undefined} home
 * @returns {string | null}
 */
export function detectCurrentName(root, registry, home) {
  const fromEnv = process.env.DSH_PROFILE_SWITCHER_PROFILE
  if (typeof fromEnv === 'string' && fromEnv.trim() !== '' && registry.profiles[fromEnv] !== undefined) {
    return fromEnv
  }
  if (typeof home !== 'string' || home === '') return null
  const canonicalHome = canonicalPath(home)
  for (const name of Object.keys(registry.profiles)) {
    if (canonicalPath(profileHome(root, name)) === canonicalHome) return name
  }
  return null
}

/**
 * Read the text appended to a log after a known byte offset.
 * @param {string} file
 * @param {number} offset
 * @param {number} [limit]
 */
export function readLogSince(file, offset, limit = 65_536) {
  try {
    const buffer = readFileSync(file)
    const start = Math.max(0, Math.min(offset, buffer.length))
    const slice = buffer.length - start > limit ? buffer.subarray(buffer.length - limit) : buffer.subarray(start)
    return slice.toString('utf8')
  } catch {
    return ''
  }
}

/**
 * Remove token credentials from a diagnostic string.
 * @param {string} text
 */
export function redactToken(text) {
  return text.replace(/([?&]token=)[^\s"'<>]+/gu, '$1[redacted]')
}
