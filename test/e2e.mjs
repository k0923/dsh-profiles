/**
 * End-to-end smoke test for Profile switcher.
 *
 * Creates a temporary default DSH_HOME that already contains this bundle,
 * starts a web host, then drives the real RPC channel to create and switch to
 * a managed profile (which spawns a second host on a fresh DSH_HOME).
 */
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { closeSync, existsSync, lstatSync, mkdtempSync, openSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { scaffoldProfile } from '../lib/store.js'

const here = dirname(fileURLToPath(import.meta.url))
const packageDir = dirname(here)
const dshInstallDir = process.env.DSH_INSTALL_DIR
if (!dshInstallDir) throw new Error('DSH_INSTALL_DIR is required for the end-to-end test')
const dshBin = join(dshInstallDir, 'lib', 'bin.js')
// The packaged DSH installation lives inside app.asar; only Electron's Node
// mode can read that archive. A source checkout can pass a plain node binary.
const dshNode = process.env.DSH_NODE_EXECUTABLE ?? process.execPath

const scratch = mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-e2e-'))
const registryRoot = scratch
const baseHome = scaffoldProfile({
  root: scratch,
  name: 'base',
  bundleDir: packageDir,
  bundleName: '@local/profile-switcher',
})
const children = new Set()
const logFiles = []
let spawnedDefaultPid = null

function cleanEnvironment(extra) {
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('DSH_')) delete env[key]
  delete env.ELECTRON_RUN_AS_NODE
  return { ...env, ...extra }
}

function launch(home, env) {
  const logFile = join(scratch, `host-${Date.now()}-${Math.random().toString(36).slice(2)}.log`)
  logFiles.push(logFile)
  const fd = openSync(logFile, 'a')
  let child
  try {
    child = spawn(dshNode, [dshBin, '--profile', 'web', '--port', '0', '--no-open'], {
      cwd: home,
      env: cleanEnvironment({ ELECTRON_RUN_AS_NODE: '1', DSH_HOME: home, ...env }),
      stdio: ['ignore', fd, fd],
      detached: false,
    })
  } finally {
    closeSync(fd)
  }
  children.add(child)
  child.once('exit', () => children.delete(child))
  return { child, logFile }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

async function waitForUrl(child, logFile, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    let text = ''
    try { text = readFileSync(logFile, 'utf8') } catch {}
    const match = text.match(/https?:\/\/[^\s"'<>]+\?token=[^\s"'<>]+/u)
    if (match) return match[0]
    if (child.exitCode !== null || child.signalCode !== null) {
      throw new Error(`host exited early:\n${text.slice(-3000)}`)
    }
    if (Date.now() > deadline) throw new Error(`timed out waiting for host URL:\n${text.slice(-3000)}`)
    await sleep(150)
  }
}

async function login(url) {
  const response = await fetch(url, { redirect: 'manual' })
  assert.ok(response.status >= 200 && response.status < 400, `login status ${response.status}`)
  const cookies = typeof response.headers.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : [response.headers.get('set-cookie')].filter(Boolean)
  assert.ok(cookies.length > 0, 'login must issue a cookie')
  return cookies.map(value => value.split(';', 1)[0]).join('; ')
}

async function stopHost(child) {
  if (child.exitCode !== null || child.signalCode !== null) return
  const exited = new Promise(resolve => child.once('exit', resolve))
  child.kill('SIGTERM')
  await exited
}

async function rpc(url, cookie, method, payload) {
  const response = await fetch(new URL(`/profile-switcher/${method}`, url), {
    method: 'POST',
    headers: { 'content-type': 'application/json', cookie },
    body: JSON.stringify({ type: 'client-request', rpcId: `e2e-${Math.random()}`, method, payload }),
  })
  assert.equal(response.status, 200, `${method} HTTP ${response.status}`)
  const body = await response.json()
  assert.equal(body.type, 'server-response')
  return body.result
}

async function expectOk(url, cookie, method, payload) {
  const result = await rpc(url, cookie, method, payload)
  if (!result.ok) throw new Error(`${method} failed: ${JSON.stringify(result.error)}`)
  return result.value
}

let failed = false
try {
  const base = launch(baseHome, { DSH_PROFILE_SWITCHER_ROOT: registryRoot })
  let baseUrl = await waitForUrl(base.child, base.logFile)
  console.log('base host:', baseUrl.replace(/token=.*/u, 'token=[redacted]'))
  let baseCookie = await login(baseUrl)

  const initial = await expectOk(baseUrl, baseCookie, 'list', {})
  assert.equal(initial.root, registryRoot)
  assert.equal(initial.current.name, null)
  assert.equal(initial.default.isCurrent, true)
  assert.equal(initial.default.running, true)
  assert.equal(initial.default.runningMode, 'browser')
  assert.equal(initial.default.home, baseHome)
  assert.deepEqual(initial.profiles, [])
  assert.equal(initial.preferences.defaultOpenWith, 'ask')
  assert.equal(initial.capabilities.desktopApp.supported, process.platform === 'darwin')
  const baseModels = await expectOk(baseUrl, baseCookie, 'model-summary', {})
  assert.equal(baseModels.shared, true)
  assert.ok(baseModels.rows.includes('agent-default-model'))
  assert.ok(baseModels.rows.includes('llm-pi-ai'))

  const created = await expectOk(baseUrl, baseCookie, 'create', { name: 'work', label: 'Work' })
  assert.equal(created.profiles.length, 1)
  assert.equal(created.profiles[0].name, 'work')
  assert.equal(created.profiles[0].label, 'Work')
  assert.equal(created.profiles[0].workspaceCount, 0)
  assert.equal(created.profiles[0].bundleCount, 3)
  assert.equal(created.profiles[0].running, false)
  assert.equal(created.profiles[0].openWith, 'ask')
  assert.equal(existsSync(join(registryRoot, 'registry.json')), true)
  const preferred = await expectOk(baseUrl, baseCookie, 'set-open-with', { name: 'work', openWith: 'browser' })
  assert.equal(preferred.profiles[0].openWith, 'browser')

  // Model settings are mirrored into one shared state and linked into the
  // managed profile as its home-level patch (so credentials are shared too).
  const sharedModelsFile = join(registryRoot, 'shared', 'models.json')
  const sharedPatchFile = join(registryRoot, 'shared', 'models.patch.yml')
  assert.equal(existsSync(sharedModelsFile), true)
  assert.equal(existsSync(sharedPatchFile), true)
  const sharedModels = JSON.parse(readFileSync(sharedModelsFile, 'utf8'))
  assert.equal(sharedModels.credentialsPath, join(baseHome, '.credentials.yaml'))
  assert.equal(sharedModels.defaultHome, baseHome)
  const modelIds = sharedModels.rows.map(row => row.id)
  console.log('shared model rows:', modelIds.join(', '))
  assert.ok(modelIds.includes('agent-default-model'))
  assert.ok(modelIds.includes('llm-pi-ai'))
  const linkedPatch = join(registryRoot, 'profiles', 'work', 'cordis.patch.yml')
  assert.equal(lstatSync(linkedPatch).isSymbolicLink(), true)
  assert.equal(realpathSync(linkedPatch), realpathSync(sharedPatchFile))
  const renderedPatch = JSON.parse(readFileSync(sharedPatchFile, 'utf8'))
  const credentialsRow = renderedPatch.find(row => row.id === 'credentials')
  assert.equal(credentialsRow.config.path, join(baseHome, '.credentials.yaml'))
  assert.ok(renderedPatch.some(row => row.id === 'llm-pi-ai'))
  assert.ok(renderedPatch.some(row => row.id === 'agent-default-model'))

  const switched = await expectOk(baseUrl, baseCookie, 'open', { name: 'work', mode: 'browser' })
  assert.equal(switched.name, 'work')
  assert.match(switched.url, /^http:\/\/127\.0\.0\.1:\d+\/\?token=/u)
  console.log('managed host:', switched.url.replace(/token=.*/u, 'token=[redacted]'))
  assert.equal(existsSync(join(registryRoot, 'profiles', 'work', 'profiles', 'web', 'package.json')), true)

  const workCookie = await login(switched.url)
  const fromWork = await expectOk(switched.url, workCookie, 'list', {})
  assert.equal(fromWork.root, registryRoot)
  assert.equal(fromWork.current.name, 'work')
  assert.equal(fromWork.current.label, 'Work')
  assert.equal(fromWork.profiles[0].openWith, 'browser')
  assert.equal(fromWork.sharing.models, true)
  assert.equal(fromWork.profiles.length, 1)
  assert.equal(fromWork.profiles[0].isCurrent, true)
  assert.equal(fromWork.profiles[0].running, true)
  const currentOpen = await expectOk(switched.url, workCookie, 'open', { name: 'work' })
  assert.equal(currentOpen.url, switched.url)
  const stopSelf = await rpc(switched.url, workCookie, 'stop', { name: 'work' })
  assert.equal(stopSelf.ok, false)
  assert.equal(stopSelf.error.code, 'profile-switcher/cannot-stop-current')
  assert.equal(fromWork.default.isCurrent, false)
  assert.equal(fromWork.default.running, true)
  assert.equal(fromWork.default.runningMode, 'browser')
  assert.equal(fromWork.default.home, baseHome)
  const workModels = await expectOk(switched.url, workCookie, 'model-summary', {})
  assert.deepEqual(workModels.rows, baseModels.rows)
  assert.deepEqual(workModels.providers, baseModels.providers)
  assert.deepEqual(workModels.defaultModel, baseModels.defaultModel)
  const workHome = join(registryRoot, 'profiles', 'work')
  assert.equal(existsSync(join(workHome, 'storages', 'workspace.json')), true)
  assert.equal(existsSync(join(baseHome, 'storages', 'workspace.json')), true)
  assert.notEqual(join(workHome, 'storages'), join(baseHome, 'storages'))

  // The managed host can be listed from the default host as running and reused.
  const running = await expectOk(baseUrl, baseCookie, 'list', {})
  assert.equal(running.profiles[0].running, true)
  const reused = await expectOk(baseUrl, baseCookie, 'open', { name: 'work' })
  assert.equal(reused.url, switched.url)
  assert.equal(reused.reused, true)

  // A model change published through the shared state must reach the default
  // environment through the plugin's watcher/apply path.
  const nextModel = 'deepseek-v4-pro'
  const nextRows = sharedModels.rows.map(row => row.id === 'agent-default-model'
    ? { ...row, value: { ...row.value, model: nextModel } }
    : row)
  const nextPatch = renderedPatch.map(row => row.id === 'agent-default-model'
    ? { ...row, config: { ...row.config, model: nextModel } }
    : row)
  writeFileSync(sharedModelsFile, `${JSON.stringify({ ...sharedModels, rows: nextRows, updatedAt: new Date().toISOString() }, null, 2)}\n`)
  writeFileSync(sharedPatchFile, `${JSON.stringify(nextPatch, null, 2)}\n`)
  let defaultAdoptedModel = false
  const adoptDeadline = Date.now() + 8_000
  while (Date.now() < adoptDeadline) {
    for (const candidate of [join(baseHome, 'cordis.patch.yml'), join(baseHome, 'profiles', 'web', 'cordis.patch.yml')]) {
      try {
        if (readFileSync(candidate, 'utf8').includes(nextModel)) defaultAdoptedModel = true
      } catch {}
    }
    if (defaultAdoptedModel) break
    await sleep(200)
  }
  assert.equal(defaultAdoptedModel, true, 'default host should apply the shared model value')
  let managedAdoptedModel = false
  const managedDeadline = Date.now() + 8_000
  while (Date.now() < managedDeadline) {
    const summary = await expectOk(switched.url, workCookie, 'model-summary', {})
    if (summary.defaultModel && summary.defaultModel.model === nextModel) {
      managedAdoptedModel = true
      break
    }
    await sleep(200)
  }
  assert.equal(managedAdoptedModel, true, 'managed host should hot-reload the shared model value')

  // The managed host can switch back to the running default environment.
  const backToDefault = await expectOk(switched.url, workCookie, 'switch-default', {})
  assert.match(backToDefault.url, /^https?:\/\//u)
  const backCookie = await login(backToDefault.url)
  const fromDefaultAgain = await expectOk(backToDefault.url, backCookie, 'list', {})
  assert.equal(fromDefaultAgain.current.name, null)
  assert.equal(fromDefaultAgain.profiles[0].isCurrent, false)
  assert.equal(fromDefaultAgain.profiles[0].running, true)

  // Closing the default host must not leave it unreachable from another
  // profile. Opening it again starts the same default environment and gives
  // this managed host its new owner login link.
  await stopHost(base.child)
  const closedDefault = await expectOk(switched.url, workCookie, 'list', {})
  assert.equal(closedDefault.default.running, false)
  assert.equal(closedDefault.default.runningMode, null)
  const reopenedDefault = await expectOk(switched.url, workCookie, 'open', { name: null, mode: 'browser' })
  assert.equal(reopenedDefault.mode, 'browser')
  assert.equal(reopenedDefault.reused, false)
  assert.match(reopenedDefault.url, /^http:\/\/127\.0\.0\.1:\d+\/\?token=/u)
  spawnedDefaultPid = JSON.parse(readFileSync(join(registryRoot, 'state.json'), 'utf8')).defaultHost.pid
  assert.equal(Number.isInteger(spawnedDefaultPid), true)
  console.log('reopened default host:', reopenedDefault.url.replace(/token=.*/u, 'token=[redacted]'))
  baseUrl = reopenedDefault.url
  baseCookie = await login(baseUrl)
  const reopenedState = await expectOk(baseUrl, baseCookie, 'list', {})
  assert.equal(reopenedState.current.name, null)
  assert.equal(reopenedState.default.running, true)
  assert.equal(reopenedState.default.runningMode, 'browser')

  // Stopping another profile's host works and flips its running state.
  const stopped = await expectOk(baseUrl, baseCookie, 'stop', { name: 'work' })
  assert.equal(stopped.profiles[0].running, false)
  await sleep(300)

  // After the host is stopped, the composed managed profile must resolve the
  // shared model rows and the shared credentials path from its home patch.
  const dump = spawnSync(dshNode, [dshBin, '--profile', 'web', '--dump-config'], {
    env: cleanEnvironment({ ELECTRON_RUN_AS_NODE: '1', DSH_HOME: workHome }),
    encoding: 'utf8',
    timeout: 60_000,
  })
  assert.equal(dump.status, 0, `dump-config failed: ${dump.stderr.slice(0, 500)}`)
  assert.match(dump.stdout, /id: llm-pi-ai/u)
  assert.match(dump.stdout, /id: agent-default-model/u)
  assert.ok(dump.stdout.includes(join(baseHome, '.credentials.yaml')), 'managed config should use the shared credentials path')
  assert.ok(dump.stdout.includes(nextModel), 'managed profile should compose the shared default model')

  // Unauthenticated RPC is refused (401 from the connection fence).
  const unauth = await fetch(new URL('/profile-switcher/list', baseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'unauth', method: 'list', payload: {} }),
  })
  assert.equal(unauth.status, 401)

  console.log('e2e: PASS')
} catch (error) {
  failed = true
  console.error('e2e: FAIL', error)
  for (const logFile of logFiles) {
    console.error(`--- ${logFile} ---`)
    try { console.error(readFileSync(logFile, 'utf8').slice(-4000)) } catch {}
  }
} finally {
  for (const child of children) {
    try { child.kill('SIGTERM') } catch {}
  }
  await sleep(500)
  for (const child of children) {
    try { child.kill('SIGKILL') } catch {}
  }
  if (Number.isInteger(spawnedDefaultPid)) {
    try { process.kill(spawnedDefaultPid, 'SIGTERM') } catch {}
    await sleep(500)
    try { process.kill(spawnedDefaultPid, 'SIGKILL') } catch {}
  }
  rmSync(scratch, { recursive: true, force: true })
}
if (failed) process.exitCode = 1
