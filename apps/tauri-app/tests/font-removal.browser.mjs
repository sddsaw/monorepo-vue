// Run against Vite; PLAYWRIGHT_MODULE may point to an external Playwright runtime.
import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
  const errors = []
  const fontRequests = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('request', (request) => {
    if (/\.(?:woff2?|ttf|otf)(?:[?#]|$)|@fontsource|assets\/fonts\//i.test(request.url()))
      fontRequests.push(request.url())
  })
  try {
    await page.goto(process.env.WORKBENCH_URL || 'http://localhost:9530/#/workbench')
    await page.getByRole('button', { name: 'Open Project', exact: true }).waitFor()
    async function enterWorkbench() {
      const chosen = page.waitForEvent('filechooser')
      await page.getByRole('button', { name: 'Open Project', exact: true }).click()
      await (await chosen).setFiles({
        name: 'font-removal.prx',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ name: 'Font removal test', testSuites: [{ name: 'suite', items: [] }] })),
      })
      await page.locator('.workbench-shell').waitFor()
    }
    const opener = page.getByRole('button', { name: '设置 (Ctrl+,)', exact: true })
    const legacy = await page.evaluate(() => {
      const key = Object.keys(localStorage).find(key => key.endsWith('themeSettings'))
      return { key, settings: JSON.parse(localStorage.getItem(key)) }
    })
    await page.addInitScript(({ key, settings }) => {
      localStorage.setItem(key, JSON.stringify({ ...settings, interfaceFont: 'noto-serif-sc', fontSize: 15 }))
    }, legacy)
    await page.reload()
    await page.getByRole('button', { name: 'Open Project', exact: true }).waitFor()
    await enterWorkbench()
    await opener.click()
    const modal = page.locator('.settings-modal')
    await modal.waitFor()
    assert.deepEqual(await modal.getByRole('button', { name: /^应用 / }).evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label'))), [
      '应用 Azir的预设',
      '应用 Unity Editor Dark',
    ])
    assert.equal(await modal.getByText('界面主字体', { exact: true }).count(), 0)
    assert.equal(await modal.getByText(/Noto|PingFang|苹方|思源/).count(), 0)
    const retained = await page.evaluate(async () => {
      const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
      const { localStg } = await import('/src/utils/storage.ts')
      const store = useThemeStore()
      return {
        fontSize: store.fontSize,
        storedFont: Object.hasOwn(localStg.get('themeSettings'), 'interfaceFont'),
        storeFont: Object.hasOwn(store, 'interfaceFont'),
        htmlFont: getComputedStyle(document.documentElement).fontFamily,
        uiFont: store.naiveTheme.common.fontFamily,
      }
    })
    assert.equal(retained.fontSize, 15)
    assert.equal(retained.storedFont, false)
    assert.equal(retained.storeFont, false)
    assert.equal(retained.htmlFont, 'system-ui, sans-serif')
    assert.equal(retained.uiFont, 'system-ui, sans-serif')
    await page.keyboard.press('Escape')
    await modal.waitFor({ state: 'hidden' })
    await page.evaluate(async () => {
      const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
      const store = useThemeStore()
      store.setFontSize(16)
      store.watermark.text = '系统字体 · System font'
      store.watermark.enableTime = false
      store.watermark.enableUserName = false
      store.watermark.visible = true
      await new Promise(resolve => requestAnimationFrame(resolve))
    })
    await page.waitForFunction(() => document.querySelector('.n-watermark')?.style.backgroundImage.includes('data:image'))
    const watermark = await page.locator('.n-watermark').evaluate(element => element.style.backgroundImage)
    assert.match(watermark, /data:image/)
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--app-font-size')), '16px')
    assert.deepEqual(fontRequests, [])
    assert.deepEqual(errors, [])
    process.stdout.write('Font removal: settings UI, legacy cache migration, system font, font sizing, watermark and zero font requests passed.\n')
  }
  catch (error) {
    console.error('Browser state:', page.url(), await page.locator('body').textContent(), errors)
    throw error
  }
  finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
