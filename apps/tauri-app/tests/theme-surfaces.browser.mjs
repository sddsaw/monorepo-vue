import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { mkdir, readFile } from 'node:fs/promises'

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const presets = Object.fromEntries(await Promise.all(['azir', 'unity'].map(async id => [id, JSON.parse(await readFile(new URL(`../src/theme/preset/${id}.json`, import.meta.url), 'utf8'))])))
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 950 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(process.env.WORKBENCH_URL || 'http://localhost:9530/')
    const chooser = page.waitForEvent('filechooser')
    await page.getByRole('button', { name: 'Open Project', exact: true }).click()
    await (await chooser).setFiles({ name: 'theme-check.prx', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ testSuites: [{ name: 'Theme check', items: [0, 1, 2].map(id => ({ id: String(id), name: ['Continuity', 'Voltage limits', 'Pin configuration'][id], testType: 'Continuity' })) }] })) })
    await page.locator('.workbench-shell').waitFor()
    await page.evaluate(async () => {
      const { useTpStore } = await import('/src/store/modules/tp/index.ts')
      const store = useTpStore()
      for (const node of store.treeData[0].children) store.openTab(node)
    })
    await page.locator('.workbench-dock-tab').nth(2).waitFor()
    await page.mouse.move(1400, 940)
    await mkdir('logs/theme-check', { recursive: true })
    for (const id of ['azir', 'unity']) {
      for (const scheme of ['light', 'dark']) {
        for (const mode of ['chrome', 'button', 'slider']) {
          await page.evaluate(async ({ preset, scheme, mode }) => {
            const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
            const store = useThemeStore()
            store.applyPreset(preset, true)
            store.setThemeScheme(scheme)
            store.tab.mode = mode
            store.watermark.visible = false
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
          }, { preset: presets[id], scheme, mode })
          await page.waitForTimeout(180)
          const colors = await page.locator('.workbench-dockview').evaluate((host) => {
            const color = (selector, property) => getComputedStyle(host.querySelector(selector))[property]
            return {
              panel: color('.dock-content', 'backgroundColor'),
              body: color('.dock-content__body > div', 'backgroundColor'),
              strip: color('.tabs-and-actions-container', 'backgroundColor'),
              active: color('.tab.active-tab .workbench-dock-tab', 'backgroundColor'),
              chrome: color('.tab.active-tab .dock-chrome-background', 'color'),
              inactive: color('.tab:not(.active-tab) .workbench-dock-tab', 'backgroundColor'),
              text: color('.tab.active-tab .workbench-dock-tab', 'color'),
              accent: color('.tab.active-tab .workbench-dock-tab', 'boxShadow'),
              tabBar: getComputedStyle(host).getPropertyValue('--tab-bar-bg-color').trim(),
              tabActive: getComputedStyle(host).getPropertyValue('--tab-active-bg-color').trim(),
            }
          })
          function normalizeColor(value) {
            const match = value.match(/^#([0-9a-f]{6})$/i)
            return match ? `rgb(${[0, 2, 4].map(index => Number.parseInt(match[1].slice(index, index + 2), 16)).join(', ')})` : value
          }
          const expectedPanel = presets[id].tokens[scheme].colors.container
          assert.equal(colors.panel, expectedPanel)
          assert.equal(colors.body, expectedPanel)
          assert.notEqual(normalizeColor(colors.tabActive), normalizeColor(colors.tabBar))
          assert.equal(mode === 'chrome' ? colors.chrome : colors.active, normalizeColor(colors.tabActive))
          assert.notEqual(colors.accent, 'none')
          const selected = page.locator('.tab.active-tab .workbench-dock-tab')
          await selected.hover()
          await page.waitForTimeout(180)
          assert.equal(await selected.evaluate(element => getComputedStyle(element).boxShadow), colors.accent)
          await page.mouse.move(1400, 940)
          process.stdout.write(`${id} ${scheme} ${mode}: panel=${colors.panel}, active=${normalizeColor(colors.tabActive)}, bar=${normalizeColor(colors.tabBar)}\n`)
          if (mode === 'chrome')
            await page.screenshot({ path: `logs/theme-check/${id}-${scheme}.png` })
        }
      }
    }
    const beforeColor = await page.locator('.workbench-dockview').evaluate(host => getComputedStyle(host).getPropertyValue('--tab-active-bg-color'))
    await page.evaluate(async () => {
      const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
      useThemeStore().updateThemeColors('primary', '#e58832')
    })
    await page.waitForFunction(() => getComputedStyle(document.documentElement).getPropertyValue('--primary-color').trim() === '229 136 50')
    assert.equal(await page.locator('.workbench-dockview').evaluate(host => getComputedStyle(host).getPropertyValue('--tab-active-bg-color')), beforeColor)
    const last = page.locator('.workbench-dock-tab').filter({ hasText: 'Pin configuration' })
    await last.click({ button: 'right' })
    await page.getByText('向右分屏', { exact: true }).click()
    await page.waitForFunction(() => document.querySelectorAll('.workbench-dockview .groupview').length === 2)
    const activeTab = page.locator('.groupview.active-group .tab.active-tab .workbench-dock-tab')
    const inactiveTab = page.locator('.groupview.inactive-group .tab.active-tab .workbench-dock-tab')
    assert.notEqual(await activeTab.evaluate(element => getComputedStyle(element).boxShadow), 'none')
    assert.equal(await inactiveTab.evaluate(element => getComputedStyle(element).boxShadow), 'none')
    await inactiveTab.click()
    assert.notEqual(await activeTab.evaluate(element => getComputedStyle(element).boxShadow), 'none')
    assert.equal(await inactiveTab.evaluate(element => getComputedStyle(element).boxShadow), 'none')
    assert.deepEqual(errors, [])
  }
  finally { await browser.close() }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
