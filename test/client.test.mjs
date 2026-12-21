import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'bun:test'
import { pathToFileURL } from 'node:url'

const packageDir = join(import.meta.dirname, '..')

test('client module registers a localized Profiles settings section', async () => {
  let loaded
  globalThis.window = {
    __ModuleLoader__: {
      load(definition) {
        loaded = definition
      },
    },
  }
  await import(pathToFileURL(join(packageDir, 'client.js')).href)
  assert.equal(loaded.id, '@local/profile-switcher')
  assert.equal(typeof loaded.factory, 'function')

  const reactStub = {
    createElement() { return null },
    Fragment: Symbol('Fragment'),
    useState() { return [null, () => {}] },
    useEffect() {},
    useCallback(fn) { return fn },
    useRef(value) { return { current: value } },
  }
  const plugin = loaded.factory((name) => {
    assert.equal(name, 'react')
    return reactStub
  })
  assert.deepEqual(plugin.inject, ['slots', 'locale', 'connection'])
  assert.equal(typeof plugin.apply, 'function')

  let dictionary
  let registered
  let brand
  let injected
  let activeLocale = 'zh'
  const ctx = {
    effect(callback) { callback() },
    locale: {
      register(namespace, dictionaries) {
        dictionary = { namespace, dictionaries }
        return () => {}
      },
      bind(namespace) {
        return (key, params) => {
          let template = dictionary.dictionaries[activeLocale]?.[key] ?? key
          if (params) {
            template = template.replace(/\{(\w+)\}/gu, (match, name) => (name in params ? String(params[name]) : match))
          }
          return template
        }
      },
    },
    slots: {
      inject(slotName, callback) {
        assert.ok(slotName === 'settings.section' || slotName === 'sidebar.brand.name')
        return callback()
      },
      register(options, component) {
        if (options.name === 'sidebar.brand.name') brand = { options, component }
        else registered = { options, component }
        return () => {}
      },
    },
    connection: {
      rpc: {
        call: async () => ({ ok: true, value: { current: { name: 'work', label: 'Work' } } }),
      },
    },
  }
  plugin.apply(ctx)
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(dictionary.namespace, 'profileSwitcher')
  assert.deepEqual(Object.keys(dictionary.dictionaries).sort(), ['en', 'zh'])
  assert.deepEqual(Object.keys(dictionary.dictionaries.en).sort(), Object.keys(dictionary.dictionaries.zh).sort())
  for (const [locale, values] of Object.entries(dictionary.dictionaries)) {
    for (const [key, value] of Object.entries(values)) {
      assert.equal(typeof value, 'string', `${locale}.${key}`)
      assert.notEqual(value, '', `${locale}.${key}`)
    }
  }
  assert.equal(registered.options.name, 'settings.section')
  assert.equal(registered.options.id, 'profiles')
  assert.equal(registered.options.order, 30)
  assert.equal(registered.options.locale, 'profileSwitcher')
  assert.equal(typeof registered.options.label, 'function')
  assert.equal(registered.options.label(), '分身管理')
  activeLocale = 'en'
  assert.equal(registered.options.label(), 'Instances')
  injected = registered.options.inject()
  assert.equal(typeof injected.api.list, 'function')
  assert.equal(typeof injected.api.create, 'function')
  assert.equal(typeof injected.api.switch, 'function')
  assert.equal(typeof injected.api.open, 'function')
  assert.equal(typeof injected.api.launch, 'function')
  assert.equal(typeof injected.api.setSharing, 'function')
  assert.equal(typeof injected.api.stop, 'function')
  assert.equal(brand.options.priority, -1)
  assert.equal(brand.options.inject().label, 'Work')
  assert.equal(typeof registered.component, 'function')

  const source = readFileSync(join(packageDir, 'client.js'), 'utf8')
  for (const match of source.matchAll(/\bt\('([^']+)'/gu)) {
    const key = match[1]
    if (key.includes('${')) continue
    assert.ok(key in dictionary.dictionaries.en, `missing client key: ${key}`)
    assert.ok(key in dictionary.dictionaries.zh, `missing client zh key: ${key}`)
  }

  delete globalThis.window
})

test('bundle metadata exists in English and Chinese', () => {
  const en = JSON.parse(readFileSync(join(packageDir, 'locale', 'en.json'), 'utf8'))
  const zh = JSON.parse(readFileSync(join(packageDir, 'locale', 'zh.json'), 'utf8'))
  assert.ok(en.meta.title && en.meta.description)
  assert.ok(zh.meta.title && zh.meta.description)
})
