/**
 * Opt-in sharing of model settings across managed DSH homes.
 *
 * Plugin installation and plugin configuration are intentionally local to each
 * profile. Earlier policy files may still contain `bundles` and `configs`;
 * those fields are ignored and dropped the next time the model policy is saved.
 */
import { readFileSync, watch } from 'node:fs'
import { join } from 'node:path'
import { withRootLock, writeJsonAtomic } from './store.js'

const DEBOUNCE_MS = 180

export function sharingPath(root) {
  return join(root, 'sharing.json')
}

function blankSharing() {
  return { version: 1, models: true, updatedAt: new Date(0).toISOString() }
}

function normalise(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== 1) return blankSharing()
  return {
    version: 1,
    models: raw.models !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date(0).toISOString(),
  }
}

export function readSharing(root) {
  try {
    return normalise(JSON.parse(readFileSync(sharingPath(root), 'utf8')))
  } catch {
    return blankSharing()
  }
}

export async function updateSharing(root, mutate) {
  return await withRootLock(root, () => {
    const policy = readSharing(root)
    const result = mutate(policy)
    policy.updatedAt = new Date().toISOString()
    writeJsonAtomic(sharingPath(root), policy)
    return result === undefined ? policy : result
  })
}

export function sharedModelsEnabled(root) {
  return readSharing(root).models !== false
}

export async function setModelsShared(root, enabled) {
  await updateSharing(root, (policy) => { policy.models = enabled === true })
  return readSharing(root)
}

/**
 * React when another running profile toggles model sharing. Only model policy
 * is supported here; the host performs its own reconciliation through DSH's
 * settings service.
 * @param {any} scope
 * @param {string} root
 * @param {() => void | Promise<void>} onChange
 */
export function setupSharingPolicyWatcher(scope, root, onChange) {
  let timer
  let disposed = false
  let watcher
  try {
    watcher = watch(root, (_event, filename) => {
      if (filename !== undefined && filename !== null && String(filename) !== 'sharing.json') return
      if (disposed) return
      if (timer !== undefined) clearTimeout(timer)
      timer = setTimeout(() => {
        timer = undefined
        if (!disposed) void Promise.resolve(onChange()).catch(() => {})
      }, DEBOUNCE_MS)
      timer.unref?.()
    })
    watcher.on('error', () => {})
    scope.effect(() => () => watcher.close(), 'profile-switcher: shared policy watcher')
  } catch {}
  scope.effect(() => () => {
    disposed = true
    if (timer !== undefined) clearTimeout(timer)
  }, 'profile-switcher: shared policy timer')
}
