<script setup lang="ts">
import type { DataTableInst } from 'naive-ui'
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { PinDraft, PinKind, PinRow, PinRowSelection } from './pin-table.types'
import type { BusinessColumn, BusinessTableConfig, ColumnValue } from '@/core/table-columns'
import { TableHeaderOperation } from '@sa/components'
import { useElementSize } from '@vueuse/core'
import { NButton, NCard, NDataTable, NPopconfirm, NTag } from 'naive-ui'
import { computed, h, nextTick, onBeforeUnmount, onMounted, reactive, useTemplateRef, watch } from 'vue'
import UnifiedSearchBar from '@/components/UnifiedSearchBar/index.vue'
import { isObject } from '@/core/table-columns'
import { useNaiveTable, useTableOperate } from '@/hooks/common/table'
import { useThemeStore } from '@/store/modules/theme'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchTabStateStore } from '@/store/modules/workbenchTabState'
import { getTypographyTheme } from '@/theme/typography'
import { createPinDraft, pinDraftId, PIN_FIELDS as pinFields, readPinFields, readPinRows, validatePinRows } from './pin-model'
import PinTableAddDialog from './PinTableAddDialog.vue'
import PinTableCell from './PinTableCell.vue'

defineOptions({ name: 'PinTableEditor' })
const props = defineProps<{
  runtime?: BusinessRuntimeContext
  revision?: number
  data?: Record<string, unknown>
  dataPath?: (string | number)[]
  tableConfig?: BusinessTableConfig
  viewMode?: string
  selection?: PinRowSelection | null
  setSelection?: (next: PinRowSelection | null) => void
}>()

const store = useTpStore()
const themeStore = useThemeStore()
// X virtualization cannot measure variable-height cells. Account for the tallest
// editor (small control + 8px editor inset + 8px td padding + 1px border).
const tableRowHeight = computed(() => Number.parseFloat(getTypographyTheme(themeStore.fontSize).heightSmall) + 17)
const tabState = useWorkbenchTabStateStore()
const ui = props.runtime ? tabState.getUiState(props.runtime.tab.id, 'pin-table') : reactive<Record<string, unknown>>({})
const search = computed({
  get: () => String(ui.search ?? ''),
  set: (value) => {
    ui.search = value
  },
})
const searchColumn = computed({
  get: () => String(ui.searchColumn ?? 'all'),
  set: (value) => {
    ui.searchColumn = value
  },
})
const selectedKey = computed(() => props.selection?.entityId)

const source = computed(() => {
  void store.dataRevision
  return props.data
})
const supportsColumns = computed(() => {
  void store.dataRevision
  return isObject(source.value) && (Array.isArray(source.value.individualPins) || Array.isArray(source.value.pinGroups))
})
const canEdit = computed(() => {
  void store.dataRevision
  const path = props.dataPath
  return (!props.runtime || props.runtime.session === store.projectSession) && path !== undefined && store.getItemData(path) === source.value && (isObject(source.value) || Array.isArray(source.value))
})
const allRows = computed<PinRow[]>(() => {
  void props.revision
  void store.dataRevision
  return readPinRows(source.value, props.dataPath ?? [])
})
const fields = computed(() => readPinFields(source.value, allRows.value))
const issues = computed(() => validatePinRows(allRows.value, props.dataPath ?? []))
const issueRowKeys = computed(() => new Set(issues.value.map(issue => issue.rowKey)))
const rows = computed(() => {
  const query = search.value.trim().toLowerCase()
  if (!query)
    return allRows.value
  const columns = searchColumn.value === 'all' ? fields.value : fields.value.filter(field => field.key === searchColumn.value)
  return allRows.value.filter(row => columns.some(column => String(
    pinFields.some(field => field.key === column.key) ? row[column.key as keyof PinDraft] : row.cells[column.key] ?? column.defaultValue,
  ).toLowerCase().includes(query)))
})

function fieldEditor(row: PinRow, column: BusinessColumn) {
  const ctx: BusinessRuntimeContext = props.runtime ?? {
    tab: { id: `pin-table:${JSON.stringify(props.dataPath)}`, label: 'Pin Table', componentKey: 'PinTable', dataPath: props.dataPath ?? [] },
    data: props.data ?? {},
    dataPath: props.dataPath ?? [],
    revision: store.dataRevision,
    session: store.projectSession,
    viewMode: props.viewMode ?? '',
    selection: null,
    setSelection() {},
    updateField: () => false,
  }
  const id = pinDraftId(ctx, row.key, column.key)
  const baseValue = row.cells[column.key]
  return {
    stage(value: unknown) {
      if (column.type === 'number' && typeof value === 'string' && value.trim() && Number.isFinite(Number(value)))
        value = Number(value)
      if (column.type === 'boolean' && typeof value === 'string')
        value = value === 'true'
      store.stageDraft({ ...createPinDraft(ctx, row, column, value, store.getItemData), baseValue })
    },
    commit: () => store.flushDrafts(ctx.tab.id, id),
    cancel: () => store.discardDrafts(ctx.tab.id, id),
    error: () => store.getDraftError(ctx.tab.id, id),
  }
}

function deleteRows(rowKeys: string[]) {
  if (!canEdit.value || !rowKeys.length || !store.flushDrafts(props.runtime?.tab.id))
    return
  const selected = new Set(rowKeys)
  const path = props.dataPath!
  const data = source.value
  if (supportsColumns.value && isObject(data)) {
    const changes = []
    for (const kind of ['individualPins', 'pinGroups'] as const) {
      const items = data[kind]
      const indices = new Set(allRows.value.filter(row => selected.has(row.key) && row.path[path.length] === kind).map(row => row.path.at(-1)))
      if (Array.isArray(items) && indices.size)
        changes.push({ dataPath: path, field: kind, value: items.filter((_, index) => !indices.has(index)) })
    }
    store.applyChanges(changes, { session: props.runtime?.session })
  }
  else if (path.length) {
    const removed = new Set(allRows.value.filter(row => selected.has(row.key)).map(row => row.path.at(-1)))
    const value = Array.isArray(data) ? data.filter((_, index) => !removed.has(index)) : Object.fromEntries(Object.entries(data ?? {}).filter(([key]) => !removed.has(key)))
    store.applyChanges([{ dataPath: path.slice(0, -1), field: String(path.at(-1)), value }], { session: props.runtime?.session })
  }
}

function addRow(draft: PinDraft, kind: PinKind) {
  if (!canEdit.value || !supportsColumns.value)
    return
  if (!draft.pinName.trim() || (kind === 'pinGroups' && !draft.groupName.trim()))
    throw new Error('请填写 Pin Name；分组管脚还需要 Group Name')
  const data = source.value as Record<string, unknown>
  const defaults = Object.fromEntries(fields.value.map(field => [field.key, field.defaultValue]))
  const existing = Array.isArray(data[kind]) ? data[kind] : []
  store.applyChanges([{ dataPath: props.dataPath!, field: kind, value: [...existing, { ...defaults, ...draft, pinName: draft.pinName.trim() }] }], { session: props.runtime?.session })
}

const searchOptions = computed(() => [{ label: 'All Columns', value: 'all' }, ...fields.value.map(field => ({ label: field.title, value: field.key }))])
const pinTypes = ['Input', 'Output', 'I/O', 'Power', 'Ground', 'Analog', 'Digital', 'BIDIR', 'RF']

function selectRow(row: PinRow) {
  store.flushDrafts(props.runtime?.tab.id)
  props.setSelection?.({ kind: 'pin-row', entityId: row.key })
}

function clearSelection() {
  if (!selectedKey.value)
    return
  store.flushDrafts(props.runtime?.tab.id)
  props.setSelection?.(null)
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || !selectedKey.value)
    return
  if (event.target instanceof Element && event.target.closest('.n-base-select-menu, .n-modal, input, textarea, [contenteditable="true"]'))
    return
  clearSelection()
}

function handleContainerClick(event: MouseEvent) {
  if (!selectedKey.value || !(event.target instanceof Element))
    return
  if (event.target.closest('.n-data-table-tr, [data-pin-row-key], button, input, a, .n-select, .n-input, .n-popconfirm, .n-data-table-th, .n-checkbox'))
    return
  clearSelection()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
})

// 仅在已选中行被删除或数据切换导致不存在时清空，默认保持未选中以展示概览态。
watch(allRows, (currentRows) => {
  if (selectedKey.value && !currentRows.some(row => row.key === selectedKey.value))
    props.setSelection?.(null)
})

function renderCell(row: PinRow, column: BusinessColumn) {
  const field = column.key
  const value = pinFields.some(item => item.key === field) ? row[field as keyof typeof row] : row.cells[field]
  return h(PinTableCell, {
    value: (value ?? column.defaultValue) as ColumnValue,
    valueType: column.type,
    label: `${column.title} ${row.number}`,
    disabled: !canEdit.value,
    required: field === 'pinName',
    options: field === 'type' ? [...new Set([...pinTypes, row.type].filter(Boolean))].map(value => ({ label: value, value })) : column.type === 'boolean' ? [{ label: 'false', value: 'false' }, { label: 'true', value: 'true' }] : undefined,
    onActivate: () => {
      selectRow(row)
    },
    editor: fieldEditor(row, column),
    pending: props.runtime ? store.fieldDrafts.has(pinDraftId(props.runtime, row.key, column.key)) : undefined,
  })
}

const { columns, data: tableRows, scrollX, columnChecks, loading, getData, reloadColumns } = useNaiveTable<PinRow[], PinRow>({
  api: async () => rows.value,
  transform: result => result,
  immediate: false,
  columns: () => [
    { type: 'selection', width: 42, fixed: 'left', disabled: () => !canEdit.value },
    { key: 'number', title: '#', width: 52, fixed: 'left', align: 'center' },
    ...fields.value.map(field => ({
      key: field.key,
      title: field.title,
      width: field.key === 'comment' ? 280 : 180,
      render: (row: PinRow) => renderCell(row, field),
    })),
    {
      key: 'operate',
      title: '操作',
      width: 80,
      fixed: 'right',
      align: 'center',
      render: row => h(NPopconfirm, { onPositiveClick: () => remove([row.key]) }, {
        default: () => `确认删除管脚 ${row.pinName}？`,
        trigger: () => h(NButton, { size: 'small', type: 'error', ghost: true, disabled: !canEdit.value }, { default: () => '删除' }),
      }),
    },
  ],
})
// Naive UI's virtual spacer assumes fixed columns occupy contiguous ends.
// Preserve the settings order within each region when a user pins/reorders a column.
const tableColumns = computed(() => [
  ...columns.value.filter(column => column.fixed === 'left'),
  ...columns.value.filter(column => !column.fixed),
  ...columns.value.filter(column => column.fixed === 'right'),
])
// 列设置只展示名称，并保留组件库原本可写的勾选/固定状态。
watch(columnChecks, (checks) => {
  for (const check of checks) {
    const field = fields.value.find(field => field.key === check.key)
    if (field)
      check.title = field.title
  }
}, { immediate: true })
watch(() => JSON.stringify(fields.value), () => {
  const previous = columnChecks.value
  reloadColumns()
  // 值变化不重建列；仅重命名时也保留用户在列设置中调整的顺序。
  if (previous.length === columnChecks.value.length && previous.every(item => columnChecks.value.some(column => column.key === item.key))) {
    const updated = new Map(columnChecks.value.map(column => [column.key, column]))
    columnChecks.value = previous.map(column => updated.get(column.key)!)
  }
})
const { checkedRowKeys, drawerVisible, handleAdd } = useTableOperate(tableRows, 'key', getData)
const tableContainer = useTemplateRef<HTMLElement>('tableContainer')
const dataTableRef = useTemplateRef<DataTableInst>('dataTable')
const listContainerRef = useTemplateRef<HTMLElement>('listContainer')
const { width: tableWidth } = useElementSize(tableContainer)
// Naive UI 的 virtual-scroll-x 会按固定像素宽渲染表体，当总列宽小于容器宽时表头会被拉伸导致错列；
// 仅在总列宽确实超出容器内部宽度时开启 virtual-scroll-x，此时原生表头 min-width 等于 scrollX，与表体像素级对齐。
// 保留原生表头；横向虚拟表体仅在溢出时按相同数值列宽布局。
const enableVirtualX = computed(() => {
  const totalWidth = Number(scrollX.value) || 0
  return tableWidth.value > 0 && totalWidth > tableWidth.value - 2
})
watch(rows, (value) => {
  tableRows.value = value
}, { immediate: true })
watch(allRows, (currentRows) => {
  if (!checkedRowKeys.value.length)
    return
  const validKeys = new Set(currentRows.map(row => row.key))
  checkedRowKeys.value = checkedRowKeys.value.filter(key => validKeys.has(String(key)))
})

function remove(keys: string[]) {
  deleteRows(keys)
  checkedRowKeys.value = []
}
function submitAdd(draft: PinDraft, kind: 'individualPins' | 'pinGroups') {
  try {
    addRow(draft, kind)
    drawerVisible.value = false
  }
  catch (error) {
    window.$message?.error(error instanceof Error ? error.message : String(error))
  }
}

async function scrollToRow(rowKey: string) {
  if (!rowKey || !allRows.value.some(row => row.key === rowKey))
    return
  if (!rows.value.some(row => row.key === rowKey)) {
    search.value = ''
    searchColumn.value = 'all'
    await nextTick()
  }
  await nextTick()
  const index = tableRows.value.findIndex(row => row.key === rowKey)
  if (index < 0)
    return
  if (props.viewMode === 'list') {
    const el = listContainerRef.value?.querySelector<HTMLElement>(`[data-pin-row-key="${CSS.escape(rowKey)}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    return
  }
  dataTableRef.value?.scrollTo({
    top: Math.max(0, (index - 2) * tableRowHeight.value),
    behavior: 'smooth',
  })
}

watch(
  () => [props.selection?.entityId, props.selection?.scrollRequest] as const,
  ([entityId, scrollRequest]) => {
    if (entityId && scrollRequest)
      void scrollToRow(entityId)
  },
  { immediate: true },
)
</script>

<template>
  <section class="pin-table-editor h-full min-h-0 min-w-0 select-text text-base-text" aria-label="Pin Table" @click="handleContainerClick">
    <NCard
      size="small"
      :bordered="false"
      class="h-full min-h-0 flex flex-col"
      header-class="flex-wrap gap-8px"
      content-class="min-h-0 flex flex-col flex-1 !pt-8px"
    >
      <template #header>
        <div class="flex items-center gap-8px">
          <h2 class="font-600 text-ui-14">
            PIN TABLE
          </h2>
          <NTag v-if="issues.length" type="error" size="small" :bordered="false">
            {{ issues.length }} 个校验问题
          </NTag>
        </div>
      </template>
      <template #header-extra>
        <div class="flex flex-wrap items-center gap-8px">
          <UnifiedSearchBar
            v-model:column="searchColumn"
            v-model:search="search"
            :options="searchOptions"
            input-aria-label="搜索管脚"
            class="!min-w-200px !w-280px !flex-none"
          />
          <TableHeaderOperation v-model:columns="columnChecks" :disabled-delete="!checkedRowKeys.length" :loading="loading" @add="handleAdd" @delete="remove(checkedRowKeys)" @refresh="getData" />
        </div>
      </template>
      <div v-if="viewMode === 'list'" ref="listContainer" class="min-h-0 flex flex-col flex-1 gap-8px overflow-y-auto">
        <div
          v-if="!tableRows.length"
          class="border border-[var(--border-color)] rounded-[var(--theme-radius)] py-24px text-center text-[var(--text-muted)] text-ui-13"
        >
          {{ search ? '没有匹配的管脚' : '暂无管脚数据' }}
        </div>
        <div
          v-for="row in tableRows"
          :key="row.key"
          :data-pin-row-key="row.key"
          class="flex cursor-pointer items-center justify-between gap-12px border rounded-[var(--theme-radius)] px-12px py-8px transition-colors"
          :class="row.key === selectedKey
            ? 'border-primary bg-primary/10'
            : issueRowKeys.has(row.key)
              ? 'border-error/60 bg-error/10 hover:bg-error/15'
              : 'border-[var(--border-color)] bg-container hover:bg-[var(--hover-color)]'"
          @click="selectRow(row)"
        >
          <div class="min-w-0 flex flex-wrap items-center gap-x-16px gap-y-4px">
            <span class="text-[var(--text-muted)] font-mono text-ui-12">#{{ row.number }}</span>
            <span class="text-base-text font-600 text-ui-13">{{ row.pinName || '-' }}</span>
            <span v-if="row.groupName" class="rounded bg-[var(--hover-color)] px-6px py-1px text-[var(--text-muted)] text-ui-11">
              {{ row.groupName }}
            </span>
            <span v-if="row.type" class="rounded bg-primary/10 px-6px py-1px text-primary font-mono text-ui-11">
              {{ row.type }}
            </span>
            <span v-if="row.comment" class="truncate text-[var(--text-muted)] text-ui-12">
              {{ row.comment }}
            </span>
          </div>
          <NPopconfirm @positive-click="remove([row.key])">
            <template #trigger>
              <NButton size="small" type="error" ghost :disabled="!canEdit" @click.stop>
                删除
              </NButton>
            </template>
            确认删除管脚 {{ row.pinName }}？
          </NPopconfirm>
        </div>
      </div>
      <div v-else ref="tableContainer" class="min-h-0 flex flex-col flex-1">
        <NDataTable
          ref="dataTable"
          v-model:checked-row-keys="checkedRowKeys"
          class="min-h-0 flex-1"
          :class="{ 'pin-table-virtual-x': enableVirtualX }"
          :columns="tableColumns"
          :data="tableRows"
          :row-key="(row: PinRow) => row.key"
          :row-class-name="(row: PinRow) => [row.key === selectedKey ? 'pin-row-selected' : '', issueRowKeys.has(row.key) ? 'pin-row-error' : ''].filter(Boolean).join(' ')"
          :row-props="(row: PinRow) => ({ 'onClick': () => { selectRow(row) }, 'aria-selected': row.key === selectedKey, 'style': { height: `${tableRowHeight}px` } })"
          :scroll-x="scrollX"
          flex-height
          virtual-scroll
          :virtual-scroll-x="enableVirtualX"
          :min-row-height="tableRowHeight"
          :theme-overrides="{ tdPaddingSmall: '4px 8px' }"
          :single-line="false"
          :bordered="true"
          size="small"
        >
          <template #empty>
            {{ search ? '没有匹配的管脚' : '暂无管脚数据' }}
          </template>
        </NDataTable>
      </div>
      <PinTableAddDialog v-model:show="drawerVisible" @submit="submitAdd" />
    </NCard>
  </section>
</template>

<style scoped>
/* Absolute virtual divs inside a native tr create an anonymous table cell.
   Lay out virtual rows explicitly so it cannot add an extra column/scroll range. */
.pin-table-virtual-x :deep(.v-vl-visible-items),
.pin-table-virtual-x :deep(.n-data-table-tbody) { display: block; }
.pin-table-virtual-x :deep(.v-vl-visible-items > colgroup) { display: none; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-tr) { display: flex; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-td) { display: flex; flex-shrink: 0; align-items: center; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-tr > td:not([data-col-key])) { flex: 1; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-td--fixed-right) { margin-left: auto; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-td--fixed-right ~ .n-data-table-td--fixed-right) { margin-left: 0; }
.pin-table-virtual-x :deep(.v-vl .n-data-table-td--center-align),
.pin-table-virtual-x :deep(.v-vl .n-data-table-td--selection) { justify-content: center; }

:deep(.pin-row-error > td) {
  background-color: rgb(241 76 76 / 0.1) !important;
}

:deep(.pin-row-selected > td) {
  background-color: var(--active-color) !important;
}
</style>
