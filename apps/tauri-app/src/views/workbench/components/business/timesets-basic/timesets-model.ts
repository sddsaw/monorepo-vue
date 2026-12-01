import type { BusinessRuntimeContext } from '../../../config/business/types'
import type {
  DataPath,
  TimeSetsDraft,
  TimeSetsIssue,
  TimeSetsRow,
  TimeSetsRowSelection,
} from './timesets.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const TIMESETS_FIELDS: BusinessColumn[] = [
  { key: 'timeSet', title: 'Time Set', type: 'string', defaultValue: '' },
  { key: 'cyclePeriod', title: 'Cycle Period', type: 'string', defaultValue: '' },
  { key: 'cpp', title: 'CPP', type: 'string', defaultValue: '' },
  { key: 'pinGroup', title: 'Pin / Group', type: 'string', defaultValue: '' },
  { key: 'ddrSetup', title: 'DDR Setup', type: 'string', defaultValue: '' },
  { key: 'pinGroupSetup', title: 'Pin Group Setup', type: 'string', defaultValue: '' },
  { key: 'dataSrc', title: 'Data Src', type: 'string', defaultValue: '' },
  { key: 'fmt', title: 'Fmt', type: 'string', defaultValue: '' },
  { key: 'd0', title: 'D0', type: 'string', defaultValue: '' },
  { key: 'd1', title: 'D1', type: 'string', defaultValue: '' },
  { key: 'd2', title: 'D2', type: 'string', defaultValue: '' },
  { key: 'd3', title: 'D3', type: 'string', defaultValue: '' },
  { key: 'compareMode', title: 'Compare Mode', type: 'string', defaultValue: '' },
  { key: 'r0', title: 'R0', type: 'string', defaultValue: '' },
  { key: 'r1', title: 'R1', type: 'string', defaultValue: '' },
  { key: 'tsetIndex', title: 'TSet Index', type: 'string', defaultValue: '' },
  { key: 'pinGroupName', title: 'Pin Group Name', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

export const TIMESETS_DDR_SETUPS = ['SDR', 'DDR', 'PinDuplicate']
export const TIMESETS_PIN_GROUP_SETUPS = ['I/O', 'Input', 'Output']
export const TIMESETS_DATA_SRCS = ['PAT', 'CPU', 'REG']
export const TIMESETS_FMTS = ['NR', 'RH', 'RL', 'RZ', 'RO', 'SBC']
export const TIMESETS_COMPARE_MODES = ['Window', 'Edge', 'Off']

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `timesets-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 mtstimeset 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readTimeSetsRows(data: unknown, base: DataPath): TimeSetsRow[] {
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
      ? JSON.stringify(['timesets', typeof cells.id, cells.id])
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
    timeSet: String(cells.timeSet ?? ''),
    cyclePeriod: String(cells.cyclePeriod ?? ''),
    cpp: String(cells.cpp ?? ''),
    pinGroup: String(cells.pinGroup ?? ''),
    ddrSetup: String(cells.ddrSetup ?? ''),
    pinGroupSetup: String(cells.pinGroupSetup ?? ''),
    dataSrc: String(cells.dataSrc ?? ''),
    fmt: String(cells.fmt ?? ''),
    d0: String(cells.d0 ?? ''),
    d1: String(cells.d1 ?? ''),
    d2: String(cells.d2 ?? ''),
    d3: String(cells.d3 ?? ''),
    compareMode: String(cells.compareMode ?? ''),
    r0: String(cells.r0 ?? ''),
    r1: String(cells.r1 ?? ''),
    tsetIndex: String(cells.tsetIndex ?? ''),
    pinGroupName: String(cells.pinGroupName ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

export function readTimeSetsFields(data: unknown, rows: TimeSetsRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, TIMESETS_FIELDS, rows.map(row => row.cells))
}

export function timeSetsDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createTimeSetsDraft(
  ctx: BusinessRuntimeContext,
  row: TimeSetsRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: timeSetsDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readTimeSetsRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: val => !validColumnValue(val, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'timeSet' && !String(val).trim()
        ? 'Time Set 不能为空'
        : column.key === 'cyclePeriod' && !String(val).trim()
          ? 'Cycle Period 不能为空'
          : column.key === 'pinGroup' && !String(val).trim()
            ? 'Pin / Group 不能为空'
            : undefined,
  }
}

export function readTimeSetsValue(row: TimeSetsRow, column: BusinessColumn): ColumnValue {
  if (TIMESETS_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof TimeSetsDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isTimeSetsSelection(selection: unknown): selection is TimeSetsRowSelection {
  return isObject(selection) && selection.kind === 'timesets-row' && typeof selection.entityId === 'string'
}

/** 为新增 TimeSets 行生成 UUID 标识。 */
export function nextTimeSetsRowId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    return crypto.randomUUID()
  return `timesets-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

/** 对 TimeSets 表全量行进行规则校验。 */
export function validateTimeSetsRows(rows: TimeSetsRow[]): TimeSetsIssue[] {
  const issuesByRow = new Map<string, TimeSetsIssue[]>()
  const buckets = new Map<string, TimeSetsRow[]>()

  const pushIssue = (issue: TimeSetsIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const timeSet = row.timeSet.trim()
    const cyclePeriod = row.cyclePeriod.trim()
    const pinGroup = row.pinGroup.trim()

    if (!timeSet) {
      pushIssue({
        id: `${row.key}:empty-time-set`,
        rowKey: row.key,
        rowNumber: row.number,
        timeSet: row.timeSet,
        pinGroup,
        kind: 'empty-time-set',
        message: 'Time Set 不能为空',
      })
    }
    if (!cyclePeriod) {
      pushIssue({
        id: `${row.key}:empty-cycle-period`,
        rowKey: row.key,
        rowNumber: row.number,
        timeSet,
        pinGroup,
        kind: 'empty-cycle-period',
        message: 'Cycle Period 不能为空',
      })
    }
    if (!pinGroup) {
      pushIssue({
        id: `${row.key}:empty-pin-group`,
        rowKey: row.key,
        rowNumber: row.number,
        timeSet,
        pinGroup: row.pinGroup,
        kind: 'empty-pin-group',
        message: 'Pin / Group 不能为空',
      })
    }

    if (timeSet && pinGroup) {
      const bucketKey = `${timeSet.toLowerCase()}:${pinGroup.toLowerCase()}`
      const bucket = buckets.get(bucketKey) ?? []
      bucket.push(row)
      buckets.set(bucketKey, bucket)
    }
  }

  for (const groupRows of buckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const timeSet = row.timeSet.trim()
      const pinGroup = row.pinGroup.trim()
      pushIssue({
        id: `${row.key}:duplicate-timeset-pin`,
        rowKey: row.key,
        rowNumber: row.number,
        timeSet,
        pinGroup,
        kind: 'duplicate-timeset-pin',
        message: `Time Set "${timeSet}" 下 Pin / Group "${pinGroup}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
