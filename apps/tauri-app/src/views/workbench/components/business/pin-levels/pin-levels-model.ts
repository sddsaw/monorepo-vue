import type { BusinessRuntimeContext } from '../../../config/business/types'
import type {
  DataPath,
  PinLevelsDraft,
  PinLevelsIssue,
  PinLevelsRow,
  PinLevelsRowSelection,
} from './pin-levels.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const PIN_LEVELS_FIELDS: BusinessColumn[] = [
  { key: 'pinGroup', title: 'Pin / Group', type: 'string', defaultValue: '' },
  { key: 'seq', title: 'Seq', type: 'string', defaultValue: '' },
  { key: 'parameter', title: 'Parameter', type: 'string', defaultValue: '' },
  { key: 'value', title: 'Value', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

export const PIN_LEVELS_PARAMETERS = [
  'VDriveLo',
  'VDriveHi',
  'VReceiveLo',
  'VReceiveHi',
  'VIH',
  'VIL',
  'VOH',
  'VOL',
  'IOH',
  'IOL',
  'VT',
  'VClampHi',
  'VClampLo',
  'Vdd',
  'Vss',
]

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `pin-levels-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 pinlevels 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readPinLevelsRows(data: unknown, base: DataPath): PinLevelsRow[] {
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
      ? JSON.stringify(['pin-levels', typeof cells.id, cells.id])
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
    pinGroup: String(cells.pinGroup ?? ''),
    seq: cells.seq === null || cells.seq === undefined ? '' : String(cells.seq),
    parameter: String(cells.parameter ?? ''),
    value: cells.value === null || cells.value === undefined ? '' : String(cells.value),
    comment: String(cells.comment ?? ''),
  }))
}

export function readPinLevelsFields(data: unknown, rows: PinLevelsRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, PIN_LEVELS_FIELDS, rows.map(row => row.cells))
}

/** 从工程的 pinmap 定义中收集所有 groupName 与 pinName 作为 Pin / Group 下拉可选项。 */
export function readPinMapOptions(rawJson: unknown): string[] {
  const options = new Set<string>()
  const collectFromPinMap = (content: unknown) => {
    if (!isObject(content))
      return
    if (Array.isArray(content.pinGroups)) {
      for (const item of content.pinGroups) {
        if (isObject(item) && typeof item.groupName === 'string' && item.groupName.trim())
          options.add(item.groupName.trim())
      }
    }
    if (Array.isArray(content.individualPins)) {
      for (const item of content.individualPins) {
        if (isObject(item) && typeof item.pinName === 'string' && item.pinName.trim())
          options.add(item.pinName.trim())
      }
    }
    if (Array.isArray(content.pinGroups)) {
      for (const item of content.pinGroups) {
        if (isObject(item) && typeof item.pinName === 'string' && item.pinName.trim())
          options.add(item.pinName.trim())
      }
    }
  }

  if (isObject(rawJson) && Array.isArray(rawJson.definitions)) {
    for (const def of rawJson.definitions) {
      if (!isObject(def))
        continue
      const defType = typeof def.type === 'string' ? def.type.trim().toLowerCase() : ''
      const contentType = isObject(def.content) && typeof def.content.DefFileType === 'string'
        ? def.content.DefFileType.trim().toLowerCase()
        : ''
      if (defType === 'pinmap' || contentType === 'pinmap')
        collectFromPinMap(def.content)
    }
  }
  else {
    collectFromPinMap(rawJson)
  }

  return Array.from(options)
}

export function pinLevelsDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createPinLevelsDraft(
  ctx: BusinessRuntimeContext,
  row: PinLevelsRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  const normalizedValue = column.key === 'seq' && typeof value === 'string' && !value.trim() ? null : value
  return {
    id: pinLevelsDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readPinLevelsRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value: normalizedValue,
    baseValue: row.cells[column.key],
    validate: val => val !== null && !validColumnValue(val, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'pinGroup' && !String(val ?? '').trim()
        ? 'Pin / Group 不能为空'
        : column.key === 'parameter' && !String(val ?? '').trim()
          ? 'Parameter 不能为空'
          : undefined,
  }
}

export function readPinLevelsValue(row: PinLevelsRow, column: BusinessColumn): ColumnValue {
  if (PIN_LEVELS_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof PinLevelsDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isPinLevelsSelection(selection: unknown): selection is PinLevelsRowSelection {
  return isObject(selection) && selection.kind === 'pin-levels-row' && typeof selection.entityId === 'string'
}

/** 为新增 Pin Levels 行生成 UUID 标识。 */
export function nextPinLevelsRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    return crypto.randomUUID()
  return `pinlevels-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** 对 Pin Levels 表全量行进行规则校验（Pin / Group、Parameter、Value 非空，同 Pin / Group 下 Parameter 不重复）。 */
export function validatePinLevelsRows(rows: PinLevelsRow[]): PinLevelsIssue[] {
  const issuesByRow = new Map<string, PinLevelsIssue[]>()
  const buckets = new Map<string, PinLevelsRow[]>()

  const pushIssue = (issue: PinLevelsIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const pinGroup = row.pinGroup.trim()
    const parameter = row.parameter.trim()
    const value = row.value.trim()

    if (!pinGroup) {
      pushIssue({
        id: `${row.key}:empty-pin-group`,
        rowKey: row.key,
        rowNumber: row.number,
        pinGroup: row.pinGroup,
        parameter,
        kind: 'empty-pin-group',
        message: 'Pin / Group 不能为空',
      })
    }
    if (!parameter) {
      pushIssue({
        id: `${row.key}:empty-parameter`,
        rowKey: row.key,
        rowNumber: row.number,
        pinGroup,
        parameter: row.parameter,
        kind: 'empty-parameter',
        message: 'Parameter 不能为空',
      })
    }
    if (!value) {
      pushIssue({
        id: `${row.key}:empty-value`,
        rowKey: row.key,
        rowNumber: row.number,
        pinGroup,
        parameter,
        kind: 'empty-value',
        message: 'Value 不能为空',
      })
    }

    if (pinGroup && parameter) {
      const bucketKey = `${pinGroup.toLowerCase()}:${parameter.toLowerCase()}`
      const bucket = buckets.get(bucketKey) ?? []
      bucket.push(row)
      buckets.set(bucketKey, bucket)
    }
  }

  for (const groupRows of buckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const pinGroup = row.pinGroup.trim()
      const parameter = row.parameter.trim()
      pushIssue({
        id: `${row.key}:duplicate-param`,
        rowKey: row.key,
        rowNumber: row.number,
        pinGroup,
        parameter,
        kind: 'duplicate-param',
        message: `Pin / Group "${pinGroup}" 下 Parameter "${parameter}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
