import type { BusinessRuntimeContext } from '../../../config/business/types'
import type {
  DataPath,
  GlobalSpecDraft,
  GlobalSpecIssue,
  GlobalSpecRow,
  GlobalSpecRowSelection,
} from './global-spec.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const GLOBAL_SPEC_FIELDS: BusinessColumn[] = [
  { key: 'symbol', title: 'Symbol', type: 'string', defaultValue: '' },
  { key: 'job', title: 'Job', type: 'string', defaultValue: '' },
  { key: 'value', title: 'Value', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `global-spec-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 globalspec 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readGlobalSpecRows(data: unknown, base: DataPath): GlobalSpecRow[] {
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
      ? JSON.stringify(['global-spec', typeof cells.id, cells.id])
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
    symbol: String(cells.symbol ?? ''),
    job: String(cells.job ?? ''),
    value: cells.value === null || cells.value === undefined ? '' : String(cells.value),
    comment: String(cells.comment ?? ''),
  }))
}

export function readGlobalSpecFields(data: unknown, rows: GlobalSpecRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, GLOBAL_SPEC_FIELDS, rows.map(row => row.cells))
}

export function globalSpecDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createGlobalSpecDraft(
  ctx: BusinessRuntimeContext,
  row: GlobalSpecRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: globalSpecDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readGlobalSpecRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: val => !validColumnValue(val, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'symbol' && !String(val).trim()
        ? 'Symbol 不能为空'
        : column.key === 'value' && !String(val).trim()
          ? 'Value 不能为空'
          : undefined,
  }
}

export function readGlobalSpecValue(row: GlobalSpecRow, column: BusinessColumn): ColumnValue {
  if (GLOBAL_SPEC_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof GlobalSpecDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isGlobalSpecSelection(selection: unknown): selection is GlobalSpecRowSelection {
  return isObject(selection) && selection.kind === 'global-spec-row' && typeof selection.entityId === 'string'
}

/** 为新增 Global Spec 行生成唯一的 row-NNN 标识。 */
export function nextGlobalSpecRowId(rows: GlobalSpecRow[]): string {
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

/** 对 Global Spec 表全量行进行规则校验（Symbol、Value 非空，同 Job 下 Symbol 不重名）。 */
export function validateGlobalSpecRows(rows: GlobalSpecRow[]): GlobalSpecIssue[] {
  const issuesByRow = new Map<string, GlobalSpecIssue[]>()
  const buckets = new Map<string, GlobalSpecRow[]>()

  const pushIssue = (issue: GlobalSpecIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const symbol = row.symbol.trim()
    const job = row.job.trim()
    const value = row.value.trim()

    if (!symbol) {
      pushIssue({
        id: `${row.key}:empty-symbol`,
        rowKey: row.key,
        rowNumber: row.number,
        symbol: row.symbol,
        job,
        kind: 'empty-symbol',
        message: 'Symbol 不能为空',
      })
    }
    else {
      const bucketKey = `${symbol.toLowerCase()}:${job.toLowerCase()}`
      const bucket = buckets.get(bucketKey) ?? []
      bucket.push(row)
      buckets.set(bucketKey, bucket)
    }

    if (!value) {
      pushIssue({
        id: `${row.key}:empty-value`,
        rowKey: row.key,
        rowNumber: row.number,
        symbol,
        job,
        kind: 'empty-value',
        message: 'Value 不能为空',
      })
    }
  }

  for (const groupRows of buckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const symbol = row.symbol.trim()
      const job = row.job.trim()
      pushIssue({
        id: `${row.key}:duplicate-symbol`,
        rowKey: row.key,
        rowNumber: row.number,
        symbol,
        job,
        kind: 'duplicate-symbol',
        message: job ? `Job "${job}" 下 Symbol "${symbol}" 重复` : `Symbol "${symbol}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
