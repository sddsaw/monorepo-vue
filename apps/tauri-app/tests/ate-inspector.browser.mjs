import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'

async function openAssembly(page) {
  await page.goto(process.env.WORKBENCH_URL || 'http://127.0.0.1:9530/')
  const chooser = page.waitForEvent('filechooser')
  await page.getByRole('button', { name: /选择.*工程目录/ }).click()
  await (await chooser).setFiles(process.env.PROJECT_FIXTURE || path.resolve('93k'))
  await page.locator('.workbench-shell').waitFor()
  const tree = page.locator('.ate-workbench-tree')
  const collapsed = tree.locator('.n-tree-node-switcher:not(.n-tree-node-switcher--expanded)').filter({ has: page.locator('svg') })
  while (await collapsed.count())
    await collapsed.first().click()
  await tree.getByText('SITEASSEMBLY(1)', { exact: true }).click()
  const inspector = page.locator('.ate-inspector:visible')
  await inspector.locator('h1').filter({ hasText: 'SITEASSEMBLY(1)' }).waitFor()
  return inspector
}

async function main() {
  const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright')
  const browser = await chromium.launch({ channel: 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1700, height: 1000 } })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await mkdir('logs/ate-inspector', { recursive: true })
  try {
    const inspector = await openAssembly(page)
    const canvas = inspector.locator('canvas')
    await canvas.waitFor()
    assert.equal(await inspector.getByRole('alert').count(), 0)
    assert.equal(await inspector.locator('.module-button').count(), 6)
    assert.deepEqual(await inspector.locator('.row-heading span').allTextContents(), ['左排', '右排', '辅助区'])
    assert.deepEqual(await inspector.getByRole('region', { name: '左排', exact: true }).locator('.card-title-row strong').allTextContents(), ['MVS1A', 'MIO16'])
    assert.deepEqual(await inspector.getByRole('region', { name: '右排', exact: true }).locator('.card-title-row strong').allTextContents(), ['MIO16', 'MVS1A'])
    await inspector.screenshot({ path: 'logs/ate-inspector/assembled.png' })
    await inspector.getByRole('button', { name: '展开外壳', exact: true }).click()
    await page.waitForTimeout(1400)
    await inspector.screenshot({ path: 'logs/ate-inspector/exploded.png' })
    await inspector.getByRole('button', { name: /选择 MVS1A.*SUBSLOT 4/ }).click()
    await inspector.getByRole('heading', { name: 'MVS1A', exact: true }).waitFor()
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), 'MVS1A-1.4')
    assert.match(await inspector.locator('.detail-sidebar').textContent(), /左排 · 第 1 组 · 1 号/)
    await page.waitForTimeout(1000)
    await inspector.screenshot({ path: 'logs/ate-inspector/selected.png' })
    const slider = inspector.getByRole('slider', { name: '测试头翻转角度', exact: true })
    await slider.fill('90')
    await page.waitForFunction(() => document.querySelector('.ate-inspector:has(canvas) canvas')?.dataset.flipAngle === '90')
    // Native slider keys must not trigger card navigation or expansion shortcuts.
    await slider.press('ArrowRight')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-flip-angle'), '91')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), 'MVS1A-1.4')
    await inspector.getByRole('button', { name: '右侧 · 朝下', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.ate-inspector:has(canvas) canvas')?.dataset.flipAngle === '180')
    await inspector.screenshot({ path: 'logs/ate-inspector/flipped.png' })
    await inspector.getByRole('button', { name: '放回板卡', exact: true }).click()
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), '')
    await inspector.getByRole('button', { name: '复原', exact: true }).click()
    await page.waitForFunction(() => document.querySelector('.ate-inspector:has(canvas) canvas')?.dataset.flipAngle === '0')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-expanded'), 'false')
    for (const name of ['俯视', '正面', '等轴', '视角环绕', '停止环绕'])
      await inspector.getByRole('button', { name, exact: true }).click()
    const preset = inspector.getByRole('button', { name: '右侧 · 朝下', exact: true })
    await preset.focus()
    await preset.press('ArrowRight')
    assert.ok(await inspector.locator('.scene-stage').getAttribute('data-selected'))
    await preset.press('x')
    assert.equal(await inspector.getByRole('button', { name: '实心外壳', exact: true }).getAttribute('aria-pressed'), 'true')
    await preset.press('r')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-selected'), '')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-expanded'), 'false')
    await preset.press('Space')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-flip-angle'), '180')
    assert.equal(await inspector.locator('.scene-stage').getAttribute('data-expanded'), 'false')
    await inspector.getByRole('button', { name: '复原', exact: true }).click()

    // Check actual world transforms: fixed machine, upper arc, head orientation,
    // slots attached to the head, and withdrawal following its local axis.
    const geometry = await page.evaluate(async () => {
      const { Vector3, Quaternion, Box3 } = await import('/node_modules/.vite/deps/three.js')
      const { createRegistry } = await import('/src/views/workbench/components/business/AteInspector/resources.ts')
      const { buildAteAssembly } = await import('/src/views/workbench/components/business/AteInspector/assembly-scene.ts')
      const { instrumentCards } = await import('/src/views/workbench/components/business/AteInspector/model.ts')
      const { createAssemblyMotion } = await import('/src/views/workbench/components/business/AteInspector/motion.ts')
      const registry = createRegistry()
      const { model, armPivot, head, moving } = buildAteAssembly(registry, instrumentCards, 'TEST')
      model.updateMatrixWorld(true)
      const caseBounds = new Box3().makeEmpty()
      for (const part of moving.filter(p => ['case-side', 'case-top', 'case-face', 'bottom-cover'].includes(p.object.name)))
        caseBounds.union(new Box3().setFromObject(part.object.children[0]))
      const caseSize = caseBounds.getSize(new Vector3()).toArray()
      const stand = model.getObjectByName('fixed-machine')
      const card = moving.find(p => p.card)
      const poses = [0, 90, 180].map((angle) => {
        armPivot.rotation.z = -angle / 180 * Math.PI
        model.updateMatrixWorld(true)
        const origin = card.object.getWorldPosition(new Vector3())
        card.object.position.y -= 1
        model.updateMatrixWorld(true)
        const withdrawal = card.object.getWorldPosition(new Vector3()).sub(origin).toArray()
        card.object.position.y += 1
        return {
          position: head.getWorldPosition(new Vector3()).toArray(),
          up: new Vector3(0, 1, 0).applyQuaternion(head.getWorldQuaternion(new Quaternion())).toArray(),
          stand: stand.matrixWorld.toArray(),
          withdrawal,
        }
      })
      const ids = moving.filter(p => p.card).map(p => p.card)
      armPivot.rotation.z = 0
      const motion = createAssemblyMotion(armPivot, moving)
      const cables = head.children.filter(child => child.name.startsWith('matrix-cable:'))
      const lowerConnectors = model.getObjectByName('connector-matrix').children
      const upperConnectors = model.getObjectByName('upper-connector-matrix').children
      const cableEnds = () => cables.map(cable => ({
        id: cable.name,
        start: cable.geometry.parameters.path.getPoint(0).toArray(),
        end: cable.geometry.parameters.path.getPoint(1).toArray(),
      }))
      const cablesClosed = cableEnds()
      motion.step({ flip: 0, expansion: 1, selected: ids[0] }, 0, true)
      const cablesOpen = cableEnds()
      motion.step({ flip: 1, expansion: 1, selected: ids[0] }, 0, true)
      const cablesFlipped = cableEnds()
      motion.step({ flip: 0, expansion: 0, selected: null }, 0, true)
      const cablesRestored = cableEnds()
      const bottom = model.getObjectByName('bottom-cover')
      const boards = moving.filter(p => p.card).map(p => p.object.children.find(child => child.geometry?.type === 'ExtrudeGeometry')).filter(Boolean)
      const collisions = []
      // Direct selection from assembled, abrupt reversal, reopening, switching cards,
      // and closing must all keep the actual PCB clear of the bottom cover.
      for (const [expansion, selected, frames] of [[1, ids[0], 240], [0, null, 12], [1, ids[1], 120], [0, null, 240]]) {
        for (let frame = 0; frame < frames; frame++) {
          motion.step({ flip: 0, expansion, selected }, 1 / 120)
          model.updateMatrixWorld(true)
          const coverBounds = new Box3().setFromObject(bottom)
          if (boards.some(board => coverBounds.intersectsBox(new Box3().setFromObject(board))))
            collisions.push({ expansion, frame })
        }
      }
      motion.step({ flip: 0, expansion: 1, selected: ids[0] }, 0, true)
      const otherCardsStayInstalled = moving.filter(p => p.card && p.card !== ids[0]).every(p => p.object.position.equals(p.origin))
      const selectedWithdrawn = card.object.position.y < card.origin.y - 2
      model.updateMatrixWorld(true)
      const boardBottom = new Box3().setFromObject(card.object).min.y
      const baseTop = new Box3().setFromObject(model.getObjectByName('machine-base')).max.y
      registry.dispose()
      return { poses, ids, expected: instrumentCards.map(c => c.id), collisions, caseSize, otherCardsStayInstalled, selectedWithdrawn, boardBottom, baseTop, cablesClosed, cablesOpen, cablesFlipped, cablesRestored, lowerCount: lowerConnectors.length, upperCount: upperConnectors.length }
    })
    const [left, middle, right] = geometry.poses
    assert.ok(left.position[0] < 0 && right.position[0] > 0)
    assert.ok(middle.position[1] > left.position[1] + 3)
    assert.ok(left.up[1] > 0.99 && right.up[1] < -0.99)
    assert.ok(left.withdrawal[1] < -0.99 && right.withdrawal[1] > 0.99)
    assert.deepEqual(left.stand, middle.stand)
    assert.deepEqual(left.stand, right.stand)
    assert.deepEqual(geometry.ids.sort(), geometry.expected.sort())
    assert.deepEqual(geometry.collisions, [])
    assert.equal(geometry.otherCardsStayInstalled, true)
    assert.equal(geometry.selectedWithdrawn, true)
    assert.ok(geometry.boardBottom > geometry.baseTop + 0.2)
    assert.equal(geometry.cablesClosed.length, 25)
    assert.equal(geometry.lowerCount, 25)
    assert.equal(geometry.upperCount, 25)
    for (let i = 0; i < geometry.cablesClosed.length; i++) {
      const closed = geometry.cablesClosed[i]
      const open = geometry.cablesOpen[i]
      assert.ok(open.end[1] > closed.end[1] + 1)
      assert.deepEqual(open.start, closed.start)
      assert.deepEqual(open.start.filter((_, axis) => axis !== 1), open.end.filter((_, axis) => axis !== 1))
      assert.deepEqual(geometry.cablesFlipped[i], open)
      assert.deepEqual(geometry.cablesRestored[i], closed)
    }
    const [width, height, length] = geometry.caseSize
    assert.ok(Math.abs(length / width - 1.2) < 0.001)
    assert.ok(Math.abs(height / width - 0.9) < 0.001)

    for (const scheme of ['light', 'dark']) {
      for (const size of [12, 16]) {
        await page.evaluate(async ({ scheme, size }) => {
          const { useThemeStore } = await import('/src/store/modules/theme/index.ts')
          useThemeStore().setThemeScheme(scheme)
          useThemeStore().setFontSize(size)
        }, { scheme, size })
        await page.setViewportSize({ width: 1100, height: 850 })
        assert.equal(await inspector.evaluate(el => el.scrollWidth > el.clientWidth + 1), false)
        assert.ok((await inspector.locator('.scene-stage').boundingBox()).width > 300)
      }
    }
    await inspector.screenshot({ path: 'logs/ate-inspector/narrow.png' })
    // The model must be disposed and rebuilt correctly when switching assemblies.
    const tree = page.locator('.ate-workbench-tree')
    await tree.getByText('SITEASSEMBLY(2)', { exact: true }).click()
    const empty = page.locator('.ate-inspector:visible')
    await empty.locator('canvas').waitFor()
    assert.equal(await empty.locator('.module-button').count(), 4)
    assert.equal(await empty.locator('.module-button.is-filler').count(), 4)
    assert.deepEqual(errors, [])

    const fallback = await browser.newPage()
    await fallback.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext = function (type, ...options) {
        return type.startsWith('webgl') ? null : getContext.call(this, type, ...options)
      }
    })
    const offline = await openAssembly(fallback)
    await offline.getByRole('alert').filter({ hasText: '三维视图暂时无法显示' }).waitFor()
    await offline.getByRole('button', { name: /选择 MVS1A.*SUBSLOT 4/ }).click()
    await offline.getByRole('heading', { name: 'MVS1A', exact: true }).waitFor()
    assert.equal(await offline.getByRole('slider', { name: '测试头翻转角度', exact: true }).isDisabled(), true)
    await fallback.close()
    process.stdout.write('PASS ATE JSON rows, selection, flip, mechanical transforms, reset, themes, filler assembly and WebGL fallback.\n')
  }
  catch (error) {
    await page.screenshot({ path: 'logs/ate-inspector/failure.png' })
    console.error('PAGE ERRORS', errors)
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
