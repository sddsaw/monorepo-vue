/* eslint-disable test/no-import-node-test -- 使用项目现有的 Node 内置测试运行器。 */
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { after, beforeEach, it } from 'node:test'
import { fileURLToPath, pathToFileURL } from 'node:url'

const require = createRequire(import.meta.url)
const { build } = createRequire(require.resolve('vite/package.json'))('esbuild')
const appRoot = fileURLToPath(new URL('../', import.meta.url))
const temporary = await mkdtemp(path.join(tmpdir(), 'workbench-tabs-test-'))
after(() => rm(temporary, { recursive: true, force: true }))
const mocks = {
  '@tauri-apps/api/core': 'export const invoke = (...args) => globalThis.tpInvoke(...args)',
  '@tauri-apps/plugin-dialog': 'export const open = async () => null',
  '@/plugins/tauri': 'export const isTauri = () => globalThis.tpNative',
  '@/core/adapterManager': 'export const resolveAdapter = () => ({ buildTree: () => [] })',
}
const result = await build({
  stdin: {
    contents: `export * from './src/store/modules/tp/index.ts'; export { createPinia } from 'pinia';`,
    resolveDir: appRoot,
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  write: false,
  plugins: [{
    name: 'workbench-platform-fixture',
    setup(builder) {
      builder.onResolve({ filter: /^@/ }, ({ path: name }) => {
        if (name in mocks)
          return { path: name, namespace: 'fixture' }
        if (name === '@/enum')
          return { path: path.join(appRoot, 'src/enum/index.ts') }
      })
      builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path: name }) => ({ contents: mocks[name] }))
    },
  }],
})
const bundle = path.join(temporary, 'tabs.mjs')
await writeFile(bundle, result.outputFiles[0].text)
const { useTpStore, createPinia } = await import(pathToFileURL(bundle).href)

let store
beforeEach(() => {
  globalThis.tpNative = true
  globalThis.tpInvoke = async () => {}
  globalThis.window = { $message: { warning() {}, error() {} } }
  globalThis.localStorage = { getItem: () => null }
  store = useTpStore(createPinia())
  store.rawJson = { items: [{ name: 'left', pin: { type: 'input' } }, { name: 'right' }] }
  store.tabs = [
    { id: 'left', label: 'left', dataPath: ['items', 0], componentKey: 'Continuity' },
    { id: 'right', label: 'right', dataPath: ['items', 1], componentKey: 'Continuity' },
  ]
  store.setActiveTab('right')
  store.filePath = '/workspace/test.json'
})

it('editing an inactive split marks the edited tab and preserves the other item', () => {
  store.updateItemField(['items', 0], 'name', 'changed')
  assert.equal(store.tabs[0].isDirty, true)
  assert.equal(Boolean(store.tabs[1].isDirty), false)
  assert.equal(store.rawJson.items[0].name, 'changed')
  assert.equal(store.rawJson.items[1].name, 'right')
  assert.equal(store.activeTabId, 'right')
  assert.equal(store.fileDirty, true)
})

it('editing a nested table field marks its containing tab', () => {
  store.updateItemField(['items', 0, 'pin'], 'type', 'output')
  assert.equal(store.tabs[0].isDirty, true)
  assert.equal(Boolean(store.tabs[1].isDirty), false)
})

it('marks all containing views without marking settings', () => {
  store.tabs.push(
    { id: 'summary', label: 'summary', dataPath: ['items'], componentKey: 'SuiteSummary' },
    { id: 'settings', label: 'settings', dataPath: [], componentKey: 'SettingsView' },
  )
  store.updateItemField(['items', 0], 'name', 'changed')
  assert.deepEqual(store.tabs.map(tab => Boolean(tab.isDirty)), [true, false, true, false])
})

it('external updates do not mark user edits', () => {
  store.updateItemField(['items', 0], 'name', 'external', 'redis')
  assert.equal(store.rawJson.items[0].name, 'external')
  assert.equal(store.isDirty, false)
})

it('keeps the indicator when editing back to the original value or switching tabs', () => {
  store.updateItemField(['items', 0], 'name', 'changed')
  store.updateItemField(['items', 0], 'name', 'left')
  store.setActiveTab('left')
  store.setActiveTab('right')
  assert.equal(store.tabs[0].isDirty, true)
})

it('restores the indicator after closing and reopening an unsaved tab', () => {
  store.updateItemField(['items', 0], 'name', 'changed')
  store.closeTab('left')
  store.openTab({ id: 'left', label: 'left', nodeType: 'file', dataPath: ['items', 0], componentKey: 'Continuity' })
  assert.equal(store.tabs.find(tab => tab.id === 'left').isDirty, true)
  assert.equal(store.fileDirty, true)
})

it('marks descendant views when their containing data is replaced', () => {
  store.updateItemField([], 'items', [{ name: 'new left' }, { name: 'new right' }])
  assert.deepEqual(store.tabs.map(tab => tab.isDirty), [true, true])
})

it('clears saved changes only after a successful native write', async () => {
  store.updateItemField(['items', 0], 'name', 'changed')
  let finishWrite
  globalThis.tpInvoke = async (command, { path, content }) => {
    assert.equal(command, 'save_file_content')
    assert.equal(path, '/workspace/test.json')
    assert.equal(JSON.parse(content).items[0].name, 'changed')
    await new Promise(resolve => finishWrite = resolve)
  }
  const save = store.saveFile()
  await Promise.resolve()
  assert.equal(store.tabs[0].isDirty, true)
  finishWrite()
  assert.equal(await save, true)
  assert.equal(store.isDirty, false)
  assert.deepEqual(store.tabs.map(tab => tab.isDirty), [false, false])
})

it('preserves indicators after a write failure and supports retry', async () => {
  store.updateItemField(['items', 0], 'name', 'changed')
  globalThis.tpInvoke = async () => {
    throw new Error('disk full')
  }
  assert.equal(await store.saveFile(), false)
  assert.equal(store.tabs[0].isDirty, true)
  assert.equal(store.fileDirty, true)
  globalThis.tpInvoke = async () => {}
  assert.equal(await store.saveFile(), true)
  assert.equal(store.isDirty, false)
})

it('retains edits made during a pending save, including edits to the same field', async () => {
  store.updateItemField(['items', 0], 'name', 'snapshot')
  store.updateItemField(['items', 1], 'name', 'saved right')
  let finishWrite
  globalThis.tpInvoke = () => new Promise(resolve => finishWrite = resolve)
  const save = store.saveFile()
  await Promise.resolve()
  store.updateItemField(['items', 0], 'name', 'newer left')
  finishWrite()
  await save
  assert.deepEqual(store.tabs.map(tab => tab.isDirty), [true, false])
  assert.equal(store.fileDirty, true)
})

it('serializes repeated saves so the latest contents are written last', async () => {
  const writes = []
  let finishWrite
  globalThis.tpInvoke = async (_command, { content }) => {
    writes.push(JSON.parse(content).items[0].name)
    if (writes.length === 1)
      await new Promise(resolve => finishWrite = resolve)
  }
  store.updateItemField(['items', 0], 'name', 'first')
  const first = store.saveFile()
  await Promise.resolve()
  store.updateItemField(['items', 0], 'name', 'second')
  const second = store.saveFile()
  assert.deepEqual(writes, ['first'])
  finishWrite()
  await Promise.all([first, second])
  assert.deepEqual(writes, ['first', 'second'])
  assert.equal(store.isDirty, false)
})

it('does not clear the new session when an older save completes', async () => {
  store.updateItemField(['items', 0], 'name', 'old')
  let finishWrite
  globalThis.tpInvoke = () => new Promise(resolve => finishWrite = resolve)
  const save = store.saveFile()
  await Promise.resolve()
  await store.loadFile('/workspace/test.json', JSON.stringify({ items: [{ name: 'new session' }] }))
  store.openTab({ id: 'left', label: 'left', nodeType: 'file', dataPath: ['items', 0], componentKey: 'Continuity' })
  store.updateItemField(['items', 0], 'name', 'new edit')
  finishWrite()
  await save
  assert.equal(store.tabs[0].isDirty, true)
  assert.equal(store.fileDirty, true)
})

it('does not pretend browser-only saving has written the native file', async () => {
  globalThis.tpNative = false
  store.updateItemField(['items', 0], 'name', 'changed')
  assert.equal(await store.saveFile(), false)
  assert.equal(store.tabs[0].isDirty, true)
})

function stageName(value, options = {}) {
  return store.stageDraft({
    id: 'left:name',
    tabId: 'left',
    session: store.projectSession,
    resolvePath: () => ['items', 0],
    field: 'name',
    baseValue: store.rawJson.items[0].name,
    value,
    ...options,
  })
}

it('saves a focused pending draft immediately and clears its dirty state', async () => {
  let saved
  globalThis.tpInvoke = async (_, args) => {
    saved = JSON.parse(args.content)
  }
  stageName('typed before debounce')
  assert.equal(store.isDirty, true)
  assert.equal(store.tabs[0].isDirty, true)
  assert.equal(await store.saveFile(), true)
  assert.equal(saved.items[0].name, 'typed before debounce')
  assert.equal(store.fieldDrafts.size, 0)
  assert.equal(store.isDirty, false)
})

it('rejects a conflicting external change without dropping the local draft', async () => {
  stageName('local')
  store.updateItemField(['items', 0], 'name', 'external', 'redis')
  assert.equal(await store.saveFile(), false)
  assert.equal(store.rawJson.items[0].name, 'external')
  assert.equal(store.fieldDrafts.get('left:name').value, 'local')
  assert.equal(store.closeTab('left'), false)
  assert.equal(store.tabs.length, 2)
  store.discardDrafts('left')
  assert.equal(store.fieldDrafts.size, 0)
  assert.equal(store.isDirty, false)
})

it('discards old drafts before replacing project and rejects delayed callbacks from that session', async () => {
  const oldSession = store.projectSession
  stageName('old draft')
  await store.loadFile('/workspace/new.json', JSON.stringify({ items: [{ name: 'new project' }] }))
  assert.equal(store.fieldDrafts.size, 0)
  assert.equal(stageName('delayed old edit', { session: oldSession }), false)
  assert.equal(store.applyChanges([{ dataPath: ['items', 0], field: 'name', value: 'late' }], { session: oldSession }), false)
  assert.equal(store.rawJson.items[0].name, 'new project')
})

it('resolves pending entity paths at commit time after deleting an earlier array row', () => {
  const target = store.rawJson.items[1]
  stageName('right edited', {
    baseValue: target.name,
    resolvePath: () => {
      const index = store.rawJson.items.indexOf(target)
      return index < 0 ? undefined : ['items', index]
    },
  })
  store.updateItemField([], 'items', [target])
  assert.equal(store.flushDrafts(), true)
  assert.equal(store.rawJson.items[0].name, 'right edited')
})

it('rejects deleted entities and validates an entire batch before any write', () => {
  stageName('invalid target', { resolvePath: () => undefined })
  assert.equal(store.flushDrafts(), false)
  assert.equal(store.rawJson.items[0].name, 'left')
  const revision = store.dataRevision
  assert.equal(store.applyChanges([
    { dataPath: ['items', 0], field: 'name', value: 'changed' },
    { dataPath: ['items', 1], field: 'name', value: 'changed', expectedValue: 'outdated' },
  ]), false)
  assert.equal(store.rawJson.items[0].name, 'left')
  assert.equal(store.dataRevision, revision)
})

it('notifies and validates once per batch and flushes valid drafts on tab close', () => {
  let validations = 0
  store.activeAdapter = { validate: () => {
    validations++
    return { valid: true, errors: [] }
  } }
  const revision = store.dataRevision
  store.applyChanges([
    { dataPath: ['items', 0], field: 'name', value: 'one' },
    { dataPath: ['items', 1], field: 'name', value: 'two' },
  ])
  assert.equal(store.dataRevision, revision + 1)
  assert.equal(validations, 1)
  stageName('closed')
  store.closeTab('left')
  assert.equal(store.rawJson.items[0].name, 'closed')
  assert.equal(store.fieldDrafts.size, 0)
  assert.equal(store.fileDirty, true)
})

it('rejects overlapping parent/child and duplicate writes without partial mutation', () => {
  const revision = store.dataRevision
  assert.equal(store.applyChanges([
    { dataPath: ['items', 0], field: 'pin', value: { type: 'new' } },
    { dataPath: ['items', 0, 'pin'], field: 'type', value: 'orphan' },
  ]), false)
  assert.equal(store.rawJson.items[0].pin.type, 'input')
  assert.equal(store.applyChanges([
    { dataPath: ['items', 0], field: 'name', value: 'one' },
    { dataPath: ['items', 0], field: 'name', value: 'two' },
  ]), false)
  assert.equal(store.dataRevision, revision)
})

it('keeps a conflicted tab error while another tab stages, flushes or cancels', () => {
  stageName('mine')
  store.updateItemField(['items', 0], 'name', 'external', 'redis')
  assert.equal(store.flushDrafts('left'), false)
  const conflict = store.getDraftError('left')
  stageName('right draft', { id: 'right-name', tabId: 'right', baseValue: 'right', resolvePath: () => ['items', 1] })
  assert.equal(store.getDraftError('right'), '')
  assert.equal(store.getDraftError('left'), conflict)
  assert.equal(store.flushDrafts('right'), true)
  assert.equal(store.getDraftError('left'), conflict)
  store.discardDrafts('right')
  assert.equal(store.getDraftError('left'), conflict)
  store.discardDrafts('left')
  assert.equal(store.draftError, '')
})

it('explains and retains same-target drafts from different tabs when their batch is rejected', () => {
  stageName('first draft')
  stageName('second draft', { id: 'other-tab-draft', tabId: 'right' })
  assert.equal(store.flushDrafts(), false)
  assert.equal(store.fieldDrafts.size, 2)
  assert.equal(store.rawJson.items[0].name, 'left')
  assert.match(store.getDraftError('left'), /重复或重叠/)
  assert.match(store.getDraftError('right'), /重复或重叠/)
  store.discardDrafts('right')
  assert.equal(store.flushDrafts('left'), true)
  assert.equal(store.rawJson.items[0].name, 'first draft')
})
