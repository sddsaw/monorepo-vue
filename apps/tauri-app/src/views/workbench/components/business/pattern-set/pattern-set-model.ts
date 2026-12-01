import type { BusinessRuntimeContext } from '../../../config/business/types'
import type {
  DataPath,
  PatternSetDraft,
  PatternSetIssue,
  PatternSetRow,
  PatternSetRowSelection,
} from './pattern-set.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const PATTERN_SET_FIELDS: BusinessColumn[] = [
  { key: 'patternSet', title: 'Pattern Set', type: 'string', defaultValue: '' },
  { key: 'filePath', title: 'File Path', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `pattern-set-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 patternset 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readPatternSetRows(data: unknown, base: DataPath): PatternSetRow[] {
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
      ? JSON.stringify(['pattern-set', typeof cells.id, cells.id])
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
    patternSet: String(cells.patternSet ?? ''),
    filePath: String(cells.filePath ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

export function readPatternSetFields(data: unknown, rows: PatternSetRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, PATTERN_SET_FIELDS, rows.map(row => row.cells))
}

export function patternSetDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createPatternSetDraft(
  ctx: BusinessRuntimeContext,
  row: PatternSetRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: patternSetDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readPatternSetRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: val => !validColumnValue(val, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'patternSet' && !String(val).trim()
        ? 'Pattern Set 不能为空'
        : column.key === 'filePath' && !String(val).trim()
          ? 'File Path 不能为空'
          : undefined,
  }
}

export function readPatternSetValue(row: PatternSetRow, column: BusinessColumn): ColumnValue {
  if (PATTERN_SET_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof PatternSetDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isPatternSetSelection(selection: unknown): selection is PatternSetRowSelection {
  return isObject(selection) && selection.kind === 'pattern-set-row' && typeof selection.entityId === 'string'
}

/** 为新增 Pattern Set 行生成唯一的 row-NNN 标识。 */
export function nextPatternSetRowId(rows: PatternSetRow[]): string {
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

/** 对 Pattern Set 表全量行进行规则校验（Pattern Set、File Path 非空，Pattern Set 不重名）。 */
export function validatePatternSetRows(rows: PatternSetRow[]): PatternSetIssue[] {
  const issuesByRow = new Map<string, PatternSetIssue[]>()
  const nameBuckets = new Map<string, PatternSetRow[]>()

  const pushIssue = (issue: PatternSetIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const patternSet = row.patternSet.trim()
    const filePath = row.filePath.trim()
    if (!patternSet) {
      pushIssue({
        id: `${row.key}:empty-pattern-set`,
        rowKey: row.key,
        rowNumber: row.number,
        patternSet: row.patternSet,
        filePath,
        kind: 'empty-pattern-set',
        message: 'Pattern Set 不能为空',
      })
    }
    else {
      const normalized = patternSet.toLowerCase()
      const bucket = nameBuckets.get(normalized) ?? []
      bucket.push(row)
      nameBuckets.set(normalized, bucket)
    }

    if (!filePath) {
      pushIssue({
        id: `${row.key}:empty-file-path`,
        rowKey: row.key,
        rowNumber: row.number,
        patternSet,
        filePath: row.filePath,
        kind: 'empty-file-path',
        message: 'File Path 不能为空',
      })
    }
  }

  for (const groupRows of nameBuckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const patternSet = row.patternSet.trim()
      pushIssue({
        id: `${row.key}:duplicate-pattern-set`,
        rowKey: row.key,
        rowNumber: row.number,
        patternSet,
        filePath: row.filePath.trim(),
        kind: 'duplicate-pattern-set',
        message: `Pattern Set "${patternSet}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
