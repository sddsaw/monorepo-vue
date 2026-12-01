import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { ChannelIssue, ChannelRow, ChannelRowSelection, DataPath } from './channel-table.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import type { FieldDraft } from '@/store/modules/tp'
import { isObject, readBusinessColumns, validColumnValue } from '@/core/table-columns'

export const CHANNEL_CORE_FIELDS: BusinessColumn[] = [
  { key: 'pinName', title: 'Pin Name', type: 'string', defaultValue: '' },
  { key: 'packagePin', title: 'Package Pin', type: 'string', defaultValue: '' },
  { key: 'type', title: 'Type', type: 'string', defaultValue: '' },
]

export const CHANNEL_COMMENT_FIELD: BusinessColumn = {
  key: 'comment',
  title: 'Comment',
  type: 'string',
  defaultValue: '',
}

export const CHANNEL_IO_TYPES = ['I/O', 'I/O_DDR', 'I/O_MUX', 'I/O_DDR_MUX', 'Input', 'Output'] as const
export const CHANNEL_POWER_TYPES = ['DPS', 'DPSMerged2', 'DPSMerged4', 'DPSMerged8', 'DPSMerged16', 'HVDPS'] as const
export const CHANNEL_PIN_TYPES = [...CHANNEL_IO_TYPES, ...CHANNEL_POWER_TYPES]
const CHANNEL_PIN_TYPE_SET = new Set<string>(CHANNEL_PIN_TYPES)
const CHINESE_CHAR_RE = /[\u4E00-\u9FFF\u3400-\u4DBF\uF900-\uFAFF]/

const objectIds = new WeakMap<object, string>()
const rowKeys = new WeakMap<object, string>()
let nextId = 0

function objectId(record: object) {
  let id = objectIds.get(record)
  if (!id) {
    id = `channel-object:${++nextId}`
    objectIds.set(record, id)
  }
  return id
}

/** 读取 channelmap 数据行；支持 `{ data: [...] }` 包装格式或直接数组。 */
export function readChannelRows(data: unknown, base: DataPath): ChannelRow[] {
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
      ? JSON.stringify(['channel', typeof cells.id, cells.id])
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
    pinName: String(cells.pinName ?? ''),
    packagePin: String(cells.packagePin ?? ''),
    type: String(cells.type ?? ''),
    comment: String(cells.comment ?? ''),
  }))
}

/** 读取 config.SiteCount（支持 SiteCount / siteCount），未配置时返回 undefined。 */
export function readSiteCount(data: unknown): number | undefined {
  if (!isObject(data) || !isObject(data.config))
    return undefined
  const raw = data.config.SiteCount ?? data.config.siteCount
  if (typeof raw === 'number' && Number.isFinite(raw))
    return Math.max(0, Math.floor(raw))
  if (typeof raw === 'string' && raw.trim() && Number.isFinite(Number(raw)))
    return Math.max(0, Math.floor(Number(raw)))
  return undefined
}

/** 根据 config.SiteCount 动态生成 site_0 .. site_{SiteCount-1}；仅在未配置 SiteCount 时从已有行推断。 */
export function readSiteKeys(data: unknown, rows: ChannelRow[]): string[] {
  const configuredCount = readSiteCount(data)
  if (configuredCount !== undefined)
    return Array.from({ length: configuredCount }, (_, i) => `site_${i}`)

  const keys = new Set<string>()
  for (const row of rows) {
    for (const key of Object.keys(row.cells)) {
      if (/^site_\d+$/i.test(key))
        keys.add(key)
    }
  }

  return Array.from(keys).sort((a, b) => {
    const aNum = Number(a.replace(/^site_/i, ''))
    const bNum = Number(b.replace(/^site_/i, ''))
    return aNum - bNum
  })
}

export function formatSiteTitle(siteKey: string): string {
  const match = /^site_(\d+)$/i.exec(siteKey)
  return match ? `Site ${match[1]}` : siteKey
}

/** 生成新增最后一列 Site 的原子变更（SiteCount + 1 并为各行补齐新站点字段）。 */
export function buildAddSiteChanges(data: Record<string, unknown>, basePath: DataPath, currentCount: number) {
  const nextCount = Math.max(0, currentCount) + 1
  const newSiteKey = `site_${nextCount - 1}`
  const nextConfig = {
    ...(isObject(data.config) ? data.config : {}),
    SiteCount: nextCount,
  }
  const changes: { dataPath: DataPath, field: string, value: unknown }[] = [
    { dataPath: basePath, field: 'config', value: nextConfig },
  ]
  if (Array.isArray(data.data)) {
    const nextRows = data.data.map(row =>
      isObject(row) && !Object.hasOwn(row, newSiteKey) ? { ...row, [newSiteKey]: '' } : row,
    )
    changes.push({ dataPath: basePath, field: 'data', value: nextRows })
  }
  return changes
}

/** 生成删除最后一列 Site 的原子变更（最少保留 1 个站点，并清理各行末位站点字段）。 */
export function buildRemoveLastSiteChanges(data: Record<string, unknown>, basePath: DataPath, currentCount: number) {
  if (currentCount <= 1)
    return []
  const nextCount = currentCount - 1
  const removedKey = `site_${nextCount}`
  const nextConfig = {
    ...(isObject(data.config) ? data.config : {}),
    SiteCount: nextCount,
  }
  const changes: { dataPath: DataPath, field: string, value: unknown }[] = [
    { dataPath: basePath, field: 'config', value: nextConfig },
  ]
  if (Array.isArray(data.data)) {
    const nextRows = data.data.map((row) => {
      if (!isObject(row) || !Object.hasOwn(row, removedKey))
        return row
      const { [removedKey]: _, ...rest } = row
      return rest
    })
    changes.push({ dataPath: basePath, field: 'data', value: nextRows })
  }
  return changes
}

export function readChannelFields(data: unknown, rows: ChannelRow[]): BusinessColumn[] {
  const configuredCount = readSiteCount(data)
  const siteColumns: BusinessColumn[] = readSiteKeys(data, rows).map(key => ({
    key,
    title: formatSiteTitle(key),
    type: 'string',
    defaultValue: '',
  }))
  const base = [...CHANNEL_CORE_FIELDS, ...siteColumns, CHANNEL_COMMENT_FIELD]
  const columns = readBusinessColumns(isObject(data) ? data : {}, base, rows.map(row => row.cells))
  if (configuredCount === undefined)
    return columns
  // 当 config.SiteCount 明确指定时，过滤掉超出 SiteCount 范围的残留 site_N 列
  return columns.filter((column) => {
    const match = /^site_(\d+)$/i.exec(column.key)
    return !match || Number(match[1]) < configuredCount
  })
}

export function channelDraftId(ctx: BusinessRuntimeContext, entityId: string, field: string) {
  return JSON.stringify([ctx.session, ctx.tab.id, entityId, field])
}

export function createChannelDraft(
  ctx: BusinessRuntimeContext,
  row: ChannelRow,
  column: BusinessColumn,
  value: unknown,
  getData: (path: DataPath) => unknown,
): FieldDraft {
  const base = [...ctx.dataPath]
  return {
    id: channelDraftId(ctx, row.key, column.key),
    tabId: ctx.tab.id,
    session: ctx.session,
    resolvePath: () => readChannelRows(getData(base), base).find(item => item.key === row.key)?.path,
    field: column.key,
    value,
    baseValue: row.cells[column.key],
    validate: value => !validColumnValue(value, column.type)
      ? `请输入有效的 ${column.title}`
      : column.key === 'pinName' && !String(value).trim()
        ? 'Pin Name 不能为空'
        : column.key === 'type' && !String(value).trim()
          ? 'Type 不能为空'
          : undefined,
  }
}

export function readChannelValue(row: ChannelRow, column: BusinessColumn): ColumnValue {
  if (column.key === 'pinName')
    return row.pinName
  if (column.key === 'packagePin')
    return row.packagePin
  if (column.key === 'type')
    return row.type
  if (column.key === 'comment')
    return row.comment
  return (row.cells[column.key] ?? column.defaultValue) as ColumnValue
}

export function isChannelSelection(selection: unknown): selection is ChannelRowSelection {
  return isObject(selection) && selection.kind === 'channel-row' && typeof selection.entityId === 'string'
}

/** 为新增行生成唯一的 row-NNN 标识。 */
export function nextChannelRowId(rows: ChannelRow[]): string {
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

/** 对通道映射表全量行进行规则校验（Pin Name 必填/重名、Type 必填/枚举、同 Site 通道冲突）。 */
export function validateChannelRows(rows: ChannelRow[], siteKeys: string[]): ChannelIssue[] {
  const issuesByRow = new Map<string, ChannelIssue[]>()
  const pinNameBuckets = new Map<string, ChannelRow[]>()
  const channelBuckets = new Map<string, { siteKey: string, channel: string, rows: ChannelRow[] }>()

  const pushIssue = (issue: ChannelIssue) => {
    const list = issuesByRow.get(issue.rowKey) ?? []
    list.push(issue)
    issuesByRow.set(issue.rowKey, list)
  }

  for (const row of rows) {
    const trimmedName = row.pinName.trim()
    if (!trimmedName) {
      pushIssue({
        id: `${row.key}:empty-pin-name`,
        rowKey: row.key,
        rowNumber: row.number,
        pinName: row.pinName,
        kind: 'empty-pin-name',
        message: 'Pin Name 不能为空',
      })
    }
    else {
      const normalized = trimmedName.toLowerCase()
      const bucket = pinNameBuckets.get(normalized) ?? []
      bucket.push(row)
      pinNameBuckets.set(normalized, bucket)
    }

    const trimmedType = row.type.trim()
    if (!trimmedType) {
      pushIssue({
        id: `${row.key}:empty-type`,
        rowKey: row.key,
        rowNumber: row.number,
        pinName: trimmedName,
        kind: 'empty-type',
        message: 'Type 不能为空',
      })
    }
    else if (!CHANNEL_PIN_TYPE_SET.has(trimmedType)) {
      pushIssue({
        id: `${row.key}:invalid-type`,
        rowKey: row.key,
        rowNumber: row.number,
        pinName: trimmedName,
        kind: 'invalid-type',
        message: `Type "${trimmedType}" 不在枚举范围内`,
      })
    }

    for (const siteKey of siteKeys) {
      const raw = row.cells[siteKey]
      const channel = typeof raw === 'string' ? raw.trim() : raw === undefined || raw === null ? '' : String(raw).trim()
      if (!channel) {
        pushIssue({
          id: `${row.key}:empty-channel:${siteKey}`,
          rowKey: row.key,
          rowNumber: row.number,
          pinName: trimmedName,
          siteKey,
          kind: 'empty-channel',
          message: `${formatSiteTitle(siteKey)} 不能为空`,
        })
        continue
      }
      if (CHINESE_CHAR_RE.test(channel)) {
        pushIssue({
          id: `${row.key}:chinese-channel:${siteKey}`,
          rowKey: row.key,
          rowNumber: row.number,
          pinName: trimmedName,
          siteKey,
          channel,
          kind: 'chinese-channel',
          message: `${formatSiteTitle(siteKey)} 不能包含中文`,
        })
      }
      const bucketKey = `${siteKey}:${channel.toLowerCase()}`
      const bucket = channelBuckets.get(bucketKey) ?? { siteKey, channel, rows: [] }
      bucket.rows.push(row)
      channelBuckets.set(bucketKey, bucket)
    }
  }

  for (const groupRows of pinNameBuckets.values()) {
    if (groupRows.length < 2)
      continue
    for (const row of groupRows) {
      const trimmedName = row.pinName.trim()
      pushIssue({
        id: `${row.key}:duplicate-pin-name`,
        rowKey: row.key,
        rowNumber: row.number,
        pinName: trimmedName,
        kind: 'duplicate-pin-name',
        message: `Pin Name "${trimmedName}" 重复`,
      })
    }
  }

  for (const { siteKey, channel, rows: conflictRows } of channelBuckets.values()) {
    if (conflictRows.length < 2)
      continue
    const siteLabel = formatSiteTitle(siteKey)
    for (const row of conflictRows) {
      pushIssue({
        id: `${row.key}:duplicate-channel:${siteKey}`,
        rowKey: row.key,
        rowNumber: row.number,
        pinName: row.pinName.trim(),
        siteKey,
        channel,
        kind: 'duplicate-channel',
        message: `${siteLabel} 中通道 "${channel}" 重复分配`,
      })
    }
  }

  return rows.flatMap(row => issuesByRow.get(row.key) ?? [])
}
