import assert from 'node:assert/strict'
import { cp, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const fixture = await mkdtemp(path.join(tmpdir(), 'pin-table-browser-'))
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1900, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  const editor = page.locator('.pin-table-editor:visible')

  // Check multiple rows, including their borders. X-only checks miss fixed td cells
  // growing taller than the absolutely positioned virtual cells beside them.
  async function checkGeometry(label) {
    await page.waitForTimeout(250)
    const geometry = await editor.evaluate((element) => {
      const table = element.querySelector('.n-data-table')
      let instance = table.__vueParentComponent
      while (instance && instance.type.name !== 'DataTable') instance = instance.parent
      const rect = (node) => {
        const b = node.getBoundingClientRect()
        return { x: b.x, y: b.y, w: b.width, h: b.height }
      }
      const rows = [...element.querySelectorAll('.n-data-table-tr')].filter(row => row.querySelector('.pin-cell, input'))
      return {
        columns: instance.props.columns.map(column => ({ key: column.key, fixed: column.fixed })),
        head: [...element.querySelectorAll('.n-data-table-th')].map(cell => ({ key: cell.dataset.colKey, ...rect(cell) })),
        rows: rows.map(row => ({ ...rect(row), cells: [...row.querySelectorAll('[data-col-key]')].map(cell => ({ key: cell.dataset.colKey, ...rect(cell) })) })),
        count: element.querySelectorAll('.pin-cell').length,
      }
    })
    for (const column of geometry.columns)
      assert.ok(!column.fixed || ['left', 'right'].includes(column.fixed), `${label}: invalid fixed value ${JSON.stringify(column)}`)
    if (geometry.columns.length > 20)
      assert.ok(geometry.rows[0]?.cells.length < geometry.columns.length, `${label}: columns must be virtualized`)
    assert.ok(geometry.rows.length > 0, `${label}: missing rows`)
    assert.ok(geometry.count < 1500, `${label}: rows must be virtualized`)
    for (const [index, row] of geometry.rows.entries()) {
      for (const cell of row.cells) {
        const head = geometry.head.find(h => h.key === cell.key)
        assert.ok(head, `${label}: missing header ${cell.key}`)
        assert.ok(Math.abs(head.x - cell.x) < 1 && Math.abs(head.w - cell.w) < 1, `${label}: column mismatch ${JSON.stringify({ head, cell })}`)
        assert.ok(Math.abs(row.y - cell.y) < 1 && Math.abs(row.h - cell.h) < 1, `${label}: row mismatch ${JSON.stringify({ row: { y: row.y, h: row.h }, cell })}`)
      }
      if (index)
        assert.ok(Math.abs(row.y - geometry.rows[index - 1].y - geometry.rows[index - 1].h) < 1, `${label}: overlapping or gapped rows`)
    }
    console.warn(`geometry passed: ${label} (${geometry.rows.length} rows)`)
  }

  async function scrollTable(left = 0, top = 0) {
    await editor.locator('.v-vl').evaluate((element, position) => element.scrollTo(position), { left, top })
  }

  async function checkHeight(label) {
    const heights = await editor.evaluate((editor) => {
      const elements = [editor, editor.closest('.dock-content'), editor.closest('.dock-content__body')]
      return elements.map(element => ({ class: element.className, height: element.clientHeight, scroll: element.scrollHeight }))
    })
    for (const element of heights)
      assert.ok(element.scroll <= element.height + 1, `${label}: outer scrollbar ${JSON.stringify(element)}`)
  }

  try {
    await cp(process.env.PROJECT_FIXTURE || '/Users/zhouenbo/Desktop/93k', fixture, { recursive: true })
    await writeFile(path.join(fixture, 'DefFiles', 'pinmap.json'), JSON.stringify({
      DefFileType: 'pinmap',
      individualPins: Array.from({ length: 2000 }, (_, i) => ({ id: `pin-${i}`, pinName: `PIN_${i}`, type: 'Input', comment: i === 0 ? 'long value '.repeat(100) : 'test' })),
      pinGroups: [],
    }))
    await page.goto(process.env.WORKBENCH_URL || 'http://127.0.0.1:9530')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: /选择.*工程目录/ }).click()
    await (await chooser).setFiles(fixture)
    await page.locator('.workbench-shell').waitFor()
    await page.locator('.ate-workbench-tree').getByText('pinmap', { exact: true }).click()
    await editor.locator('.v-vl').waitFor()
    for (const width of [1900, 1100, 1900, 1000, 1600]) {
      await page.setViewportSize({ width, height: 1000 })
      await checkGeometry(`resize ${width}`)
    }

    await page.setViewportSize({ width: 1100, height: 800 })
    await editor.getByRole('button', { name: '编辑 Pin Name 1', exact: true }).click()
    const input = editor.getByRole('textbox', { name: 'Pin Name 1', exact: true })
    await checkGeometry('editing')
    await input.fill('')
    await input.press('Enter')
    await page.getByRole('alert').filter({ hasText: 'Pin Name 不能为空' }).waitFor()
    await checkGeometry('invalid editor')
    await input.fill('edited-pin')
    await input.press('Enter')
    assert.equal(await editor.getByRole('button', { name: '编辑 Pin Name 1', exact: true }).textContent().then(text => text.trim()), 'edited-pin')
    await checkGeometry('committed editor')

    // Add 26 scalar custom fields: 30 business columns plus the three utility columns.
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const store = useTpStore()
      const index = store.rawJson.definitions.findIndex(file => file.type === 'pinmap')
      const pins = store.rawJson.definitions[index].content.individualPins
      store.applyChanges([{ dataPath: ['definitions', index, 'content'], field: 'individualPins', value: pins.map(pin => ({ ...pin, ...Object.fromEntries(Array.from({ length: 26 }, (_, i) => [`extra${i}`, `value-${i}`])) })) }])
    })
    await checkGeometry('2000 x 30 start')
    for (const left of [2500, 99999, 0]) {
      await scrollTable(left)
      await checkGeometry(`2000 x 30 horizontal ${left}`)
    }
    await scrollTable(99999, 999999)
    await checkGeometry('2000 x 30 bottom right')
    await editor.getByRole('button', { name: '编辑 extra25 2000', exact: true }).waitFor()
    await scrollTable()

    // Exercise the settings UI for hiding a column and changing its fixed side.
    await editor.getByRole('button', { name: '列设置', exact: true }).click()
    const settings = page.locator('.n-popover').filter({ has: page.getByRole('checkbox', { name: 'Group Name', exact: true }) })
    await settings.getByRole('checkbox', { name: 'Group Name', exact: true }).click()
    await checkGeometry('hide Group Name')
    await settings.getByRole('checkbox', { name: 'Group Name', exact: true }).click()
    const commentSetting = settings.locator('.h-36px').filter({ has: page.getByRole('checkbox', { name: 'Comment', exact: true }) })
    await commentSetting.getByRole('button').click()
    await checkGeometry('Comment fixed left')
    await commentSetting.getByRole('button').click()
    await checkGeometry('Comment fixed right')
    await commentSetting.getByRole('button').click()
    await editor.getByRole('heading', { name: 'PIN TABLE' }).click()

    // Deterministic settings-model changes also cover unusual fixed combinations
    // and reordered business columns without relying on draggable animation timing.
    for (const variant of ['left-only', 'right-only', 'none', 'mixed', 'restore']) {
      await editor.evaluate((element, variant) => {
        let instance = element.__vueParentComponent
        while (instance && instance.type.name !== 'PinTableEditor') instance = instance.parent
        const checks = instance.setupState.columnChecks
        for (const column of checks) {
          column.fixed = 'unFixed'
          if (variant === 'left-only' && column.key === 'comment')
            column.fixed = 'left'
          if (variant === 'right-only' && column.key === 'groupName')
            column.fixed = 'right'
          if (variant === 'mixed' && ['comment', 'extra2'].includes(column.key))
            column.fixed = 'left'
          if (variant === 'mixed' && ['groupName', 'extra0'].includes(column.key))
            column.fixed = 'right'
          if (variant === 'restore' && ['__selection__', 'number'].includes(column.key))
            column.fixed = 'left'
          if (variant === 'restore' && column.key === 'operate')
            column.fixed = 'right'
        }
        if (variant === 'mixed') {
          const moved = checks.splice(checks.findIndex(column => column.key === 'extra3'), 1)[0]
          checks.splice(2, 0, moved)
        }
      }, variant)
      if (variant === 'none') {
        assert.ok(await editor.evaluate((element) => {
          let instance = element.__vueParentComponent
          while (instance && instance.type.name !== 'PinTableEditor') instance = instance.parent
          instance.setupState.reloadColumns()
          return instance.setupState.columnChecks.every(column => column.fixed === 'unFixed')
        }), 'reloading columns must preserve explicit unfix')
      }
      for (const left of [0, 99999]) {
        await scrollTable(left)
        await checkGeometry(`column settings ${variant} ${left}`)
      }
    }
    await scrollTable()

    for (const mode of ['content', 'wrapper']) {
      for (const font of [10, 14, 16]) {
        await page.evaluate(async ({ mode, font }) => {
          const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
          const theme = useThemeStore()
          theme.layout.scrollMode = mode
          theme.setFontSize(font)
        }, { mode, font })
        await page.setViewportSize({ width: 1100, height: 500 })
        await checkGeometry(`${mode}, font ${font}`)
        await checkHeight(mode)
      }
    }
    for (const zoom of [0.8, 1.2, 1]) {
      await page.evaluate(async (zoom) => {
        const { useWorkbenchLayoutStore } = await import('/src/store/modules/workbenchLayout/index.ts')
        const layout = useWorkbenchLayoutStore()
        layout.setZoomLevel(zoom)
        layout.setSidebarVisible(zoom === 1)
        layout.setSecondarySidebarVisible(zoom !== 1.2)
        layout.setBottomPanelVisible(zoom === 0.8)
      }, zoom)
      await page.setViewportSize({ width: 1600, height: 1000 })
      await checkGeometry(`zoom ${zoom}, panels`)
      await checkHeight(`zoom ${zoom}`)
    }
    // Select a row without editing, then use real confirmation popovers.
    await scrollTable()
    await editor.locator('.v-vl [data-col-key="number"]').nth(1).click()
    await page.locator('.pin-row-inspector').getByPlaceholder('输入 Pin Name', { exact: true }).waitFor()
    assert.equal(await page.locator('.pin-row-inspector').getByPlaceholder('输入 Pin Name', { exact: true }).inputValue(), 'PIN_1')
    await editor.locator('.v-vl [role="checkbox"]').first().click()
    await editor.getByRole('button', { name: '批量删除', exact: true }).click()
    await page.locator('.n-popconfirm__action button').last().click()
    await editor.getByRole('button', { name: '编辑 Pin Name 1', exact: true }).waitFor()
    assert.equal(await editor.getByRole('button', { name: '编辑 Pin Name 1', exact: true }).textContent().then(text => text.trim()), 'PIN_1')
    await editor.getByRole('button', { name: '删除', exact: true }).first().click()
    await page.locator('.n-popconfirm__action button').last().click()
    await checkGeometry('after batch and single delete')
    assert.equal(await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      return useTpStore().rawJson.definitions.find(file => file.type === 'pinmap').content.individualPins.length
    }), 1998)

    // Split the real Dockview group and drag its divider in both directions.
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      useTpStore().openSettingsTab()
    })
    await page.locator('.workbench-dock-tab').filter({ hasText: 'pinmap' }).click({ button: 'right' })
    await page.getByText('向下分屏', { exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll('.workbench-dockview .groupview').length === 2)
    await checkGeometry('Dockview split')
    await checkHeight('Dockview split')
    const sash = page.locator('.workbench-dockview .vertical > .sash-container > .sash').first()
    const divider = await sash.boundingBox()
    assert.ok(divider, 'missing split divider')
    for (const delta of [-100, 100]) {
      const box = await sash.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + delta, { steps: 8 })
      await page.mouse.up()
      await checkGeometry(`split drag ${delta}`)
      await checkHeight(`split drag ${delta}`)
    }
    await editor.screenshot({ path: '/tmp/pin-table-fixed.png' })
    assert.deepEqual(errors, [])
    console.warn('PinTable browser regression passed')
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
