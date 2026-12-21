import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'bun:test'
import { applyHost, CHANNEL } from '../lib/host.js'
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
  } finally {
    if (previousProfile === undefined) delete process.env.DSH_PROFILE_SWITCHER_PROFILE
    else process.env.DSH_PROFILE_SWITCHER_PROFILE = previousProfile
    rmSync(directory, { recursive: true, force: true })
  }
})
