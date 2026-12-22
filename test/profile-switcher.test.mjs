import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'bun:test'
import { applyHost, CHANNEL, openDefault, stopDefault, switchDefault } from '../lib/host.js'
import {
  profileHome,
  readDesktopState,
  readRegistry,
  readState,
  resolveRegistryRoot,
  validateLabel,
  validateProfileName,
  writeJsonAtomic,
} from '../lib/store.js'

function temporaryDirectory() {
  return mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-test-'))
}

function ownerPeer() {
  return { principal: { kind: 'owner' } }
}

test('profile names and labels are validated', () => {
  assert.equal(validateProfileName(' work '), 'work')
  assert.equal(validateProfileName('a_b-1'), 'a_b-1')
  for (const bad of ['', 'Work', 'a b', 'a/b', '-work', 'a'.repeat(33), null, 42]) {
    assert.throws(() => validateProfileName(bad), error => error.code === 'invalid-name')
  }
  assert.equal(validateLabel('  Work  ', 'fallback'), 'Work')
  assert.equal(validateLabel('', 'fallback'), 'fallback')
  assert.equal(validateLabel(undefined, 'fallback'), 'fallback')
  assert.equal(validateLabel('x'.repeat(80), 'fallback').length, 60)
})

test('registry root precedence and atomic JSON writes', () => {
  const directory = temporaryDirectory()
  try {
    assert.equal(resolveRegistryRoot('/tmp/explicit', { DSH_PROFILE_SWITCHER_ROOT: '/tmp/env' }), '/tmp/explicit')
    assert.equal(resolveRegistryRoot(undefined, { DSH_PROFILE_SWITCHER_ROOT: '/tmp/env' }), '/tmp/env')
    assert.equal(resolveRegistryRoot('   ', {}), join(process.env.HOME ?? '', '.dsh-profiles'))
    const file = join(directory, 'store', 'value.json')
    writeJsonAtomic(file, { hello: 'world' })
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), { hello: 'world' })
    assert.equal(statSync(file).mode & 0o777, 0o600)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('host RPC creates isolated profile files and reports snapshots', async () => {
  const directory = temporaryDirectory()
  const previousProfile = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    const root = join(directory, 'registry')
    const baseHome = join(directory, 'base-home')
    let channel
    let handler
    const ctx = {
      connection: {
        rpc: {
          handle(name, value) {
            channel = name
            handler = value
            return () => {}
          },
        },
      },
      profileContext: {
        name: 'desktop',
        home: baseHome,
        installAnchor: '/nonexistent/@deepseek-ai/dsh/package.json',
      },
    }
    applyHost(ctx, { registryRoot: root })
    assert.equal(channel, CHANNEL)
    assert.equal(typeof handler, 'function')

    const empty = await handler('list', {}, undefined, ownerPeer())
    assert.equal(empty.ok, true)
    assert.equal(empty.value.root, root)
    assert.equal(empty.value.current.name, null)
    assert.deepEqual(empty.value.profiles, [])

    const forbidden = await handler('list', {}, undefined, { principal: { kind: 'guest' } })
    assert.equal(forbidden.ok, false)
    assert.equal(forbidden.error.code, 'profile-switcher/forbidden')

    const created = await handler('create', { name: 'work', label: 'Work' }, undefined, ownerPeer())
    assert.equal(created.ok, true)
    assert.equal(created.value.profiles.length, 1)
    const work = created.value.profiles[0]
    assert.equal(work.name, 'work')
    assert.equal(work.label, 'Work')
    assert.equal(work.workspaceCount, 0)
    assert.equal(work.bundleCount, 3)
    assert.equal(work.openWith, 'ask')
    assert.equal(work.isCurrent, false)
    assert.equal(work.running, false)
    assert.equal(work.home, profileHome(root, 'work'))

    const manifest = JSON.parse(readFileSync(join(work.home, 'profiles', 'web', 'package.json'), 'utf8'))
    assert.deepEqual(manifest.dsh.profile.bundles, [
      '@deepseek-ai/dsh-base',
      '@deepseek-ai/dsh-web-app',
      '@local/profile-switcher',
    ])
    assert.equal(manifest.dependencies['@local/profile-switcher'].startsWith('link:'), true)
    const patch = readFileSync(join(work.home, 'profiles', 'web', 'cordis.patch.yml'), 'utf8')
    assert.match(patch, /registryRoot:/u)
    assert.match(patch, /profile-switcher/u)
    const link = join(work.home, 'node_modules', '@local', 'profile-switcher')
    assert.equal(existsSync(link), true)
    assert.equal(realpathSync(link), realpathSync(join(import.meta.dirname, '..')))
    assert.equal(existsSync(join(work.home, 'profiles', 'web', 'pnpm-lock.yaml')), true)
    const desktopManifest = JSON.parse(readFileSync(join(work.home, 'profiles', 'desktop', 'package.json'), 'utf8'))
    assert.deepEqual(desktopManifest.dsh.profile.bundles, [
      '@deepseek-ai/dsh-base',
      '@deepseek-ai/dsh-web-app',
      '@deepseek-ai/dsh-desktop-host',
      '@local/profile-switcher',
    ])
    const chooseMode = await handler('open', { name: 'work' }, undefined, ownerPeer())
    assert.equal(chooseMode.ok, false)
    assert.equal(chooseMode.error.code, 'profile-switcher/choose-mode')

    const preference = await handler('set-open-with', { name: 'work', openWith: 'desktop' }, undefined, ownerPeer())
    assert.equal(preference.ok, true)
    assert.equal(preference.value.profiles.find(item => item.name === 'work').openWith, 'desktop')
    const globalPreference = await handler('set-open-with', { openWith: 'browser' }, undefined, ownerPeer())
    assert.equal(globalPreference.value.preferences.defaultOpenWith, 'browser')
    const badPreference = await handler('set-open-with', { openWith: 'cloud' }, undefined, ownerPeer())
    assert.equal(badPreference.ok, false)
    assert.equal(badPreference.error.code, 'profile-switcher/invalid-open-with')

    const duplicate = await handler('create', { name: 'work' }, undefined, ownerPeer())
    assert.equal(duplicate.ok, false)
    assert.equal(duplicate.error.code, 'profile-switcher/already-exists')

    const invalid = await handler('create', { name: 'Bad Name' }, undefined, ownerPeer())
    assert.equal(invalid.ok, false)
    assert.equal(invalid.error.code, 'profile-switcher/invalid-name')

    const second = await handler('create', { name: 'play' }, undefined, ownerPeer())
    assert.equal(second.value.profiles.length, 2)

    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    const list = await handler('list', {}, undefined, ownerPeer())
    assert.equal(list.value.current.name, 'work')
    assert.equal(list.value.current.label, 'Work')
    assert.equal(list.value.profiles.find(item => item.name === 'work').isCurrent, true)

    const same = await handler('switch', { name: 'work' }, undefined, ownerPeer())
    assert.equal(same.ok, false)
    assert.equal(same.error.code, 'profile-switcher/already-current')

    const stopCurrent = await handler('stop', { name: 'work' }, undefined, ownerPeer())
    assert.equal(stopCurrent.ok, false)
    assert.equal(stopCurrent.error.code, 'profile-switcher/cannot-stop-current')

    const stopIdle = await handler('stop', { name: 'play' }, undefined, ownerPeer())
    assert.equal(stopIdle.ok, true)
    assert.equal(stopIdle.value.profiles.length, 2)

    const registry = readRegistry(root)
    assert.deepEqual(Object.keys(registry.profiles).sort(), ['play', 'work'])
    assert.deepEqual(readState(root), { version: 1, hosts: {}, defaultHost: null })
    const desktopState = readDesktopState(root)
    assert.equal(desktopState.preferences.profiles.work, 'desktop')
    assert.equal(desktopState.preferences.defaultOpenWith, 'browser')
    assert.equal(statSync(join(root, 'registry.json')).mode & 0o777, 0o600)

    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: join(directory, '.dsh'),
        dshProfile: 'web',
        url: 'http://127.0.0.1:4321/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    const closedDefault = await handler('list', {}, undefined, ownerPeer())
    assert.equal(closedDefault.value.current.name, 'work')
    assert.equal(closedDefault.value.default.running, false)
    assert.equal(closedDefault.value.default.runningMode, null)
    assert.equal(closedDefault.value.default.openWith, 'browser')
  } finally {
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previousProfile
    rmSync(directory, { recursive: true, force: true })
  }
})

test('switchDefault relaunches a closed Desktop default environment', async () => {
  const directory = temporaryDirectory()
  const previous = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    const registry = {
      version: 1,
      profiles: {
        work: { name: 'work', label: 'Work', createdAt: new Date().toISOString(), lastUsedAt: null },
      },
    }
    writeJsonAtomic(join(root, 'registry.json'), registry)
    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: defaultHome,
        dshProfile: 'desktop',
        url: 'http://127.0.0.1:1234/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    let launched = null
    const ctx = { profileContext: { name: 'desktop', home: join(defaultHome, 'profiles', 'work') } }
    const result = await switchDefault(ctx, root, {}, {
      resolveDesktopApp: () => ({
        supported: true,
        available: true,
        path: '/Applications/DeepSeek Harness.app',
        executable: '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness',
      }),
      launchDefaultDesktop: async (input) => {
        launched = input
        return { pid: 4242, logPath: join(root, 'logs', 'desktop-default.log') }
      },
    })
    assert.deepEqual(result, { name: null, label: 'Default', mode: 'desktop', launched: true, pid: 4242 })
    assert.equal(launched.root, root)
    assert.equal(launched.home, defaultHome)
    assert.equal(launched.appPath, '/Applications/DeepSeek Harness.app')
    assert.equal(readDesktopState(root).defaultApp.pid, 4242)
    assert.equal(readDesktopState(root).preferences.defaultOpenWith, 'desktop')
  } finally {
    if (previous === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previous
    rmSync(directory, { recursive: true, force: true })
  }
})

test('openDefault reuses, focuses, and launches the default in either mode', async () => {
  const directory = temporaryDirectory()
  const previous = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    writeJsonAtomic(join(root, 'registry.json'), {
      version: 1,
      profiles: {
        work: { name: 'work', label: 'Work', createdAt: new Date().toISOString(), lastUsedAt: null },
      },
    })
    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    const ctx = { profileContext: { name: 'desktop', home: join(defaultHome, 'profiles', 'work') } }
    const desktopApp = {
      supported: true,
      available: true,
      path: '/Applications/DeepSeek Harness.app',
      executable: '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness',
    }

    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: process.pid,
        home: defaultHome,
        dshProfile: 'web',
        url: 'http://127.0.0.1:4321/?token=live',
        updatedAt: new Date().toISOString(),
      },
    })
    const live = await openDefault(ctx, root, {}, { mode: 'browser' }, {
      spawnDefaultWebHost: async () => { throw new Error('a live browser default must be reused') },
    })
    assert.deepEqual(live, {
      name: null,
      label: 'Default',
      mode: 'browser',
      url: 'http://127.0.0.1:4321/?token=live',
      reused: true,
    })
    assert.equal(readDesktopState(root).preferences.defaultOpenWith, 'browser')

    let launchCalled = false
    await assert.rejects(
      openDefault(ctx, root, {}, { mode: 'desktop' }, {
        resolveDesktopApp: () => desktopApp,
        launchDefaultDesktop: async () => {
          launchCalled = true
          return { pid: 4242, logPath: '' }
        },
      }),
      error => error.code === 'browser-running',
    )
    assert.equal(launchCalled, false)

    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: defaultHome,
        dshProfile: 'desktop',
        url: 'http://127.0.0.1:4321/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    const launched = await openDefault(ctx, root, {}, { mode: 'desktop' }, {
      resolveDesktopApp: () => desktopApp,
      launchDefaultDesktop: async (input) => {
        assert.equal(input.home, defaultHome)
        return { pid: 4242, logPath: join(root, 'logs', 'desktop-default.log') }
      },
    })
    assert.deepEqual(launched, { name: null, label: 'Default', mode: 'desktop', launched: true, pid: 4242 })
    const desktopState = readDesktopState(root)
    assert.equal(desktopState.defaultApp.pid, 4242)
    assert.equal(desktopState.defaultApp.home, defaultHome)
    assert.equal(desktopState.preferences.defaultOpenWith, 'desktop')

    writeJsonAtomic(join(root, 'desktop.json'), {
      ...desktopState,
      defaultApp: { pid: process.pid, home: defaultHome, startedAt: new Date().toISOString(), logPath: '' },
    })
    let focusedInput = null
    const focused = await openDefault(ctx, root, {}, { mode: 'desktop' }, {
      resolveDesktopApp: () => desktopApp,
      focusDefaultDesktop: (input) => { focusedInput = input },
      launchDefaultDesktop: async () => { throw new Error('a running Mac app must be focused') },
    })
    assert.equal(focused.mode, 'desktop')
    assert.equal(focused.focused, true)
    assert.equal(focused.pid, process.pid)
    assert.equal(focusedInput.home, defaultHome)
    await assert.rejects(
      openDefault(ctx, root, {}, { mode: 'browser' }),
      error => error.code === 'desktop-running',
    )

    writeJsonAtomic(join(root, 'desktop.json'), { ...readDesktopState(root), defaultApp: null })
    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: defaultHome,
        dshProfile: 'desktop',
        url: 'http://127.0.0.1:4321/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    let startedHome = null
    const started = await openDefault(ctx, root, {}, { mode: 'browser' }, {
      spawnDefaultWebHost: async (_ctx, _root, home) => {
        startedHome = home
        return { url: 'http://127.0.0.1:5555/?token=fresh', pid: 5555, port: 5555 }
      },
    })
    assert.equal(startedHome, defaultHome)
    assert.deepEqual(started, {
      name: null,
      label: 'Default',
      mode: 'browser',
      url: 'http://127.0.0.1:5555/?token=fresh',
      reused: false,
    })
  } finally {
    if (previous === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previous
    rmSync(directory, { recursive: true, force: true })
  }
})

test('a default Desktop Host records its Electron parent for precise open and stop handling', async () => {
  const directory = temporaryDirectory()
  const previousPpid = process.ppid
  try {
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    let handler
    const ctx = {
      connection: {
        browserPeer: {},
        rpc: {
          handle(name, value) {
            handler = value
            return () => {}
          },
        },
      },
      get(name) {
        if (name === 'typertGateway') {
          return { invoke: async () => 'http://127.0.0.1:5999/?token=default' }
        }
        if (name === 'remoteConnection') return {}
        return undefined
      },
      profileContext: { name: 'desktop', home: defaultHome, installAnchor: '/nonexistent/@deepseek-ai/dsh/package.json' },
    }
    applyHost(ctx, { registryRoot: root })
    process.ppid = 4242
    const listed = await handler('list', {}, undefined, ownerPeer())
    assert.equal(listed.ok, true)
    assert.equal(readState(root).defaultHost.pid, process.pid)
    const desktopState = readDesktopState(root)
    assert.equal(desktopState.defaultApp.pid, 4242)
    assert.equal(desktopState.defaultApp.home, defaultHome)
  } finally {
    process.ppid = previousPpid
    rmSync(directory, { recursive: true, force: true })
  }
})

test('stopDefault stops the default Mac app and cannot stop the current default', async () => {
  const directory = temporaryDirectory()
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  const previous = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve)
      child.once('error', reject)
    })
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    writeJsonAtomic(join(root, 'registry.json'), {
      version: 1,
      profiles: {
        work: { name: 'work', label: 'Work', createdAt: new Date().toISOString(), lastUsedAt: null },
      },
    })
    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: defaultHome,
        dshProfile: 'desktop',
        url: 'http://127.0.0.1:1234/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    writeJsonAtomic(join(root, 'desktop.json'), {
      version: 1,
      apps: {},
      starting: {},
      defaultApp: { pid: child.pid, home: defaultHome, startedAt: new Date().toISOString(), logPath: '' },
      preferences: { defaultOpenWith: 'desktop', profiles: {} },
      sharingStatus: {},
    })
    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    const ctx = { profileContext: { name: 'desktop', home: join(defaultHome, 'profiles', 'work') } }
    let stopped = null
    const snap = await stopDefault(ctx, root, {}, {
      stopDefaultDesktop: async (record) => {
        stopped = record
        const exited = new Promise(resolve => child.once('exit', resolve))
        child.kill('SIGTERM')
        await exited
        return { stopped: true, wasRunning: true }
      },
    })
    assert.equal(stopped.pid, child.pid)
    assert.equal(readDesktopState(root).defaultApp.home, defaultHome)
    assert.equal(snap.default.running, false)
    assert.equal(snap.default.runningMode, null)
    assert.equal(snap.default.home, defaultHome)

    writeJsonAtomic(join(root, 'desktop.json'), {
      ...readDesktopState(root),
      defaultApp: { pid: child.pid, home: defaultHome, startedAt: new Date().toISOString(), logPath: '' },
    })
    delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    await assert.rejects(
      stopDefault({ profileContext: { name: 'desktop', home: defaultHome } }, root, {}, {
        stopDefaultDesktop: async () => { throw new Error('the current default must not be stopped') },
      }),
      error => error.code === 'cannot-stop-current',
    )
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    if (previous === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previous
    rmSync(directory, { recursive: true, force: true })
  }
})

test('stopDefault stops a default browser host and keeps its home for reopening', async () => {
  const directory = temporaryDirectory()
  const child = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' })
  const previous = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    await new Promise((resolve, reject) => {
      child.once('spawn', resolve)
      child.once('error', reject)
    })
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    writeJsonAtomic(join(root, 'registry.json'), {
      version: 1,
      profiles: {
        work: { name: 'work', label: 'Work', createdAt: new Date().toISOString(), lastUsedAt: null },
      },
    })
    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: child.pid,
        home: defaultHome,
        dshProfile: 'web',
        url: 'http://127.0.0.1:4321/?token=live',
        updatedAt: new Date().toISOString(),
      },
    })
    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    const snap = await stopDefault(
      { profileContext: { name: 'desktop', home: join(defaultHome, 'profiles', 'work') } },
      root,
      {},
    )
    assert.equal(snap.default.running, false)
    assert.equal(snap.default.runningMode, null)
    assert.equal(snap.default.home, defaultHome)
  } finally {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
    if (previous === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previous
    rmSync(directory, { recursive: true, force: true })
  }
})

test('switchDefault reports when the default Desktop app is unavailable', async () => {
  const directory = temporaryDirectory()
  const previous = process.env.DSH_PROFILE_SWITCHER_PROFILE
  try {
    const root = join(directory, 'registry')
    const defaultHome = join(directory, '.dsh')
    writeJsonAtomic(join(root, 'registry.json'), {
      version: 1,
      profiles: {
        work: { name: 'work', label: 'Work', createdAt: new Date().toISOString(), lastUsedAt: null },
      },
    })
    writeJsonAtomic(join(root, 'state.json'), {
      version: 1,
      hosts: {},
      defaultHost: {
        pid: 2_147_483_647,
        home: defaultHome,
        dshProfile: 'desktop',
        url: 'http://127.0.0.1:1234/?token=stale',
        updatedAt: new Date().toISOString(),
      },
    })
    process.env.DSH_PROFILE_SWITCHER_PROFILE = 'work'
    const ctx = { profileContext: { name: 'desktop', home: join(defaultHome, 'profiles', 'work') } }
    await assert.rejects(
      switchDefault(ctx, root, {}, {
        resolveDesktopApp: () => ({ supported: true, available: false, path: null, executable: null }),
      }),
      error => error.code === 'app-unavailable',
    )
  } finally {
    if (previous === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previous
    rmSync(directory, { recursive: true, force: true })
  }
})
