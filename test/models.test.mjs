import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'bun:test'
import {
  captureModelRows,
  detachProfileHomePatch,
  linkProfileHomePatch,
  readSharedModels,
  renderSharedPatch,
  sharedPatchPath,
  writeSharedModels,
  writeSharedPatch,
} from '../lib/models.js'

function temporaryDirectory() {
  return mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-models-'))
}

test('shared patch combines credentials, overrides and provider inserts', () => {
  const patch = renderSharedPatch({
    credentialsPath: '/home/user/.dsh/.credentials.yaml',
    credentialsRowName: '@deepseek-ai/dsh-credentials-local',
    rows: [
      { id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai', insert: false, value: { providers: {} } },
      { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', insert: false, value: { provider: 'deepseek-official', model: 'deepseek-flash' } },
      { id: 'llm-pi-ai-extra', name: '@deepseek-ai/dsh-llm-pi-ai/provider', insert: true, value: { provider: 'custom' } },
    ],
  })
  assert.deepEqual(patch[0], {
    id: 'credentials',
    name: '@deepseek-ai/dsh-credentials-local',
    config: { path: '/home/user/.dsh/.credentials.yaml' },
  })
  assert.deepEqual(patch[1], {
    id: 'llm-pi-ai',
    name: '@deepseek-ai/dsh-llm-pi-ai',
    config: { providers: {} },
  })
  assert.deepEqual(patch[3], {
    insert: [{
      id: 'llm-pi-ai-extra',
      name: '@deepseek-ai/dsh-llm-pi-ai/provider',
      config: { provider: 'custom' },
    }],
  })
})

test('captureModelRows reads only model namespaces and keeps effective values', () => {
  const ctx = {
    get(name) {
      if (name === 'configEditor') {
        return {
          entries: () => [
            { options: { id: 'llm-pi-ai', name: '@deepseek-ai/dsh-llm-pi-ai' } },
            { options: { id: 'llm-deepseek', name: '@deepseek-ai/dsh-llm-deepseek-api-key' } },
            { options: { id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model' } },
            { options: { id: 'ui-theme', name: '@deepseek-ai/dsh-client-ui-theme' } },
          ],
        }
      }
      if (name === 'settings') {
        return {
          describe: () => [
            { ns: 'llm-pi-ai', value: { providers: { a: { apiKeyEnv: 'A_KEY' } } } },
            { ns: 'llm-deepseek', value: { apiKeyEnv: 'DEEPSEEK_API_KEY' } },
            { ns: 'agent-default-model', value: { provider: 'p', model: 'm' } },
            { ns: 'ui-theme', value: { preference: 'dark' } },
          ],
        }
      }
      return undefined
    },
  }
  const rows = captureModelRows(ctx)
  assert.deepEqual(rows.map(row => row.id), ['agent-default-model', 'llm-deepseek', 'llm-pi-ai'])
  assert.equal(rows[0].insert, false)
  assert.deepEqual(rows[2].value, { providers: { a: { apiKeyEnv: 'A_KEY' } } })
})

test('shared JSON and patch can be written and read back; home patch link is a symlink', () => {
  const directory = temporaryDirectory()
  try {
    const data = {
      version: 1,
      defaultHome: '/home/user/.dsh',
      credentialsPath: '/home/user/.dsh/.credentials.yaml',
      credentialsRowName: '@deepseek-ai/dsh-credentials-local',
      rows: [{ id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', insert: false, value: { provider: 'p', model: 'm' } }],
      updatedAt: new Date().toISOString(),
    }
    writeSharedModels(directory, data)
    writeSharedPatch(directory, data)
    const read = readSharedModels(directory)
    assert.equal(read.defaultHome, data.defaultHome)
    assert.equal(read.credentialsPath, data.credentialsPath)
    assert.deepEqual(read.rows, data.rows)
    const home = join(directory, 'profiles', 'work')
    assert.equal(linkProfileHomePatch(home, sharedPatchPath(directory)), true)
    assert.equal(lstatSync(join(home, 'cordis.patch.yml')).isSymbolicLink(), true)
    assert.equal(realpathSync(join(home, 'cordis.patch.yml')), realpathSync(sharedPatchPath(directory)))
    assert.equal(linkProfileHomePatch(home, sharedPatchPath(directory)), true)
    writeFileSync(join(home, 'other.txt'), 'x')
    assert.equal(existsSync(join(home, 'cordis.patch.yml')), true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('detaching a managed home patch preserves the current shared values as a local file', () => {
  const directory = temporaryDirectory()
  try {
    const data = {
      version: 1,
      defaultHome: '/home/user/.dsh',
      credentialsPath: '/home/user/.dsh/.credentials.yaml',
      credentialsRowName: '@deepseek-ai/dsh-credentials-local',
      rows: [{ id: 'agent-default-model', name: '@deepseek-ai/dsh-agent-default-model', insert: false, value: { provider: 'p', model: 'm' } }],
      updatedAt: new Date().toISOString(),
    }
    writeSharedPatch(directory, data)
    const home = join(directory, 'profiles', 'work')
    assert.equal(linkProfileHomePatch(home, sharedPatchPath(directory)), true)
    assert.equal(detachProfileHomePatch(home, sharedPatchPath(directory)), true)
    assert.equal(lstatSync(join(home, 'cordis.patch.yml')).isSymbolicLink(), false)
    assert.match(readFileSync(join(home, 'cordis.patch.yml'), 'utf8'), /agent-default-model/u)
    assert.equal(detachProfileHomePatch(home, sharedPatchPath(directory)), false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
