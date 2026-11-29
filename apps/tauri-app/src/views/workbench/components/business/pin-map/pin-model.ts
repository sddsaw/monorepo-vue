import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { DataPath, PinRow, PinRowSelection } from './pin-table.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const PIN_FIELDS: BusinessColumn[] = [
  { key: 'groupName', title: 'Group Name', type: 'string', defaultValue: '' },
  { key: 'pinName', title: 'Pin Name', type: 'string', defaultValue: '' },
  { key: 'type', title: 'Type', type: 'string', defaultValue: '' },
  { key: 'comment', title: 'Comment', type: 'string', defaultValue: '' },
]
const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0
function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** ID 不写入源文件；有唯一业务 id 时优先使用，否则按对象身份跨组件共享。 */
export function readPinRows(data: unknown, base: DataPath): PinRow[] {
  const entries: { cells: Record<string, unknown>, path: DataPath, scope: string, mapKey?: string }[] = []
  function append(cells: unknown, path: DataPath, scope: string, mapKey?: string) {
    if (isObject(cells))
      entries.push({ cells, path, scope, mapKey })
  }
  if (isObject(data) && (Array.isArray(data.individualPins) || Array.isArray(data.pinGroups))) {
    for (const kind of ['individualPins', 'pinGroups']) {
      const items = data[kind]
      if (Array.isArray(items))
        items.forEach((item, index) => append(item, [...base, kind, index], kind))
    }
  }
  else if (Array.isArray(data)) {
    data.forEach((item, index) => append(item, [...base, index], 'array'))
  }
  else if (isObject(data)) {
    Object.entries(data).forEach(([key, value]) => append(value, [...base, key], 'map', key))
  }
  const ids = entries.map(({ cells, scope, mapKey }) => typeof cells.id === 'string' || typeof cells.id === 'number'
    ? JSON.stringify([scope, typeof cells.id, cells.id])
    : mapKey !== undefined ? JSON.stringify([scope, mapKey]) : undefined)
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
    // 已见实体保持身份；若不同旧对象带着同一逻辑 ID 合并，降级为对象身份。
    if (keyCounts.get(keys[index])! > 1)
      keys[index] = objectId(cells)
    rowKeys.set(cells, keys[index])
  })
  return entries.map(({ cells, path, mapKey }, index) => ({
    key: keys[index],
    number: index + 1,
    path,
    mapKey,
    cells,
    groupName: String(cells.groupName ?? ''),
    pinName: String(cells.pinName ?? mapKey ?? ''),
    type: String(cells.type ?? cells.pinType ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

export function readPinFields(data: unknown, rows: PinRow[]) {
  return readBusinessColumns(isObject(data) ? data : {}, PIN_FIELDS, rows.map(row => row.cells))
}

export function pinDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createPinDraft(ctx: BusinessRuntimeContext, row: PinRow, column: BusinessColumn, value: unknown, getData: (path: DataPath) => unknown): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: pinDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readPinRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: value => !validColumnValue(value, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'pinName' && !String(value).trim() ? 'Pin Name 不能为空' : undefined,
  }
}

export function readPinValue(row: PinRow, column: BusinessColumn): ColumnValue {
  if (column.key === 'pinName')
    return row.pinName
  if (column.key === 'type')
    return row.type
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isPinSelection(selection: unknown): selection is PinRowSelection {
  return isObject(selection) && selection.kind === 'pin-row' && typeof selection.entityId === 'string'
}
