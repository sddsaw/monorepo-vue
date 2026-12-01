import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { DataPath, FlowDraft, FlowIssue, FlowRow, FlowRowSelection } from './flow-table.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const FLOW_FIELDS: BusinessColumn[] = [
  { key: 'label', title: 'Label', type: 'string', defaultValue: '' },
  { key: 'enable', title: 'Enable', type: 'string', defaultValue: '' },
  { key: 'opcode', title: 'Opcode', type: 'string', defaultValue: '' },
  { key: 'parameter', title: 'Parameter', type: 'string', defaultValue: '' },
  { key: 'tName', title: 'TName', type: 'string', defaultValue: '' },
  { key: 'tNum', title: 'TNum', type: 'string', defaultValue: '' },
  { key: 'binPass', title: 'Bin Pass', type: 'string', defaultValue: '' },
  { key: 'binFail', title: 'Bin Fail', type: 'string', defaultValue: '' },
  { key: 'sortPass', title: 'Sort Pass', type: 'string', defaultValue: '' },
  { key: 'sortFail', title: 'Sort Fail', type: 'string', defaultValue: '' },
  { key: 'result', title: 'Result', type: 'string', defaultValue: '' },
  { key: 'actionPass', title: 'Action Pass', type: 'string', defaultValue: '' },
  { key: 'actionFail', title: 'Action Fail', type: 'string', defaultValue: '' },
  { key: 'state', title: 'State', type: 'string', defaultValue: '' },
  { key: 'groupSpecifier', title: 'Group Specifier', type: 'string', defaultValue: '' },
  { key: 'groupSense', title: 'Group Sense', type: 'string', defaultValue: '' },
  { key: 'groupCondition', title: 'Group Condition', type: 'string', defaultValue: '' },
  { key: 'groupName', title: 'Group Name', type: 'string', defaultValue: '' },
  { key: 'deviceSense', title: 'Device Sense', type: 'string', defaultValue: '' },
  { key: 'deviceCondition', title: 'Device Condition', type: 'string', defaultValue: '' },
  { key: 'deviceName', title: 'Device Name', type: 'string', defaultValue: '' },
  { key: 'debugAssume', title: 'Debug Assume', type: 'string', defaultValue: '' },
  { key: 'debugSites', title: 'Debug Sites', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

export const FLOW_OPCODES = [
  'Test',
  'Flow',
  'Set-Device',
  'Enable-Word',
  'Disable-Word',
  'Nop',
  'Goto',
  'Label',
  'Stop',
  'Bin',
  'Wait',
  'Flag-Clear',
  'Flag-Set',
]

export const FLOW_RESULTS = ['Pass', 'Fail', 'None']

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `flow-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 flowtable 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readFlowRows(data: unknown, base: DataPath): FlowRow[] {
  const entries: { cells: Record<string, unknown>, path: DataPath }[] = []

  const append = (cells: unknown, path: DataPath) => {
    if (isObject(cells))
      entries.push({ cells, path })
  }

  if (isObject(data) && Array.isArray(data.data)) {
    data.data.forEach((item, index) => append(item, [...base, 'data', index]))
  }
  else if (Array.isArray(data)) {
    data.forEach((item, index) => append(item, [...base, index]))
  }

  const ids = entries.map(({ cells }) =>
    typeof cells.id === 'string' || typeof cells.id === 'number'
      ? JSON.stringify(['flow', typeof cells.id, cells.id])
      : undefined,
  )
  const counts = new Map<string, number>()
  ids.forEach((id) => {
    if (id)
      counts.set(id, (counts.get(id) ?? 0) + 1)
  })

  const keys = entries.map(({ cells }, index) => rowKeys.get(cells)
    ?? (ids[index] && counts.get(ids[index]!) === 1 ? `id:${ids[index]}` : objectId(cells)))
  const keyCounts = new Map<string, number>()
  keys.forEach(key => keyCounts.set(key, (keyCounts.get(key) ?? 0) + 1))

  entries.forEach(({ cells }, index) => {
    if (keyCounts.get(keys[index])! > 1)
      keys[index] = objectId(cells)
    rowKeys.set(cells, keys[index])
  })

  return entries.map(({ cells, path }, index) => ({
    key: keys[index],
    number: index + 1,
    path,
    cells,
    label: String(cells.label ?? ''),
    enable: String(cells.enable ?? ''),
    opcode: String(cells.opcode ?? ''),
    parameter: String(cells.parameter ?? ''),
    tName: String(cells.tName ?? ''),
    tNum: String(cells.tNum ?? ''),
    binPass: String(cells.binPass ?? ''),
    binFail: String(cells.binFail ?? ''),
    sortPass: String(cells.sortPass ?? ''),
    sortFail: String(cells.sortFail ?? ''),
    result: String(cells.result ?? ''),
    actionPass: String(cells.actionPass ?? ''),
    actionFail: String(cells.actionFail ?? ''),
    state: String(cells.state ?? ''),
    groupSpecifier: String(cells.groupSpecifier ?? ''),
    groupSense: String(cells.groupSense ?? ''),
    groupCondition: String(cells.groupCondition ?? ''),
    groupName: String(cells.groupName ?? ''),
    deviceSense: String(cells.deviceSense ?? ''),
    deviceCondition: String(cells.deviceCondition ?? ''),
    deviceName: String(cells.deviceName ?? ''),
    debugAssume: String(cells.debugAssume ?? ''),
    debugSites: String(cells.debugSites ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

export function readFlowFields(data: unknown, rows: FlowRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, FLOW_FIELDS, rows.map(row => row.cells))
}

export function flowDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createFlowDraft(
  ctx: BusinessRuntimeContext,
  row: FlowRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: flowDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readFlowRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: value => !validColumnValue(value, column.type)
      ? `请输入有效的 ${column.title}`
      : undefined,
  }
}

export function readFlowValue(row: FlowRow, column: BusinessColumn): ColumnValue {
  if (FLOW_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof FlowDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isFlowSelection(selection: unknown): selection is FlowRowSelection {
  return isObject(selection) && selection.kind === 'flow-row' && typeof selection.entityId === 'string'
}

/** 为新增 Flow 行生成唯一的 row-NNN 标识。 */
export function nextFlowRowId(rows: FlowRow[]): string {
  const used = new Set<string>()
  let maxNum = 0
  for (const row of rows) {
    const id = typeof row.cells.id === 'string' ? row.cells.id.trim() : ''
    if (!id)
      continue
    used.add(id)
    const match = /^row-(\d+)$/i.exec(id)
    if (match)
      maxNum = Math.max(maxNum, Number(match[1]))
  }
  let next = Math.max(maxNum + 1, rows.length + 1)
  while (used.has(`row-${String(next).padStart(3, '0')}`))
    next++
  return `row-${String(next).padStart(3, '0')}`
}

/** 对 Flow 表全量行进行规则校验（Opcode 非空、非空 Label 重名）。 */
export function validateFlowRows(rows: FlowRow[]): FlowIssue[] {
  const issuesByRow = new Map<string, FlowIssue[]>()
  const labelBuckets = new Map<string, FlowRow[]>()

  const pushIssue = (issue: FlowIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const trimmedOpcode = row.opcode.trim()
    const trimmedLabel = row.label.trim()
    if (!trimmedOpcode) {
      pushIssue({
        id: `${row.key}:empty-opcode`,
        rowKey: row.key,
        rowNumber: row.number,
        label: trimmedLabel,
        opcode: row.opcode,
        kind: 'empty-opcode',
        message: 'Opcode 不能为空',
      })
    }

    if (trimmedLabel) {
      const normalized = trimmedLabel.toLowerCase()
      const bucket = labelBuckets.get(normalized) ?? []
      bucket.push(row)
      labelBuckets.set(normalized, bucket)
    }
  }

  for (const groupRows of labelBuckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const trimmedLabel = row.label.trim()
      pushIssue({
        id: `${row.key}:duplicate-label`,
        rowKey: row.key,
        rowNumber: row.number,
        label: trimmedLabel,
        opcode: row.opcode.trim(),
        kind: 'duplicate-label',
        message: `Label "${trimmedLabel}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
