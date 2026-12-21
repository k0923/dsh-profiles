import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'bun:test'
import {
  readSharing,
  setModelsShared,
  sharedModelsEnabled,
  sharingPath,
  updateSharing,
} from '../lib/sharing.js'

function temporaryDirectory() {
  return mkdtempSync(join(tmpdir(), 'dsh-profile-switcher-sharing-'))
}

test('model sharing defaults on and can be disabled without losing the policy file', async () => {
  const directory = temporaryDirectory()
  try {
    assert.equal(readSharing(directory).models, true)
    await setModelsShared(directory, false)
    assert.equal(sharedModelsEnabled(directory), false)
    await setModelsShared(directory, true)
    assert.equal(sharedModelsEnabled(directory), true)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test('legacy plugin sharing fields are ignored and removed when the model policy is saved', async () => {
  const directory = temporaryDirectory()
  try {
    writeFileSync(sharingPath(directory), JSON.stringify({
      version: 1,
      models: true,
      bundles: { '@demo/plugin': { enabled: true } },
      configs: { demo: { name: '@demo/plugin', enabled: true } },
    }))
    assert.deepEqual(Object.keys(readSharing(directory)).sort(), ['models', 'updatedAt', 'version'])
    await updateSharing(directory, (policy) => { policy.models = false })
    const saved = JSON.parse(readFileSync(sharingPath(directory), 'utf8'))
    assert.equal(saved.models, false)
    assert.equal('bundles' in saved, false)
    assert.equal('configs' in saved, false)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
