/**
 * Optional macOS smoke test. It opens two temporary profiles in two real
 * DeepSeek Harness windows, verifies both main processes stay alive, and stops
 * them again. It never reads or writes the user's DSH home.
 *
 * Set DSH_DESKTOP_E2E=1 to acknowledge that two visible windows will open.
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  focusDesktop,
  isDesktopInstanceAlive,
  launchDesktop,
  resolveDesktopApp,
  stopDesktop,
} from '../lib/desktop.js'
import { scaffoldDesktopProfile, scaffoldProfile } from '../lib/store.js'

if (process.env.DSH_DESKTOP_E2E !== '1') {
  console.log('skip: set DSH_DESKTOP_E2E=1 to open two visible DeepSeek Harness windows')
  process.exit(0)
}
if (process.platform !== 'darwin') {
  console.log('skip: the Mac app launcher is macOS-only')
  process.exit(0)
}

const packageDir = dirname(dirname(fileURLToPath(import.meta.url)))
const root = mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-desktop-e2e-'))
const app = resolveDesktopApp({})
assert.equal(app.available, true, 'DeepSeek Harness.app is not installed')
const records = []
const crashLogDirectory = join(homedir(), 'Library', 'Logs', 'DeepSeek Harness')
let crashLogsBefore = new Set()
try { crashLogsBefore = new Set(readdirSync(crashLogDirectory)) } catch {}

function mainProcessCount(userData) {
  return execFileSync('/bin/ps', ['-ax', '-o', 'command='], { encoding: 'utf8' })
    .split('\n')
    .filter(line => line.includes(`--user-data-dir=${userData}`) && !line.includes(' --type='))
    .length
}

async function waitForHost(record, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  for (;;) {
    let text = ''
    try { text = readFileSync(`${record.logPath}.out`, 'utf8') } catch {}
    if (/https?:\/\/[^\s"'<>]+\?token=[^\s"'<>]+/u.test(text)) return
    if (!isDesktopInstanceAlive(record)) throw new Error('the app exited while its Host was starting')
    if (Date.now() > deadline) throw new Error('timed out waiting for the profile Host inside the Mac app')
    await new Promise(resolve => setTimeout(resolve, 200))
  }
}

try {
  for (const name of ['one', 'two']) {
    const home = scaffoldProfile({ root, name, bundleDir: packageDir, bundleName: '@local/profile-switcher' })
    scaffoldDesktopProfile({ root, name, bundleDir: packageDir, bundleName: '@local/profile-switcher' })
    const record = await launchDesktop({ executable: app.executable, appPath: app.path, root, name, home })
    records.push(record)
    assert.equal(isDesktopInstanceAlive(record), true, `${name} did not stay alive`)
    await waitForHost(record)
  }
  assert.notEqual(records[0].pid, records[1].pid)
  assert.notEqual(records[0].userData, records[1].userData)
  assert.equal(mainProcessCount(records[0].userData), 1)
  focusDesktop({ appPath: app.path, root, name: 'one', home: join(root, 'profiles', 'one') })
  await new Promise(resolve => setTimeout(resolve, 500))
  assert.equal(isDesktopInstanceAlive(records[0]), true)
  assert.equal(mainProcessCount(records[0].userData), 1)
  console.log('desktop e2e: two independent app instances are alive')
} finally {
  for (const record of records) {
    try { await stopDesktop(record) } catch {}
  }
  await new Promise(resolve => setTimeout(resolve, 500))
  let newCrashLogs = []
  try {
    newCrashLogs = readdirSync(crashLogDirectory)
      .filter(name => name.endsWith('-renderer.log') && !crashLogsBefore.has(name))
  } catch {}
  rmSync(root, { recursive: true, force: true })
  assert.deepEqual(newCrashLogs, [], 'stopping the desktop instances created a renderer crash report')
}
