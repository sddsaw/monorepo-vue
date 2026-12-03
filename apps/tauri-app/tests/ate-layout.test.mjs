/* eslint-disable test/no-import-node-test -- 使用项目现有的 Node 内置测试运行器。 */
import assert from 'node:assert/strict'
import { it } from 'node:test'
import { resolveCardLayout } from '../src/views/workbench/components/business/AteInspector/layout.ts'

function cards(types) {
  return types.map((moduleType, subSlot) => ({ id: `${moduleType}-${subSlot}`, subSlot, moduleType, isFiller: moduleType === 'FILLER' }))
}

it('repeats left MVS/MIO and right MIO/MVS/MIO without changing source identities', () => {
  const input = cards(['MVS1A', 'MIO16', 'MVS1A', 'MIO16', 'MIO16', 'MIO16', 'MVS1A', 'MIO16', 'MVS1A', 'MIO16'])
  const before = JSON.stringify(input)
  const layout = resolveCardLayout(input)
  for (const group of [0, 1]) {
    assert.deepEqual(layout.filter(p => p.group === group && p.row === 'left').map(p => p.card.moduleType), ['MVS1A', 'MIO16'])
    assert.deepEqual(layout.filter(p => p.group === group && p.row === 'right').map(p => p.card.moduleType), ['MIO16', 'MVS1A', 'MIO16'])
  }
  assert.equal(JSON.stringify(input), before)
  assert.equal(new Set(layout.map(p => p.card.id)).size, input.length)
  for (const placement of layout)
    assert.equal(placement.card, input[placement.card.subSlot])
})

it('keeps absent positions empty and puts control modules in the auxiliary area', () => {
  const input = cards(['SCU', 'ABMB', 'MIO16', 'MIO16', 'MVS1A', 'MVS1A'])
  const layout = resolveCardLayout(input)
  assert.equal(layout.length, input.length)
  assert.deepEqual(layout.filter(p => p.row === 'auxiliary').map(p => p.card.moduleType), ['SCU', 'ABMB'])
  assert.deepEqual(layout.filter(p => p.row === 'right').map(p => [p.position, p.card.subSlot]), [[0, 3], [1, 5]])
  assert.equal(layout.some(p => p.row === 'right' && p.position === 2), false)
})

it('handles empty, one-family and configured filler assemblies without fabricating cards', () => {
  assert.deepEqual(resolveCardLayout([]), [])
  for (const input of [cards(['MIO16', 'MIO16', 'MIO16', 'MIO16']), cards(['MVS1A', 'MVS1A', 'MVS1A']), cards(['FILLER', 'FILLER', 'SCU'])]) {
    const layout = resolveCardLayout(input)
    assert.deepEqual(layout.map(p => p.card.id).sort(), input.map(p => p.id).sort())
    assert.equal(new Set(layout.map(p => `${p.row}:${p.lane}`)).size, input.length)
    for (const p of layout.filter(p => !p.card.isFiller && p.row !== 'auxiliary')) {
      const pattern = p.row === 'left' ? ['MVS', 'MIO'] : ['MIO', 'MVS', 'MIO']
      assert.ok(p.card.moduleType.startsWith(pattern[p.position]))
    }
  }
})
