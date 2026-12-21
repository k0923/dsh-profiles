/**
 * Shared model settings across managed DSH profiles.
 *
 * Model provider/default-model settings and the credential document are the
 * only state shared between profiles. Each managed profile's home patch
 * (`<profile home>/cordis.patch.yml`) is a symlink to one generated patch
 * file; DSH's config editor explicitly preserves such a symlink when saving
 * model settings. A JSON shadow records the current values so the default
 * (unmanaged) environment can exchange changes with its managed profiles
 * without parsing the patch YAML.
 */
import { lstatSync, mkdirSync, readFileSync, realpathSync, symlinkSync, unlinkSync, watch, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'
import {
  detectCurrentName,
  profileHome,
  readRegistry,
  withRootLock,
  writeJsonAtomic,
} from './store.js'
import { sharedModelsEnabled } from './sharing.js'

const MODEL_PACKAGES = new Set([
  '@deepseek-ai/dsh-llm-pi-ai',
  '@deepseek-ai/dsh-llm-pi-ai/provider',
  '@deepseek-ai/dsh-llm-deepseek-api-key',
  '@deepseek-ai/dsh-llm-deepseek-account',
  '@deepseek-ai/dsh-llm-deepseek',
  '@deepseek-ai/dsh-agent-default-model',
])
const BASE_MODEL_IDS = new Set([
  'llm-pi-ai',
  'llm-deepseek',
  'llm-deepseek-account',
  'agent-default-model',
])
const FALLBACK_MODEL_IDS = new Set([...BASE_MODEL_IDS])
const CREDENTIALS_ID = 'credentials'
const CREDENTIALS_FALLBACK_NAME = '@deepseek-ai/dsh-credentials-local'
const SYNC_DEBOUNCE_MS = 150

/** @param {string} name */
export function isModelPackage(name) {
  return MODEL_PACKAGES.has(name)
}

/** @param {string} root */
export function sharedDir(root) {
  return join(root, 'shared')
}

/** @param {string} root */
export function sharedModelsPath(root) {
  return join(sharedDir(root), 'models.json')
}

/** @param {string} root */
export function sharedPatchPath(root) {
  return join(sharedDir(root), 'models.patch.yml')
}

/** @param {unknown} value */
function cloneValue(value) {
  try {
    return JSON.parse(JSON.stringify(value))
  } catch {
    return undefined
  }
}

/** @param {any} raw */
function normaliseShared(raw) {
  if (typeof raw !== 'object' || raw === null || raw.version !== 1 || !Array.isArray(raw.rows)) return null
  const rows = []
  for (const row of raw.rows) {
    if (typeof row !== 'object' || row === null) continue
    if (typeof row.id !== 'string' || typeof row.name !== 'string' || row.value === undefined) continue
    rows.push({ id: row.id, name: row.name, insert: row.insert === true, value: row.value })
  }
  return {
    version: 1,
    defaultHome: typeof raw.defaultHome === 'string' ? raw.defaultHome : '',
    credentialsPath: typeof raw.credentialsPath === 'string' ? raw.credentialsPath : '',
    credentialsRowName: typeof raw.credentialsRowName === 'string' && raw.credentialsRowName !== ''
      ? raw.credentialsRowName
      : CREDENTIALS_FALLBACK_NAME,
    rows,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
  }
}

/** @param {string} root */
export function readSharedModels(root) {
  try {
    return normaliseShared(JSON.parse(readFileSync(sharedModelsPath(root), 'utf8')))
  } catch (error) {
    if (error && error.code === 'ENOENT') return null
    return null
  }
}

/** @param {string} root @param {any} data */
export function writeSharedModels(root, data) {
  mkdirSync(sharedDir(root), { recursive: true, mode: 0o700 })
  writeJsonAtomic(sharedModelsPath(root), {
    version: 1,
    defaultHome: data.defaultHome,
    credentialsPath: data.credentialsPath,
    credentialsRowName: data.credentialsRowName,
    rows: data.rows,
    updatedAt: data.updatedAt,
  })
}

/**
 * Build the home-level patch document for managed profiles. JSON is valid
 * YAML; DSH parses this file as its normal patch document.
 * @param {any} data
 */
export function renderSharedPatch(data) {
  const patch = []
  if (data.credentialsPath) {
    patch.push({
      id: CREDENTIALS_ID,
      name: data.credentialsRowName || CREDENTIALS_FALLBACK_NAME,
      config: { path: data.credentialsPath },
    })
  }
  for (const row of data.rows) {
    const entry = { id: row.id, name: row.name, config: row.value }
    if (row.insert) patch.push({ insert: [entry] })
    else patch.push(entry)
  }
  return patch
}

/** @param {string} root @param {any} data */
export function writeSharedPatch(root, data) {
  mkdirSync(sharedDir(root), { recursive: true, mode: 0o700 })
  writeJsonAtomic(sharedPatchPath(root), renderSharedPatch(data))
}

/**
 * Point a managed profile's home patch at the shared model patch. Never
 * replaces a regular user-authored home patch.
 * @param {string} home
 * @param {string} patchFile
 * @returns {boolean} whether the symlink is in place afterwards.
 */
export function linkProfileHomePatch(home, patchFile) {
  const link = join(home, 'cordis.patch.yml')
  try {
    const stat = lstatSync(link)
    if (!stat.isSymbolicLink()) return false
    try {
      return realpathSync(link) === realpathSync(patchFile)
    } catch {
      return false
    }
  } catch (error) {
    if (!error || error.code !== 'ENOENT') throw error
  }
  mkdirSync(home, { recursive: true, mode: 0o700 })
  try {
    symlinkSync(patchFile, link, 'file')
    return true
  } catch (error) {
    if (error && error.code === 'EEXIST') return false
    throw error
  }
}

/**
 * Replace this plugin's symlink with a regular copy of its current rows.
 * This keeps the effective model values when sharing is turned off without
 * touching a home patch the user authored themselves.
 * @param {string} home
 * @param {string} patchFile
 */
export function detachProfileHomePatch(home, patchFile) {
  const link = join(home, 'cordis.patch.yml')
  try {
    const stat = lstatSync(link)
    if (!stat.isSymbolicLink()) return false
    let target
    try { target = realpathSync(link) } catch { return false }
    if (target !== realpathSync(patchFile)) return false
    const contents = readFileSync(link, 'utf8')
    unlinkSync(link)
    writeFileSync(link, contents, { mode: 0o600 })
    return true
  } catch (error) {
    if (error && error.code === 'ENOENT') return false
    throw error
  }
}

/** @param {string} home */
function isLinkedHomePatch(home, root) {
  try {
    return realpathSync(join(home, 'cordis.patch.yml')) === realpathSync(sharedPatchPath(root))
  } catch {
    return false
  }
}

/** @param {any} ctx */
function service(ctx, name) {
  return typeof ctx.get === 'function' ? ctx.get(name) : ctx[name]
}

/**
 * Read the current effective model-related settings from this host.
 * @param {any} ctx
 * @returns {Array<{id: string, name: string, insert: boolean, value: any}>}
 */
export function captureModelRows(ctx) {
  const editor = service(ctx, 'configEditor')
  const settings = service(ctx, 'settings')
  if (!editor || !settings || typeof editor.entries !== 'function' || typeof settings.describe !== 'function') return []
  const names = new Map()
  for (const entry of editor.entries()) {
    const id = entry && entry.options && entry.options.id
    const name = entry && entry.options && entry.options.name
    if (typeof id === 'string' && typeof name === 'string' && isModelPackage(name)) names.set(id, name)
  }
  if (names.size === 0) return []
  const rows = []
  for (const descriptor of settings.describe()) {
    if (!descriptor || !names.has(descriptor.ns) || descriptor.value === undefined) continue
    const value = cloneValue(descriptor.value)
    if (value === undefined) continue
    rows.push({
      id: descriptor.ns,
      name: names.get(descriptor.ns),
      insert: !BASE_MODEL_IDS.has(descriptor.ns),
      value,
    })
  }
  rows.sort((left, right) => left.id.localeCompare(right.id))
  return rows
}

/**
 * Small owner-only summary used by the settings page and diagnostics.
 * @param {any} ctx
 * @param {string} root
 */
export function modelSummary(ctx, root) {
  const rows = captureModelRows(ctx)
  const byId = new Map(rows.map(row => [row.id, row.value]))
  const selection = byId.get('agent-default-model')
  const pi = byId.get('llm-pi-ai')
  const providers = pi && pi.providers && typeof pi.providers === 'object' ? Object.keys(pi.providers) : []
  return {
    shared: readSharedModels(root) !== null,
    rows: rows.map(row => row.id),
    providers,
    defaultModel: selection && typeof selection === 'object' ? selection : null,
  }
}

/** @param {any} ctx */
function credentialsRowName(ctx) {
  const editor = service(ctx, 'configEditor')
  if (editor && typeof editor.entries === 'function') {
    for (const entry of editor.entries()) {
      if (entry && entry.options && entry.options.id === CREDENTIALS_ID && typeof entry.options.name === 'string') {
        return entry.options.name
      }
    }
  }
  return CREDENTIALS_FALLBACK_NAME
}

/** @param {any} ctx @returns {string | null} */
function currentProfileName(ctx, root) {
  const profileContext = ctx.profileContext
  return detectCurrentName(root, readRegistry(root), profileContext && profileContext.home)
}

/**
 * Create or reuse the shared model state and point every managed profile's
 * home patch at it. Only the default (unmanaged) host seeds initial values.
 * @param {any} ctx
 * @param {string} root
 */
export async function ensureSharedModels(ctx, root) {
  return await withRootLock(root, () => {
    if (!sharedModelsEnabled(root)) return null
    let shared = readSharedModels(root)
    const profileContext = ctx.profileContext
    const isDefault = currentProfileName(ctx, root) === null
    if (shared === null && isDefault && profileContext) {
      const rows = captureModelRows(ctx)
      if (rows.length > 0) {
        shared = {
          version: 1,
          defaultHome: profileContext.home,
          credentialsPath: join(profileContext.home, '.credentials.yaml'),
          credentialsRowName: credentialsRowName(ctx),
          rows,
          updatedAt: new Date().toISOString(),
        }
        writeSharedModels(root, shared)
        writeSharedPatch(root, shared)
      }
    }
    if (shared !== null) {
      for (const profile of Object.values(readRegistry(root).profiles)) {
        try {
          linkProfileHomePatch(profileHome(root, profile.name), sharedPatchPath(root))
        } catch (error) {
          console.warn(`[profile-switcher] could not link model settings for ${profile.name}:`, error)
        }
      }
    }
    return shared
  })
}

/** @param {any} ctx @param {string} ns */
function isModelNamespace(ctx, ns) {
  const editor = service(ctx, 'configEditor')
  if (editor && typeof editor.entries === 'function') {
    const entry = editor.entries().find(candidate => candidate && candidate.options && candidate.options.id === ns)
    if (entry) return isModelPackage(entry.options.name)
  }
  return FALLBACK_MODEL_IDS.has(ns) || ns.startsWith('llm-pi-ai-')
}

/**
 * Publish this host's current model values to the shared JSON shadow. The
 * default host also regenerates the shared YAML patch for managed profiles.
 * @param {any} ctx
 * @param {string} root
 */
export async function pushLocalModels(ctx, root) {
  if (!sharedModelsEnabled(root)) return
  const rows = captureModelRows(ctx)
  if (rows.length === 0) return
  const isDefault = currentProfileName(ctx, root) === null
  await withRootLock(root, () => {
    let shared = readSharedModels(root)
    if (shared === null) {
      if (!isDefault) return
      const profileContext = ctx.profileContext
      shared = {
        version: 1,
        defaultHome: profileContext.home,
        credentialsPath: join(profileContext.home, '.credentials.yaml'),
        credentialsRowName: credentialsRowName(ctx),
        rows,
        updatedAt: new Date().toISOString(),
      }
    } else if (isDeepStrictEqual(shared.rows, rows)) {
      return
    } else {
      shared.rows = rows
      shared.updatedAt = new Date().toISOString()
    }
    writeSharedModels(root, shared)
    if (isDefault) writeSharedPatch(root, shared)
  })
}

/**
 * Make the default environment's effective model settings match the shared
 * shadow. Managed profiles read the shared home patch directly.
 * @param {any} ctx
 * @param {string} root
 */
export async function applySharedToDefault(ctx, root) {
  if (!sharedModelsEnabled(root)) return
  const profileContext = ctx.profileContext
  const home = profileContext && typeof profileContext.home === 'string' ? profileContext.home : null
  if (home && isLinkedHomePatch(home, root)) return
  const shared = readSharedModels(root)
  if (shared === null) return
  const settings = service(ctx, 'settings')
  if (!settings || typeof settings.describe !== 'function' || typeof settings.replace !== 'function') return
  for (const row of shared.rows) {
    const descriptor = settings.describe().find(candidate => candidate.ns === row.id)
    if (!descriptor) continue
    if (isDeepStrictEqual(descriptor.value, row.value)) continue
    try {
      await settings.replace(row.id, row.value, descriptor.revision)
    } catch (error) {
      console.warn(`[profile-switcher] could not apply shared model setting ${row.id}:`, error instanceof Error ? error.message : String(error))
    }
  }
}

/**
 * Wire model-setting propagation for this host after Settings/ConfigEditor
 * become available. Both host kinds publish local model edits; only the
 * default host watches the shared shadow and applies it to its own settings.
 * @param {any} ctx
 * @param {any} scope
 * @param {string} root
 */
export function setupModelSharing(ctx, scope, root) {
  let disposed = false
  let pushTimer
  let watchTimer
  let applying = false
  const warn = (error) => console.warn('[profile-switcher] model sync failed:', error instanceof Error ? error.message : String(error))

  const canApply = () => {
    if (!sharedModelsEnabled(root)) return false
    const profileContext = ctx.profileContext
    return Boolean(profileContext && typeof profileContext.home === 'string' && !isLinkedHomePatch(profileContext.home, root))
  }

  const schedulePush = () => {
    if (disposed || applying || !sharedModelsEnabled(root)) return
    if (pushTimer !== undefined) clearTimeout(pushTimer)
    pushTimer = setTimeout(() => {
      pushTimer = undefined
      if (disposed || applying || !sharedModelsEnabled(root)) return
      void pushLocalModels(ctx, root).catch(warn)
    }, SYNC_DEBOUNCE_MS)
    pushTimer.unref?.()
  }

  const scheduleApply = () => {
    if (disposed) return
    if (watchTimer !== undefined) clearTimeout(watchTimer)
    watchTimer = setTimeout(() => {
      watchTimer = undefined
      if (disposed || !canApply()) return
      applying = true
      void applySharedToDefault(ctx, root).catch(warn).finally(() => { applying = false })
    }, SYNC_DEBOUNCE_MS)
    watchTimer.unref?.()
  }

  scope.on('settings/document-updated', (ns) => {
    try {
      if (sharedModelsEnabled(root) && isModelNamespace(ctx, ns)) schedulePush()
    } catch (error) {
      warn(error)
    }
  })

  scope.effect(() => () => {
    disposed = true
    if (pushTimer !== undefined) clearTimeout(pushTimer)
    if (watchTimer !== undefined) clearTimeout(watchTimer)
  }, 'profile-switcher: shared model timers')

  void (async () => {
    try {
      const shared = await ensureSharedModels(ctx, root)
      if (disposed) return
      if (shared !== null && canApply()) {
        applying = true
        try {
          await applySharedToDefault(ctx, root)
        } finally {
          applying = false
        }
      }
      if (disposed) return
      const directory = sharedDir(root)
      mkdirSync(directory, { recursive: true, mode: 0o700 })
      const watcher = watch(directory, (_eventType, filename) => {
        if (filename !== undefined && filename !== null && String(filename) !== 'models.json') return
        if (!canApply()) return
        scheduleApply()
      })
      watcher.on('error', warn)
      scope.effect(() => () => { watcher.close() }, 'profile-switcher: shared model watcher')
    } catch (error) {
      warn(error)
    }
  })()
}
