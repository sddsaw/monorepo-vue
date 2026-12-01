import type { BusinessRuntimeContext } from '../../../config/business/types'
import type {
  DataPath,
  TestInstanceDraft,
  TestInstanceIssue,
  TestInstanceRow,
  TestInstanceRowSelection,
} from './test-instance.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const TEST_INSTANCE_FIELDS: BusinessColumn[] = [
  { key: 'testName', title: 'Test Name', type: 'string', defaultValue: '' },
  { key: 'type', title: 'Type', type: 'string', defaultValue: '' },
  { key: 'name', title: 'Name', type: 'string', defaultValue: '' },
  { key: 'dcSpecsCategory', title: 'DC Specs Category', type: 'string', defaultValue: '' },
  { key: 'dcSpecsSelector', title: 'DC Specs Selector', type: 'string', defaultValue: '' },
  { key: 'acSpecsCategory', title: 'AC Specs Category', type: 'string', defaultValue: '' },
  { key: 'acSpecsSelector', title: 'AC Specs Selector', type: 'string', defaultValue: '' },
  { key: 'timeSets', title: 'Time Sets', type: 'string', defaultValue: '' },
  { key: 'pinLevels', title: 'Pin Levels', type: 'string', defaultValue: '' },
  { key: 'mixedSignalTiming', title: 'Mixed Signal Timing', type: 'string', defaultValue: '' },
  { key: 'overlay', title: 'Overlay', type: 'string', defaultValue: '' },
  { key: 'arguments', title: 'Arguments', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]

export const TEST_INSTANCE_TYPES = ['CSharp', 'VBT', 'Custom']

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `test-instance-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 testinstance 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readTestInstanceRows(data: unknown, base: DataPath): TestInstanceRow[] {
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
      ? JSON.stringify(['test-instance', typeof cells.id, cells.id])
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
    testName: String(cells.testName ?? ''),
    type: String(cells.type ?? ''),
    name: String(cells.name ?? ''),
    dcSpecsCategory: String(cells.dcSpecsCategory ?? ''),
    dcSpecsSelector: String(cells.dcSpecsSelector ?? ''),
    acSpecsCategory: String(cells.acSpecsCategory ?? ''),
    acSpecsSelector: String(cells.acSpecsSelector ?? ''),
    timeSets: String(cells.timeSets ?? ''),
    pinLevels: String(cells.pinLevels ?? ''),
    mixedSignalTiming: String(cells.mixedSignalTiming ?? ''),
    overlay: String(cells.overlay ?? ''),
    arguments: String(cells.arguments ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

export function readTestInstanceFields(data: unknown, rows: TestInstanceRow[]): BusinessColumn[] {
  return readBusinessColumns(isObject(data) ? data : {}, TEST_INSTANCE_FIELDS, rows.map(row => row.cells))
}

export function testInstanceDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createTestInstanceDraft(
  ctx: BusinessRuntimeContext,
  row: TestInstanceRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: testInstanceDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readTestInstanceRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: value => !validColumnValue(value, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'testName' && !String(value).trim()
        ? 'Test Name 不能为空'
        : column.key === 'type' && !String(value).trim()
          ? 'Type 不能为空'
          : undefined,
  }
}

export function readTestInstanceValue(row: TestInstanceRow, column: BusinessColumn): ColumnValue {
  if (TEST_INSTANCE_FIELDS.some(field => field.key === column.key))
    return row[column.key as keyof TestInstanceDraft]
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isTestInstanceSelection(selection: unknown): selection is TestInstanceRowSelection {
  return isObject(selection) && selection.kind === 'test-instance-row' && typeof selection.entityId === 'string'
}

/** 为新增 Test Instance 行生成唯一的 row-NNN 标识。 */
export function nextTestInstanceRowId(rows: TestInstanceRow[]): string {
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

/** 对 Test Instance 表全量行进行规则校验（Test Name 必填/重名、Type 必填）。 */
export function validateTestInstanceRows(rows: TestInstanceRow[]): TestInstanceIssue[] {
  const issuesByRow = new Map<string, TestInstanceIssue[]>()
  const nameBuckets = new Map<string, TestInstanceRow[]>()

  const pushIssue = (issue: TestInstanceIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const trimmedName = row.testName.trim()
    const trimmedType = row.type.trim()
    if (!trimmedName) {
      pushIssue({
        id: `${row.key}:empty-test-name`,
        rowKey: row.key,
        rowNumber: row.number,
        testName: row.testName,
        type: trimmedType,
        kind: 'empty-test-name',
        message: 'Test Name 不能为空',
      })
    }
    else {
      const normalized = trimmedName.toLowerCase()
      const bucket = nameBuckets.get(normalized) ?? []
      bucket.push(row)
      nameBuckets.set(normalized, bucket)
    }

    if (!trimmedType) {
      pushIssue({
        id: `${row.key}:empty-type`,
        rowKey: row.key,
        rowNumber: row.number,
        testName: trimmedName,
        type: row.type,
        kind: 'empty-type',
        message: 'Type 不能为空',
      })
    }
  }

  for (const groupRows of nameBuckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const trimmedName = row.testName.trim()
      pushIssue({
        id: `${row.key}:duplicate-test-name`,
        rowKey: row.key,
        rowNumber: row.number,
        testName: trimmedName,
        type: row.type.trim(),
        kind: 'duplicate-test-name',
        message: `Test Name "${trimmedName}" 重复`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
