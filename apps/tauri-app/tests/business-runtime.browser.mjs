import assert from 'node:assert/strict'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } })
  page.setDefaultTimeout(12000)
  const errors = []
  page.on('pageerror', error => errors.push(error.stack || error.message))
  const fixture = await mkdtemp(path.join(tmpdir(), 'business-runtime-browser-'))
  async function state() {
    return page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      return { data: s.rawJson.definitions.find(f => f.type === 'pinmap').content, drafts: s.fieldDrafts.size, error: s.draftError, revision: s.dataRevision }
    })
  }
  try {
    await cp(process.env.PROJECT_FIXTURE || '/Users/zhouenbo/Desktop/93k', fixture, { recursive: true })
    await writeFile(path.join(fixture, 'DefFiles', 'pinmap.json'), JSON.stringify({
      DefFileType: 'pinmap',
      individualPins: [{ id: 'a', pinName: 'A0', comment: '', voltage: 1 }, { id: 'b', pinName: 'B0', comment: '', voltage: 2 }],
      pinGroups: [],
    }))
    await page.goto(process.env.WORKBENCH_URL || 'http://127.0.0.1:9530')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /选择.*工程目录/ }).click()
    await (await chooser).setFiles(fixture)
    await page.locator('.workbench-shell').waitFor()
    await page.locator('.ate-workbench-tree').getByText('pinmap', { exact: true }).click()
    const editor = page.locator('.pin-table-editor:visible')
    const cell = n => editor.getByRole('button', { name: `编辑 Pin Name ${n}`, exact: true })
    const input = n => editor.getByRole('textbox', { name: `Pin Name ${n}`, exact: true })
    await cell(1).click()
    await input(1).fill('cancelled')
    assert.equal((await state()).drafts, 1)
    await page.keyboard.press('Escape')
    assert.equal((await state()).drafts, 0)
    assert.equal((await state()).data.individualPins[0].pinName, 'A0')

    // Saving while focused flushes immediately, independently of blur or native IO.
    await cell(1).click()
    await input(1).fill('saved-focused')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      await useTpStore().saveFile()
    })
    assert.equal((await state()).data.individualPins[0].pinName, 'saved-focused')
    assert.equal((await state()).drafts, 0)
    await page.keyboard.press('Escape')
    await cell(1).waitFor()
    assert.equal(await cell(1).textContent().then(s => s.trim()), 'saved-focused')

    // External same-field writes retain the user's draft and block close.
    await cell(1).click()
    await input(1).fill('my-draft')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      const t = s.activeTab
      s.updateItemField([...t.dataPath, 'individualPins', 0], 'pinName', 'external', 'redis')
    })
    await page.keyboard.press('Enter')
    assert.equal((await state()).data.individualPins[0].pinName, 'external')
    assert.equal((await state()).drafts, 1)
    assert.match((await state()).error, /其他编辑/)
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      if (s.closeTab(s.activeTabId) !== false)
        throw new Error('conflicted tab closed')
    })
    await page.keyboard.press('Escape')
    assert.equal((await state()).drafts, 0)

    // Delayed editing resolves the entity after an earlier row disappears.
    await cell(2).click()
    await input(2).fill('B-after-shift')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      const t = s.activeTab
      const d = s.getItemData(t.dataPath)
      s.updateItemField(t.dataPath, 'individualPins', [d.individualPins[1]], 'redis')
      if (!s.flushDrafts(t.id))
        throw new Error(s.draftError)
    })
    assert.equal((await state()).data.individualPins[0].id, 'b')
    assert.equal((await state()).data.individualPins[0].pinName, 'B-after-shift')
    await page.keyboard.press('Escape')
    await cell(1).waitFor()
    assert.equal(await cell(1).textContent().then(s => s.trim()), 'B-after-shift')

    // Invalid inspector input survives inspector destruction and is recoverable.
    await cell(1).click()
    await page.keyboard.press('Escape')
    const inspectorInput = page.locator('.pin-row-inspector').getByPlaceholder('输入 Pin Name', { exact: true })
    await inspectorInput.fill('')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      if (s.flushDrafts())
        throw new Error('invalid draft accepted')
    })
    assert.match((await state()).error, /不能为空/)
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const { useWorkbenchTabStateStore } = await import('/src/store/modules/workbenchTabState/index.ts')
      const s = useTpStore()
      useWorkbenchTabStateStore().setViewMode(s.activeTabId, 'invalid-mode')
    })
    await editor.waitFor()
    await inspectorInput.waitFor()
    await page.getByRole('button', { name: '取消草稿', exact: true }).click()
    assert.equal((await state()).drafts, 0)

    const numeric = page.locator('.pin-row-inspector .n-input-number input')
    await numeric.fill('')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      if (s.flushDrafts())
        throw new Error('empty numeric draft accepted')
    })
    assert.equal((await state()).drafts, 1)
    assert.match((await state()).error, /有效的 voltage/)
    await page.getByRole('button', { name: '取消草稿', exact: true }).click()

    // A pending old-session input must not write into a replacement with identical paths.
    await inspectorInput.fill('old-session')
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const s = useTpStore()
      const next = structuredClone(s.rawJson)
      next.definitions.find(f => f.type === 'pinmap').content.individualPins[0].pinName = 'replacement'
      await s.loadFile('/tmp/replacement.json', JSON.stringify(next))
    })
    await page.waitForTimeout(250)
    assert.equal((await state()).drafts, 0)
    assert.equal((await state()).data.individualPins[0].pinName, 'replacement')
    // A timed-out loader must start a fresh request when its boundary retries.
    await page.clock.install()
    await page.evaluate(async () => {
      const { createApp, defineComponent, h } = await import('/node_modules/.vite/deps/vue.js')
      const { loadBusinessComponent } = await import('/src/views/workbench/config/business/asyncComponent.ts')
      const { default: Boundary } = await import('/src/views/workbench/components/basic/ComponentErrorBoundary/index.vue')
      let loads = 0
      const Async = loadBusinessComponent(() => ++loads === 1 ? new Promise(() => {}) : Promise.resolve({ __esModule: true, default: defineComponent({ render: () => h('span', 'async retry succeeded') }) }))
      const host = document.createElement('div')
      host.id = 'async-retry-test'
      Object.assign(host.style, { position: 'fixed', inset: '0', zIndex: '9999', background: 'white' })
      document.body.append(host)
      createApp({ render: () => h(Boundary, {}, { default: () => h(Async) }) }).mount(host)
    })
    await page.clock.runFor(15010)
    const asyncHost = page.locator('#async-retry-test')
    try {
      await asyncHost.getByRole('button', { name: '重试加载', exact: true }).click()
    }
    catch (error) {
      console.error(await asyncHost.innerHTML(), errors)
      throw error
    }
    await asyncHost.getByText('async retry succeeded', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.warn('business runtime browser: focused save, conflict, entity shift, inspector recovery, mode fallback, numeric validation, session replacement and async timeout retry passed')
  }
  finally {
    await browser.close()
    await rm(fixture, { recursive: true, force: true })
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
