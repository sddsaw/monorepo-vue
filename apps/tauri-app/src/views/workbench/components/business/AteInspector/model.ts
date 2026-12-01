import type { TPTreeNode, TPValidationIssue } from '@/core/tpModule'
import { indexTreeNodesByPath, matchIssueNodeId } from '@/core/tree-errors'

/**
 * ATE 测试头三维浏览器数据模型与工程硬件配置解析器。
 * 优先从当前工程的 SimulatedConfig.json 解析真实 SiteAssembly 槽位、子模块与 DIMM 信息；
 * 在无工程硬件配置时自动回退至内置演示配置。
 */
export type CameraView = 'iso' | 'front' | 'top' | 'side'

export interface InstrumentCard {
  id: string
  subSlot: number
  moduleType: string
  name: string
  kind: string
  color: string
  description: string
  signal: string
  isFiller: boolean
  channels?: number
  idprom?: string
  version?: string
  dps?: number | null
  hv?: number | null
  pmu?: number | null
  boards?: number | null
  isDemo?: boolean
}

export interface DimmSlotConfig {
  dimm1Type?: string | null
  dimm1Count?: number
  dimm2Type?: string | null
  dimm2Count?: number
  notes?: string
}

export interface AssemblyInspectorModel {
  title: string
  slot: number | null
  tester: string
  source: string
  idprom: string
  subslotCount: number
  populatedCount: number
  isDemo: boolean
  dimm?: DimmSlotConfig
  cards: InstrumentCard[]
}

export interface HardwareNodeData {
  label?: string
  source?: string
  note?: string
  values?: Record<string, unknown>
}

interface ModuleMeta {
  name: string
  kind: string
  color: string
  description: string
  signal: string
  isFiller?: boolean
}

const MODULE_CATALOG: Record<string, ModuleMeta> = {
  SCU: {
    name: '站点控制单元',
    kind: 'Controller',
    color: '#7b9acc',
    description: '负责当前 SiteAssembly 的总线调度、时钟同步与板卡控制通信。',
    signal: 'Site Control / Bus Sync',
  },
  ABMB: {
    name: '模拟背板母板',
    kind: 'Backplane',
    color: '#9ec47c',
    description: '提供测试头内部模拟母线、基准信号互联与低噪声参考路径。',
    signal: 'Analog Bus / Reference',
  },
  MIO16: {
    name: '16 通道混合 I/O 板',
    kind: 'Digital / PPMU',
    color: '#52bfb5',
    description: '集成高速数字激励捕获与每管脚参数测量单元（PPMU），支持功能与直流测试。',
    signal: 'Digital I/O / PPMU',
  },
  MVS1A: {
    name: '多通道电源测量板',
    kind: 'Power / HV / PMU',
    color: '#e5a95e',
    description: '提供可编程器件电源（DPS）、高压驱动（HV）及精密参数测量（PMU）资源。',
    signal: 'DPS / HV / PMU Force-Measure',
  },
  FILLER: {
    name: '空槽位盲板',
    kind: 'Empty Slot',
    color: '#6b7a88',
    description: '该子槽位当前未安装功能仪器板卡，使用风道盲板保持机箱散热气密性。',
    signal: '—',
    isFiller: true,
  },
}

const FALLBACK_COLORS = ['#67c6bd', '#83b8df', '#b8a0e2', '#db9c87', '#e8b874', '#a9c982']

/** 示例配置，仅在未关联真实工程硬件数据时使用。 */
export const instrumentCards: InstrumentCard[] = [
  { id: 'DIG-01', subSlot: 0, moduleType: 'DIG', name: '数字通道板 A', kind: 'Digital', channels: 128, color: '#67c6bd', description: '提供数字激励与响应采集。板上逻辑、连接器及通道数均为演示配置。', signal: 'Pattern / Capture', isFiller: false, isDemo: true },
  { id: 'DIG-02', subSlot: 1, moduleType: 'DIG', name: '数字通道板 B', kind: 'Digital', channels: 128, color: '#67c6bd', description: '第二组数字通道，用于展示多板卡并行的模块化布局。', signal: 'Pattern / Capture', isFiller: false, isDemo: true },
  { id: 'DPS-01', subSlot: 2, moduleType: 'DPS', name: '器件电源板', kind: 'Power', channels: 32, color: '#e8b874', description: '为被测器件提供可编程电源。功率器件与散热片为结构示意。', signal: 'Force V / Measure I', isFiller: false, isDemo: true },
  { id: 'PMU-01', subSlot: 3, moduleType: 'PMU', name: '精密参数测量板', kind: 'Parametric', channels: 16, color: '#b8a0e2', description: '展示直流参数测量模块，可用于理解电压、电流激励与测量链路。', signal: 'DC Measurement', isFiller: false, isDemo: true },
  { id: 'ANA-01', subSlot: 4, moduleType: 'ANA', name: '混合信号板', kind: 'Analog', channels: 16, color: '#83b8df', description: '展示模拟激励和波形采集模块，包含信号处理和转换电路示意。', signal: 'AWG / Digitizer', isFiller: false, isDemo: true },
  { id: 'RF-01', subSlot: 5, moduleType: 'RF', name: '射频测试板', kind: 'RF', channels: 8, color: '#db9c87', description: '展示屏蔽腔体与射频接口。模型不对应实际频率范围或测试指标。', signal: 'RF Source / Receive', isFiller: false, isDemo: true },
  { id: 'CLK-01', subSlot: 6, moduleType: 'CLK', name: '时钟同步板', kind: 'Timing', channels: 8, color: '#a9c982', description: '向示意系统分发时钟和触发信号，帮助理解板卡间的同步关系。', signal: 'Clock / Trigger', isFiller: false, isDemo: true },
  { id: 'CTRL-01', subSlot: 7, moduleType: 'CTRL', name: '系统控制板', kind: 'Controller', channels: 0, color: '#91a5c4', description: '负责示意系统的控制和通信。当前页面只做三维浏览，不读写真实硬件。', signal: 'Control / Communication', isFiller: false, isDemo: true },
]

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined
}

function toOptionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

function getModuleMeta(moduleType: string, index: number): ModuleMeta {
  const key = moduleType.toUpperCase()
  if (MODULE_CATALOG[key])
    return MODULE_CATALOG[key]
  return {
    name: `${key} 仪器模块`,
    kind: 'Instrument',
    color: FALLBACK_COLORS[index % FALLBACK_COLORS.length]!,
    description: `${key} 测试功能板卡。具体引脚与通道映射请结合工程 Channel Map 与 Pin Table 查看。`,
    signal: 'Configurable ATE Signal',
  }
}

export function resolveAssemblyModel(
  data?: HardwareNodeData,
  configuration?: unknown,
): AssemblyInspectorModel {
  const values = asRecord(data?.values)
  const slot = typeof values?.slot === 'number' ? values.slot : null
  const subslots = typeof values?.subslots === 'number' && values.subslots > 0 ? values.subslots : null
  const config = asRecord(configuration)

  if (slot !== null && subslots !== null) {
    const rawModules = Array.isArray(config?.subslotModules) ? config.subslotModules : []
    const slotModules = new Map<number, Record<string, unknown>>()
    for (const item of rawModules) {
      const rec = asRecord(item)
      if (rec && rec.slot === slot && typeof rec.subSlot === 'number')
        slotModules.set(rec.subSlot, rec)
    }

    const cards: InstrumentCard[] = []
    for (let subSlot = 0; subSlot < subslots; subSlot++) {
      const mod = slotModules.get(subSlot)
      const moduleType = typeof mod?.moduleType === 'string' && mod.moduleType.trim()
        ? mod.moduleType.trim().toUpperCase()
        : 'FILLER'
      const meta = getModuleMeta(moduleType, subSlot)
      const isFiller = Boolean(meta.isFiller || !mod)
      cards.push({
        id: `${moduleType}-${slot}.${subSlot}`,
        subSlot,
        moduleType,
        name: meta.name,
        kind: meta.kind,
        color: meta.color,
        description: meta.description,
        signal: meta.signal,
        isFiller,
        idprom: typeof mod?.idprom === 'string' ? mod.idprom : undefined,
        version: typeof mod?.version === 'string' ? mod.version : undefined,
        dps: toOptionalNumber(mod?.dps),
        hv: toOptionalNumber(mod?.hv),
        pmu: toOptionalNumber(mod?.pmu),
        boards: toOptionalNumber(mod?.boards),
      })
    }

    let dimm: DimmSlotConfig | undefined
    if (Array.isArray(config?.dimmConfig)) {
      const match = config.dimmConfig.map(asRecord).find(item => item?.slot === slot)
      if (match) {
        dimm = {
          dimm1Type: typeof match.dimm1Type === 'string' ? match.dimm1Type : null,
          dimm1Count: typeof match.dimm1Count === 'number' ? match.dimm1Count : 0,
          dimm2Type: typeof match.dimm2Type === 'string' ? match.dimm2Type : null,
          dimm2Count: typeof match.dimm2Count === 'number' ? match.dimm2Count : 0,
          notes: typeof match.notes === 'string' ? match.notes : undefined,
        }
      }
    }

    const populatedCount = cards.filter(card => !card.isFiller).length
    return {
      title: data?.label || `SITEASSEMBLY(${slot})`,
      slot,
      tester: typeof config?.tester === 'string' ? config.tester : 'PROXIMA',
      source: data?.source || 'SimulatedConfig.json',
      idprom: typeof values?.idprom === 'string' ? values.idprom : '—',
      subslotCount: subslots,
      populatedCount,
      isDemo: false,
      dimm,
      cards,
    }
  }

  return {
    title: data?.label || 'ATE 设备 3D',
    slot: null,
    tester: 'PROXIMA / CONCEPT 01',
    source: data?.source || '内置演示模型',
    idprom: '—',
    subslotCount: instrumentCards.length,
    populatedCount: instrumentCards.length,
    isDemo: true,
    cards: instrumentCards,
  }
}

export interface AssemblyErrorsResult {
  readonly cardErrors: ReadonlyMap<string, readonly string[]>
  readonly assemblyErrors: readonly string[]
  readonly totalCount: number
}

const EMPTY_CARD_ERRORS: ReadonlyMap<string, readonly string[]> = new Map()
const EMPTY_MESSAGES: readonly string[] = Object.freeze([])
const EMPTY_ASSEMBLY_ERRORS: AssemblyErrorsResult = Object.freeze({
  cardErrors: EMPTY_CARD_ERRORS,
  assemblyErrors: EMPTY_MESSAGES,
  totalCount: 0,
})

function findAssemblyTreeNode(
  branch: readonly TPTreeNode[],
  slot: number,
  dataPath?: readonly (string | number)[],
): TPTreeNode | undefined {
  const slotId = `slot:${slot}`
  const pathKey = dataPath?.length ? JSON.stringify(dataPath) : undefined
  for (const node of branch) {
    if (node.id === slotId || (pathKey && node.dataPath && JSON.stringify(node.dataPath) === pathKey))
      return node
    if (node.children?.length) {
      const found = findAssemblyTreeNode(node.children, slot, dataPath)
      if (found)
        return found
    }
  }
  return undefined
}

function collectDescendantIds(node: TPTreeNode, subSlot: number, target: Map<string, number>) {
  target.set(node.id, subSlot)
  if (node.children?.length) {
    for (const child of node.children)
      collectDescendantIds(child, subSlot, target)
  }
}

/** 将左侧菜单树的校验异常关联到当前 SITEASSEMBLY 及其子槽位板卡。 */
export function resolveAssemblyErrors(
  tree: readonly TPTreeNode[],
  issues: readonly TPValidationIssue[],
  slot: number | null,
  cards: readonly InstrumentCard[],
  dataPath?: readonly (string | number)[],
): AssemblyErrorsResult {
  if (!issues.length || slot === null || !tree.length)
    return EMPTY_ASSEMBLY_ERRORS

  const assemblyNode = findAssemblyTreeNode(tree, slot, dataPath)
  if (!assemblyNode)
    return EMPTY_ASSEMBLY_ERRORS

  const nodeIdToSubSlot = new Map<string, number>()
  const moduleIdPattern = new RegExp(`^module:${slot}:(\\d+)$`)
  for (const child of assemblyNode.children ?? []) {
    const match = moduleIdPattern.exec(child.id)
    if (match)
      collectDescendantIds(child, Number(match[1]), nodeIdToSubSlot)
  }

  const subSlotToCardId = new Map<number, string>()
  for (const card of cards)
    subSlotToCardId.set(card.subSlot, card.id)

  const nodesByPath = indexTreeNodesByPath(tree)
  const rawCardErrors = new Map<string, string[]>()
  const assemblyErrors: string[] = []
  let totalCount = 0

  for (const issue of issues) {
    const matchedId = matchIssueNodeId(nodesByPath, issue.dataPath)
    if (matchedId === undefined)
      continue

    if (matchedId === assemblyNode.id) {
      assemblyErrors.push(issue.message)
      totalCount += 1
      continue
    }

    const subSlot = nodeIdToSubSlot.get(matchedId)
    if (subSlot === undefined)
      continue

    const cardId = subSlotToCardId.get(subSlot)
    if (!cardId)
      continue

    let list = rawCardErrors.get(cardId)
    if (!list) {
      list = []
      rawCardErrors.set(cardId, list)
    }
    list.push(issue.message)
    totalCount += 1
  }

  if (totalCount === 0)
    return EMPTY_ASSEMBLY_ERRORS

  const frozenCardErrors = new Map<string, readonly string[]>()
  for (const [cardId, list] of rawCardErrors)
    frozenCardErrors.set(cardId, Object.freeze(list))

  return Object.freeze({
    cardErrors: frozenCardErrors,
    assemblyErrors: Object.freeze(assemblyErrors),
    totalCount,
  })
}
