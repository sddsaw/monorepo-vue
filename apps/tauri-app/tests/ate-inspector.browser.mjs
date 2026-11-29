import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1500, height: 980 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  try {
    await page.goto(process.env.WORKBENCH_URL || 'http://localhost:9530/', { waitUntil: 'networkidle' })
    await page.getByRole('button', { name: 'ATE 设备 3D', exact: true }).click()
    const inspector = page.getByRole('dialog', { name: 'ATE 设备 3D' })
    await inspector.waitFor()
    await page.waitForTimeout(1800)
    assert.equal(await inspector.getByRole('alert').count(), 0)
    const canvas = inspector.locator('canvas')
    assert.equal(await canvas.count(), 1)
    assert.ok(await canvas.evaluate(element => element.width > 0 && element.height > 0))
    assert.equal(await inspector.locator('.module-button').count(), 8)
    assert.ok(await canvas.evaluate(element => Math.abs(element.clientWidth - element.parentElement.clientWidth) < 1))
    await mkdir('logs/ate-inspector', { recursive: true })
    await inspector.screenshot({ path: 'logs/ate-inspector/assembled.png' })
    // 点击画布中可见的测试头，而不是只测试侧边按钮。
    const canvasBox = await canvas.boundingBox()
    await canvas.click({ position: { x: canvasBox.width * 0.57, y: canvasBox.height * 0.46 } })
    await page.waitForTimeout(1100)
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-expanded'), 'true')
    await inspector.screenshot({ path: 'logs/ate-inspector/exploded.png' })
    await canvas.click({ position: { x: canvasBox.width * 0.57, y: canvasBox.height * 0.48 } })
    await page.waitForFunction(() => Boolean(document.querySelector('.scene-stage')?.getAttribute('data-selected')))
    await inspector.getByRole('button', { name: '放回板卡', exact: true }).click()
    await inspector.getByRole('button', { name: '选择 器件电源板', exact: true }).click()
    await page.waitForTimeout(1100)
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), 'DPS-01')
    await inspector.getByRole('heading', { name: '器件电源板', exact: true }).waitFor()
    await inspector.screenshot({ path: 'logs/ate-inspector/selected.png' })
    await inspector.getByRole('button', { name: '放回板卡', exact: true }).click()
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), '')
    await inspector.getByRole('button', { name: '全部复原', exact: true }).click()
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-expanded'), 'false')
    await inspector.getByRole('button', { name: '俯视', exact: true }).click()
    await inspector.getByRole('button', { name: '正面', exact: true }).click()
    await inspector.getByRole('button', { name: '等轴', exact: true }).click()
    await inspector.getByRole('button', { name: '自动旋转', exact: true }).click()
    await inspector.getByRole('button', { name: '停止旋转', exact: true }).click()
    await inspector.getByRole('button', { name: '关闭设备三维浏览器', exact: true }).click()
    await inspector.waitFor({ state: 'hidden' })
    await page.getByRole('button', { name: 'ATE 设备 3D', exact: true }).click()
    await inspector.waitFor()
    await page.waitForTimeout(600)
    assert.equal(await canvas.count(), 1)
    await page.setViewportSize({ width: 700, height: 850 })
    await inspector.getByRole('button', { name: '选择 数字通道板 A', exact: true }).click()
    await page.waitForTimeout(700)
    await inspector.screenshot({ path: 'logs/ate-inspector/narrow.png' })
    await page.evaluate(async () => {
      const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
      useThemeStore().setThemeScheme('light')
    })
    await page.waitForTimeout(200)
    assert.equal(await inspector.getByRole('alert').count(), 0)
    assert.deepEqual(errors, [])
    const fallback = await browser.newPage()
    await fallback.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...options)
      }
    })
    await fallback.goto(process.env.WORKBENCH_URL || 'http://localhost:9530/', { waitUntil: 'networkidle' })
    await fallback.getByRole('button', { name: 'ATE 设备 3D', exact: true }).click()
    await fallback.getByRole('alert').filter({ hasText: '三维视图暂时无法显示' }).waitFor()
    await fallback.getByRole('button', { name: '选择 数字通道板 A', exact: true }).click()
    await fallback.getByRole('heading', { name: '数字通道板 A', exact: true }).waitFor()
    await fallback.close()
    process.stdout.write('ATE inspector: rendering, expansion, card extraction, view controls, disposal/reopen and narrow layout passed.\n')
  }
  catch (error) {
    console.error(errors, await page.locator('body').textContent())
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
