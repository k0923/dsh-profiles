import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'bun:test'
import {
  defaultDesktopEnvironment,
  desktopEnvironment,
  desktopUserData,
  findDefaultDesktopProcess,
  findDesktopProcess,
  focusDesktop,
  focusDefaultDesktop,
  isDefaultDesktopAlive,
  isDesktopInstanceAlive,
  launchDefaultDesktop,
  launchDesktop,
  requestDesktopQuit,
  stopDefaultDesktop,
  stopDesktop,
} from '../lib/desktop.js'

function temporaryDirectory() {
  return mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-desktop-'))
}

test('desktop environment removes node mode and launch facts but keeps the profile', () => {
  const env = desktopEnvironment({
    PATH: '/bin',
    ELECTRON_RUN_AS_NODE: '1',
    DSH_PROFILE: 'web',
    DSH_PROFILE_DIR: '/old/profile',
    DSH_TELEMETRY_DISABLED: '1',
  }, { root: '/profiles', name: 'work', home: '/profiles/profiles/work' })
  assert.equal(env.PATH, '/bin')
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined)
  assert.equal(env.DSH_PROFILE, undefined)
  assert.equal(env.DSH_PROFILE_DIR, undefined)
  assert.equal(env.DSH_TELEMETRY_DISABLED, undefined)
  assert.equal(env.DSH_HOME, '/profiles/profiles/work')
  assert.equal(env.DSH_PROFILE_SWITCHER_ROOT, '/profiles')
  assert.equal(env.DSH_PROFILE_SWITCHER_PROFILE, 'work')
})

test('default Desktop environment keeps the default home but drops managed launch facts', () => {
  const env = defaultDesktopEnvironment({
    PATH: '/bin',
    ELECTRON_RUN_AS_NODE: '1',
    DSH_PROFILE_SWITCHER_PROFILE: 'work',
    DSH_PROFILE_DIR: '/profiles/work',
    DSH_HOME: '/profiles/work',
  }, { root: '/profiles', home: '/Users/example/.dsh' })
  assert.equal(env.PATH, '/bin')
  assert.equal(env.ELECTRON_RUN_AS_NODE, undefined)
  assert.equal(env.DSH_PROFILE_SWITCHER_PROFILE, undefined)
  assert.equal(env.DSH_PROFILE_DIR, undefined)
  assert.equal(env.DSH_HOME, '/Users/example/.dsh')
  assert.equal(env.DSH_PROFILE_SWITCHER_ROOT, '/profiles')
})

test('a recorded app PID only counts while it still carries the userData argument', () => {
  const record = { pid: 42, userData: '/profiles/instances/work/desktop-user-data' }
  const alive = { alive: () => true }
  assert.equal(isDesktopInstanceAlive(record, { ...alive, commandOf: () => 'DeepSeek Harness --user-data-dir=/other' }), false)
  assert.equal(isDesktopInstanceAlive(record, {
    ...alive,
    commandOf: () => 'DeepSeek Harness --user-data-dir=/profiles/instances/work/desktop-user-data',
  }), true)
  assert.equal(isDesktopInstanceAlive(record, { alive: () => false, commandOf: () => '' }), false)
})

test('launchDesktop gives each clone its own userData and strips inherited launch state', async () => {
  const directory = temporaryDirectory()
  try {
    const calls = []
    const userData = desktopUserData(directory, 'work')
    const result = await launchDesktop({
      executable: '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness',
      appPath: '/Applications/DeepSeek Harness.app',
      root: directory,
      name: 'work',
      home: join(directory, 'profiles', 'work'),
      settleMs: 0,
      runOpen(command, args, options) {
        calls.push({ command, args, options })
      },
      readProcesses: () => ` 4242 /Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness --user-data-dir=${userData}\n`,
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].command, '/usr/bin/open')
    assert.equal(calls[0].args.includes('-n'), true)
    assert.equal(calls[0].args.includes(`--user-data-dir=${userData}`), true)
    assert.equal(calls[0].args.includes(`DSH_HOME=${join(directory, 'profiles', 'work')}`), true)
    assert.equal(calls[0].args.some(value => value.includes('ELECTRON_RUN_AS_NODE')), false)
    assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined)
    assert.equal(result.pid, 4242)
    assert.match(readFileSync(result.logPath, 'utf8'), /^$/)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('launchDefaultDesktop reopens the app without a managed userData argument', async () => {
  const directory = temporaryDirectory()
  try {
    const calls = []
    const executable = '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness'
    const home = join(directory, '.dsh')
    const result = await launchDefaultDesktop({
      executable,
      appPath: '/Applications/DeepSeek Harness.app',
      root: directory,
      home,
      settleMs: 0,
      runOpen(command, args, options) {
        calls.push({ command, args, options })
      },
      readProcesses: () => ` 5151 ${executable}\n`,
    })
    assert.equal(calls.length, 1)
    assert.equal(calls[0].command, '/usr/bin/open')
    assert.equal(calls[0].args.includes('-n'), true)
    assert.equal(calls[0].args.includes(`DSH_HOME=${home}`), true)
    assert.equal(calls[0].args.includes(`DSH_PROFILE_SWITCHER_ROOT=${directory}`), true)
    assert.equal(calls[0].args.some(value => value.includes('user-data-dir')), false)
    assert.equal(calls[0].args.some(value => value.includes('DSH_PROFILE_SWITCHER_PROFILE')), false)
    assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined)
    assert.equal(result.pid, 5151)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('process discovery ignores Chromium helpers and requires the clone userData', () => {
  const executable = '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness'
  const text = [
    ` 10 ${executable} --type=renderer --user-data-dir=/clone`,
    ` 12 ${executable} --user-data-dir=/other`,
    ` 30 ${executable} --user-data-dir=/clone`,
    ` 20 ${executable} --user-data-dir=/clone`,
  ].join('\n')
  assert.equal(findDesktopProcess(text, executable, '/clone'), 20)
  assert.equal(findDesktopProcess(text, executable, '/missing'), null)
})

test('default process discovery ignores Chromium helpers and managed clones', () => {
  const executable = '/Applications/DeepSeek Harness.app/Contents/MacOS/DeepSeek Harness'
  const text = [
    ` 10 ${executable} --type=renderer --user-data-dir=/clone`,
    ` 12 ${executable} --user-data-dir=/profiles/instances/work/desktop-user-data`,
    ` 13 ${executable} --expose-internals /Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-desktop-host/lib/index.js /runtime /profile`,
    ` 14 ${executable} /Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js --profile web --port 0 --no-open`,
    ` 30 ${executable} --disable-features=Something`,
    ` 20 ${executable}`,
  ].join('\n')
  assert.equal(findDefaultDesktopProcess(text, executable), 20)
  assert.equal(findDefaultDesktopProcess(` 12 ${executable} --user-data-dir=/clone`, executable), null)
  assert.equal(isDefaultDesktopAlive(executable, () => text), true)
  assert.equal(isDefaultDesktopAlive(executable, () => { throw new Error('ps unavailable') }), false)
})

test('focusDesktop sends the same userData launch so Electron wakes the existing window', () => {
  const calls = []
  focusDesktop({
    appPath: '/Applications/DeepSeek Harness.app',
    root: '/profiles',
    name: 'work',
    home: '/profiles/profiles/work',
    runOpen(command, args, options) {
      calls.push({ command, args, options })
    },
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, '/usr/bin/open')
  assert.equal(calls[0].args.includes('-n'), true)
  assert.equal(calls[0].args.includes(`--user-data-dir=${desktopUserData('/profiles', 'work')}`), true)
  assert.equal(calls[0].args.includes('DSH_HOME=/profiles/profiles/work'), true)
  assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined)
})

test('focusDefaultDesktop targets the original app without a managed marker', () => {
  const calls = []
  focusDefaultDesktop({
    appPath: '/Applications/DeepSeek Harness.app',
    root: '/profiles',
    home: '/Users/example/.dsh',
    runOpen(command, args, options) {
      calls.push({ command, args, options })
    },
  })
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, '/usr/bin/open')
  assert.equal(calls[0].args.includes('-n'), true)
  assert.equal(calls[0].args.includes('DSH_HOME=/Users/example/.dsh'), true)
  assert.equal(calls[0].args.includes('DSH_PROFILE_SWITCHER_ROOT=/profiles'), true)
  assert.equal(calls[0].args.some(value => value.includes('user-data-dir')), false)
  assert.equal(calls[0].args.some(value => value.includes('DSH_PROFILE_SWITCHER_PROFILE')), false)
  assert.equal(calls[0].options.env.ELECTRON_RUN_AS_NODE, undefined)
})

test('requestDesktopQuit asks macOS to terminate the exact PID through its normal quit path', () => {
  const calls = []
  const requested = requestDesktopQuit(900, {
    run(command, args, options) {
      calls.push({ command, args, options })
      return 'requested\n'
    },
  })
  assert.equal(requested, true)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].command, '/usr/bin/osascript')
  assert.equal(calls[0].args[0], '-l')
  assert.equal(calls[0].args[1], 'JavaScript')
  assert.match(calls[0].args[3], /NSRunningApplication\.runningApplicationWithProcessIdentifier/u)
  assert.equal(calls[0].args.at(-1), '900')
})

test('stopDesktop requests quit without signaling the Electron process group', async () => {
  const record = { pid: 900, processGroup: 900, userData: '/clone/userdata' }
  let running = true
  const quitPids = []
  const result = await stopDesktop(record, {
    probe: {
      alive: () => running,
      commandOf: () => 'DeepSeek Harness --user-data-dir=/clone/userdata',
    },
    quit(pid) {
      quitPids.push(pid)
      running = false
      return true
    },
    sleep: async () => {},
    graceMs: 10,
  })
  assert.deepEqual(quitPids, [900])
  assert.equal(result.stopped, true)
  assert.equal(result.wasRunning, true)
  const absent = await stopDesktop(record, {
    probe: { alive: () => false, commandOf: () => '' },
    quit() { throw new Error('must not quit') },
  })
  assert.equal(absent.wasRunning, false)
})

test('stopDesktop leaves an app alive while its quit confirmation is pending', async () => {
  const record = { pid: 900, processGroup: 900, userData: '/clone/userdata' }
  let running = true
  const result = await stopDesktop(record, {
    probe: {
      alive: () => running,
      commandOf: () => 'DeepSeek Harness --user-data-dir=/clone/userdata',
    },
    quit() { return true },
    sleep: async () => {},
    graceMs: 0,
  })
  assert.equal(result.stopped, false)
  assert.equal(result.wasRunning, true)
  assert.equal(running, true)
})

test('stopDefaultDesktop quits the default app through macOS and waits for it to exit', async () => {
  let running = true
  const quitPids = []
  const result = await stopDefaultDesktop({ pid: 900 }, {
    alive: () => running,
    quit(pid) {
      quitPids.push(pid)
      running = false
      return true
    },
    sleep: async () => {},
    graceMs: 10,
  })
  assert.deepEqual(quitPids, [900])
  assert.equal(result.stopped, true)
  assert.equal(result.wasRunning, true)
  assert.equal((await stopDefaultDesktop({ pid: 900 }, { alive: () => false })).wasRunning, false)
})

test('stopDefaultDesktop reports a pending quit without force killing the app', async () => {
  const result = await stopDefaultDesktop({ pid: 900 }, {
    alive: () => true,
    quit() { return true },
    sleep: async () => {},
    graceMs: 0,
  })
  assert.equal(result.stopped, false)
  assert.equal(result.wasRunning, true)
})
