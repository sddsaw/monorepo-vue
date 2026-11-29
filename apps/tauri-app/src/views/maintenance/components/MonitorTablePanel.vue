<script setup lang="ts">
import type { DataTableColumns } from 'naive-ui'
import type { CalibrationStatus, MaintenanceNode } from '../types'
import { SvgIcon } from '@sa/components'
import { NDataTable, NTag } from 'naive-ui'
import { computed, h } from 'vue'

defineOptions({
  name: 'MonitorTablePanel',
})

const props = defineProps<{
  nodes: MaintenanceNode[]
  expandedKeys: string[]
  selectedNodeId: string | null
  isRunning: boolean
  progressPercent: number
}>()

const emit = defineEmits<{
  (e: 'update:expandedKeys', keys: string[]): void
  (e: 'selectNode', nodeId: string): void
}>()

const summaryStats = computed(() => {
  let ok = 0
  let notOk = 0
  let nt = 0
  let running = 0

  function walkLeaves(list: MaintenanceNode[]) {
    for (const node of list) {
      if (node.children && node.children.length > 0) {
        walkLeaves(node.children)
      }
      else {
        if (node.status === 'OK')
          ok++
        else if (node.status === 'Not OK')
          notOk++
        else if (node.status === 'Running')
          running++
        else
          nt++
      }
    }
  }

  walkLeaves(props.nodes)
  return { ok, notOk, nt, running }
})

function statusTagType(status: CalibrationStatus): 'success' | 'error' | 'warning' | 'info' {
  if (status === 'OK')
    return 'success'
  if (status === 'Not OK')
    return 'error'
  if (status === 'Running')
    return 'info'
  return 'warning'
}

function statusDotClass(status: CalibrationStatus) {
  if (status === 'OK')
    return 'bg-success'
  if (status === 'Not OK')
    return 'bg-error'
  if (status === 'Running')
    return 'bg-primary'
  return 'bg-warning'
}

const columns = computed<DataTableColumns<MaintenanceNode>>(() => [
  {
    key: 'name',
    title: 'Board / ID / Slot / Module',
    width: 260,
    ellipsis: { tooltip: true },
    render(row) {
      return h('div', { class: 'inline-flex items-center gap-6px min-w-0 align-middle' }, [
        h('span', { class: `inline-block h-7px w-7px shrink-0 rounded-full ${statusDotClass(row.status)}` }),
        h(
          'span',
          {
            class: [
              'truncate text-ui-13',
              row.kind === 'board' ? 'font-600 text-base-text' : row.kind === 'group' ? 'font-500 text-base-text' : '',
            ],
          },
          row.name,
        ),
        row.slot
          ? h('span', { class: 'shrink-0 rounded-[var(--theme-radius)] bg-[var(--hover-color)] px-5px py-1px text-[var(--text-muted)] font-mono text-ui-12' }, row.slot)
          : null,
      ])
    },
  },
  {
    key: 'status',
    title: 'Status',
    width: 110,
    render(row) {
      return h(
        NTag,
        { size: 'small', type: statusTagType(row.status), bordered: false },
        {
          default: () => row.status,
          icon: row.status === 'Running'
            ? () => h(SvgIcon, { icon: 'ri:refresh-line', class: 'animate-spin text-ui-12' })
            : undefined,
        },
      )
    },
  },
  {
    key: 'reading',
    title: 'Temperature',
    width: 120,
    align: 'right',
    render(row) {
      const cls = row.status === 'Not OK' && row.reading !== '—'
        ? 'text-error font-600'
        : row.reading === '—'
          ? 'text-[var(--text-muted)]'
          : ''
      return h('span', { class: `font-mono tabular-nums text-ui-12 ${cls}` }, row.reading)
    },
  },
  {
    key: 'date',
    title: 'Date',
    width: 190,
    render(row) {
      return h('span', { class: 'text-[var(--text-muted)] font-mono tabular-nums text-ui-12' }, row.date)
    },
  },
  {
    key: 'nextDate',
    title: 'Next Date',
    width: 120,
    render(row) {
      const cls = row.nextDate === 'Immediate'
        ? 'text-error font-600'
        : row.nextDate === '—'
          ? 'text-[var(--text-muted)]'
          : ''
      return h('span', { class: `font-mono tabular-nums text-ui-12 ${cls}` }, row.nextDate)
    },
  },
])

function rowProps(row: MaintenanceNode) {
  return {
    class: row.id === props.selectedNodeId ? 'is-selected-row' : undefined,
    style: 'cursor: pointer;',
    onClick: () => {
      emit('selectNode', row.id)
    },
  }
}
</script>

<template>
  <section
    class="relative min-h-0 min-w-0 flex flex-col flex-1 overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)]"
    aria-label="Calibration Monitor Table"
  >
    <!-- 运行进度条（仅在执行时可见） -->
    <div
      v-if="isRunning"
      class="h-2px w-full shrink-0 overflow-hidden bg-[var(--border-color)]"
      role="progressbar"
      :aria-valuenow="progressPercent"
      aria-valuemin="0"
      aria-valuemax="100"
    >
      <div class="h-full bg-primary transition-[width] duration-180" :style="{ width: `${progressPercent}%` }" />
    </div>

    <!-- Naive UI NDataTable（与 Workbench 表格组件保持一致，支持树形展开与列宽拖拽） -->
    <div class="min-h-0 flex-1 overflow-hidden">
      <NDataTable
        :columns="columns"
        :data="nodes"
        :row-key="(row: MaintenanceNode) => row.id"
        children-key="children"
        :expanded-row-keys="expandedKeys"
        :row-props="rowProps"
        :bordered="false"
        :single-line="false"
        :theme-overrides="{ tdPaddingSmall: '4px 8px' }"
        :scroll-x="800"
        flex-height
        size="small"
        class="maintenance-data-table h-full"
        @update:expanded-row-keys="(keys) => emit('update:expandedKeys', keys.map(String))"
      />
    </div>

    <!-- 表格底部统计栏 -->
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-8px border-t border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px py-4px min-h-ui-28">
      <div class="flex flex-wrap items-center gap-8px">
        <NTag size="small" type="success" :bordered="false" class="tabular-nums">
          Passed / OK: {{ summaryStats.ok }}
        </NTag>
        <NTag size="small" type="error" :bordered="false" class="tabular-nums">
          Not OK / Failed: {{ summaryStats.notOk }}
        </NTag>
        <NTag size="small" type="warning" :bordered="false" class="tabular-nums">
          NT / Pending: {{ summaryStats.nt }}
        </NTag>
        <NTag v-if="summaryStats.running > 0" size="small" type="info" :bordered="false" class="tabular-nums">
          Running: {{ summaryStats.running }}
        </NTag>
      </div>
      <span class="shrink-0 text-[var(--text-muted)] text-ui-12">
        调用方式: 系统内置直调
      </span>
    </div>
  </section>
</template>

<style scoped>
.maintenance-data-table :deep(.n-data-table-tr.is-selected-row > .n-data-table-td) {
  background-color: var(--active-color);
}
</style>
