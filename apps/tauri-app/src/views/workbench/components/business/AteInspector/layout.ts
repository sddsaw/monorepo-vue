import type { InstrumentCard } from './model'

export type CardRow = 'left' | 'right' | 'auxiliary'

export interface CardPlacement {
  card: InstrumentCard
  row: CardRow
  group: number
  position: number
  /** 同一排内的位置，包含未安装的间隔，避免缺板后组序错位。 */
  lane: number
  label: string
}

const PATTERN = [
  { row: 'left', family: 'MVS', position: 0 },
  { row: 'left', family: 'MIO', position: 1 },
  { row: 'right', family: 'MIO', position: 0 },
  { row: 'right', family: 'MVS', position: 1 },
  { row: 'right', family: 'MIO', position: 2 },
] as const

/** 按模块家族分配物理排位，原始 SUBSLOT 和板卡 ID 始终保留。 */
export function resolveCardLayout(cards: readonly InstrumentCard[]): CardPlacement[] {
  const queues: Record<'MVS' | 'MIO' | 'filler' | 'auxiliary', InstrumentCard[]> = {
    MVS: [],
    MIO: [],
    filler: [],
    auxiliary: [],
  }
  for (const card of [...cards].sort((a, b) => a.subSlot - b.subSlot)) {
    const family = card.isFiller
      ? 'filler'
      : /^MVS/i.test(card.moduleType)
        ? 'MVS'
        : /^MIO/i.test(card.moduleType) ? 'MIO' : 'auxiliary'
    queues[family].push(card)
  }

  const placements: CardPlacement[] = []
  let group = 0
  // 只创建 JSON 中已有的板卡/盲板，不为补齐组序生成虚构板卡。
  while (queues.MVS.length || queues.MIO.length || queues.filler.length) {
    for (const slot of PATTERN) {
      const card = queues[slot.family].shift() ?? queues.filler.shift()
      if (!card)
        continue
      const rowWidth = slot.row === 'left' ? 2 : 3
      placements.push({
        card,
        row: slot.row,
        group,
        position: slot.position,
        lane: group * rowWidth + slot.position,
        label: `${slot.row === 'left' ? '左排' : '右排'} · 第 ${group + 1} 组 · ${slot.position + 1} 号`,
      })
    }
    group++
  }

  // SCU、ABMB 及其他模块单独放在后部辅助区，保持两排的 MVS/MIO 组序。
  queues.auxiliary.forEach((card, index) => {
    placements.push({ card, row: 'auxiliary', group: 0, position: index, lane: index, label: `辅助区 · ${index + 1} 号` })
  })
  return placements
}

export function getLayoutRows(placements: readonly CardPlacement[]) {
  return ([
    { key: 'left', title: '左排', pattern: 'MVS / MIO' },
    { key: 'right', title: '右排', pattern: 'MIO / MVS / MIO' },
    { key: 'auxiliary', title: '辅助区', pattern: '控制 / 背板 / 其他' },
  ] as const).map(row => ({ ...row, placements: placements.filter(item => item.row === row.key) })).filter(row => row.placements.length > 0)
}
