/* eslint-disable test/no-import-node-test -- Node 内置测试运行器。 */
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild')
const appRoot = fileURLToPath(new URL('../', import.meta.url))
const temporary = await mkdtemp(path.join(tmpdir(), 'business-runtime-test-'))
after(() => rm(temporary, { recursive: true, force: true }))
const result = await build({
  stdin: {
    contents: `export * from './src/views/workbench/config/business/runtime.ts';
      export * from './src/views/workbench/components/business/pin-map/pin-model.ts';`,
    resolveDir: appRoot,
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
})
const bundle = path.join(temporary, 'runtime.mjs')
await writeFile(bundle, result.outputFiles[0].text)
const { mergeBusinessConfigs, resolveViewMode, evaluateBusiness, resolveBusinessProps, readPinRows, createPinDraft } = await import(pathToFileURL(bundle).href)
const config = () => ({ main: { component: {}, modes: [{ key: 'table' }, { key: 'list' }], defaultMode: 'table' } })

it('uses one valid mode fallback for missing and obsolete saved modes', () => {
  assert.equal(resolveViewMode(config().main, 'list'), 'list')
  assert.equal(resolveViewMode(config().main, 'obsolete'), 'table')
  assert.equal(resolveViewMode({ ...config().main, defaultMode: 'obsolete' }), 'table')
  assert.equal(resolveViewMode(), '')
})

it('rejects invalid registry semantics and framework prop overrides', () => {
  assert.throws(() => mergeBusinessConfigs({ Pin: config() }, { Pin: config() }), /重复业务/)
  assert.throws(() => mergeBusinessConfigs({ Pin: { main: { component: {}, defaultMode: 'missing' } } }), /defaultMode/)
  assert.throws(() => mergeBusinessConfigs({ Pin: { main: { component: {}, modes: [{ key: 'x' }, { key: 'x' }] } } }), /重复模式/)
  assert.throws(() => mergeBusinessConfigs({ Pin: { ...config(), inspectorTabs: [{ id: 'x' }, { id: 'x' }] } }), /重复右侧/)
  assert.throws(() => mergeBusinessConfigs({ Pin: { main: { component: {}, props: { data: {} } } } }), /保留参数/)
  assert.throws(() => resolveBusinessProps({ resolveProps: () => ({ selection: 'override' }) }, {}), /保留参数/)
})

it('isolates callback exceptions with business, tab, session and phase diagnostics', () => {
  const oldError = console.error
  console.error = () => {}
  try {
    const result = evaluateBusiness({ tab: { id: 'tab-1', componentKey: 'Pin' }, session: 7 }, 'visible', () => {
      throw new Error('bad callback')
    })
    assert.match(result.error, /Pin \/ tab-1 \/ session 7 \/ visible.*bad callback/)
    assert.equal(evaluateBusiness(undefined, 'visible', () => false).value, false)
  }
  finally {
    console.error = oldError
  }
})

it('keeps entity identity through array shifts and component rebuilds without persisting IDs', () => {
  const first = { pinName: 'a' }
  const second = { pinName: 'b' }
  const base = ['pinmap']
  const initial = readPinRows({ individualPins: [first, second] }, base)
  const next = readPinRows({ individualPins: [second] }, base)
  assert.equal(next[0].key, initial[1].key)
  assert.deepEqual(next[0].path, ['pinmap', 'individualPins', 0])
  assert.deepEqual(Object.keys(second), ['pinName'])
  assert.notEqual(readPinRows({ individualPins: [{ pinName: 'b' }] }, base)[0].key, next[0].key)
  const withId = readPinRows({ individualPins: [{ id: 'stable' }] }, base)[0]
  assert.equal(readPinRows({ individualPins: [{ id: 'stable' }] }, base)[0].key, withId.key)
})

it('disambiguates duplicate IDs and resolves a draft against current entity position', () => {
  let data = { individualPins: [{ id: 'same', pinName: 'a' }, { id: 'same', pinName: 'b' }] }
  const rows = readPinRows(data, ['pinmap'])
  assert.notEqual(rows[0].key, rows[1].key)
  const ctx = { tab: { id: 'pin-tab' }, session: 1, dataPath: ['pinmap'] }
  const draft = createPinDraft(ctx, rows[1], { key: 'pinName', type: 'string' }, 'changed', () => data)
  data = { individualPins: [data.individualPins[1]] }
  assert.equal(readPinRows(data, ['pinmap'])[0].key, rows[1].key)
  assert.deepEqual(draft.resolvePath(), ['pinmap', 'individualPins', 0])
  data = { individualPins: [] }
  assert.equal(draft.resolvePath(), undefined)
})

it('keeps the original identity when a duplicate business ID arrives later', () => {
  const original = { id: 'same', pinName: 'original' }
  const initial = readPinRows({ individualPins: [original] }, [])[0]
  const duplicate = { id: 'same', pinName: 'duplicate' }
  const rows = readPinRows({ individualPins: [original, duplicate] }, [])
  assert.equal(rows[0].key, initial.key)
  assert.notEqual(rows[1].key, rows[0].key)
  assert.equal(readPinRows({ individualPins: [duplicate] }, [])[0].key, rows[1].key)
})
