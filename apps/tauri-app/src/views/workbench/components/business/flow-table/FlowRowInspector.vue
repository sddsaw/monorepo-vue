<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { FlowRowSelection } from './flow-table.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import { SvgIcon } from '@sa/components'
import { NButton, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed, onBeforeUnmount, watch } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import {
  createFlowDraft,
  FLOW_OPCODES,
  FLOW_RESULTS,
  flowDraftId,
  readFlowFields,
  readFlowRows,
  readFlowValue,
} from './flow-model'
import FlowSheetOverview from './FlowSheetOverview.vue'

const props = defineProps<{
  rowSelection?: FlowRowSelection | null
  runtime: BusinessRuntimeContext
  revision?: number
}>()

const tpStore = useTpStore()
const rows = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readFlowRows(props.runtime.data, props.runtime.dataPath)
})
const fields = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readFlowFields(props.runtime.data, rows.value)
})
const selectedRow = computed(() => rows.value.find(row => row.key === props.rowSelection?.entityId))
const rowRecord = computed(() => selectedRow.value?.cells)
const canEdit = computed(() => tpStore.projectSession === props.runtime.session
  && tpStore.getItemData(props.runtime.dataPath) === props.runtime.data)

let commitTimer: ReturnType<typeof setTimeout> | undefined
function flushPendingCommits() {
  clearTimeout(commitTimer)
  commitTimer = undefined
  return tpStore.flushDrafts(props.runtime.tab.id)
}
watch(() => props.rowSelection?.entityId, flushPendingCommits)
onBeforeUnmount(() => {
  clearTimeout(commitTimer)
  flushPendingCommits()
})

function getFieldValue(column: BusinessColumn): ColumnValue | null {
  const row = selectedRow.value
  if (!row || !column)
    return ''
  const draft = tpStore.fieldDrafts.get(flowDraftId(props.runtime, row.key, column.key))
  return draft ? draft.value as ColumnValue | null : readFlowValue(row, column)
}

function getSelectOptions(key: string, current: string) {
  const presets = key === 'opcode' ? FLOW_OPCODES : FLOW_RESULTS
  return [...new Set([...presets, current].filter(Boolean))].map(value => ({ label: value, value }))
}

function stage(column: BusinessColumn, value: ColumnValue | null) {
  const row = selectedRow.value
  if (!row || !canEdit.value)
    return false
  return tpStore.stageDraft(createFlowDraft(props.runtime, row, column, value, tpStore.getItemData))
}

function commitImmediate(column: BusinessColumn, value: ColumnValue | null) {
  if (stage(column, value))
    flushPendingCommits()
}

function scheduleCommit(column: BusinessColumn, value: ColumnValue | null) {
  if (!stage(column, value))
    return
  clearTimeout(commitTimer)
  commitTimer = setTimeout(flushPendingCommits, 150)
}

function backToOverview() {
  flushPendingCommits()
  props.runtime.setSelection(null)
}
</script>

<template>
  <div v-if="selectedRow && rowRecord" class="flow-row-inspector flex flex-col gap-12px">
    <div class="flex items-center justify-between gap-8px border-b border-[var(--border-color)] pb-8px">
      <div class="min-w-0 flex items-center gap-6px">
        <NButton
          quaternary
          size="tiny"
          class="shrink-0 text-[var(--text-muted)] !px-6px hover:text-base-text"
          aria-label="返回概览"
          @click="backToOverview"
        >
          <template #icon>
            <SvgIcon icon="ri:arrow-left-line" class="text-ui-13" />
          </template>
          概览
        </NButton>
        <div class="min-w-0">
          <div class="truncate text-base-text font-600 text-ui-13">
            {{ selectedRow.parameter || selectedRow.label || selectedRow.opcode || `#${selectedRow.number}` }}
          </div>
          <div class="text-[var(--text-muted)] text-ui-11">
            第 {{ selectedRow.number }} 行 · 实时同步
          </div>
        </div>
      </div>
      <span class="shrink-0 rounded bg-primary/10 px-6px py-2px text-primary font-mono text-ui-11">
        #{{ selectedRow.number }}
      </span>
    </div>

    <div class="flex flex-col gap-10px">
      <div
        v-for="column in fields"
        :key="column.key"
        class="flex flex-col gap-4px"
      >
        <label class="text-[var(--text-muted)] font-500 text-ui-12">
          {{ column.title }}
          <span v-if="column.key === 'opcode'" class="text-error">*</span>
        </label>

        <NSelect
          v-if="column.key === 'opcode' || column.key === 'result'"
          size="small"
          filterable
          tag
          :clearable="column.key === 'result'"
          :disabled="!canEdit"
          :value="String(getFieldValue(column))"
          :options="getSelectOptions(column.key, String(getFieldValue(column)))"
          @update:value="(val: string | null) => commitImmediate(column, val ?? '')"
        />

        <NSwitch
          v-else-if="column.type === 'boolean'"
          size="small"
          :disabled="!canEdit"
          :value="Boolean(getFieldValue(column))"
          @update:value="(val: boolean) => commitImmediate(column, val)"
        />

        <NInputNumber
          v-else-if="column.type === 'number'"
          size="small"
          :disabled="!canEdit"
          :value="getFieldValue(column) === null ? null : Number(getFieldValue(column))"
          @update:value="(val: number | null) => scheduleCommit(column, val)"
          @blur="flushPendingCommits"
        />

        <NInput
          v-else
          size="small"
          :disabled="!canEdit"
          :value="String(getFieldValue(column))"
          :placeholder="`输入 ${column.title}`"
          @update:value="(val: string) => scheduleCommit(column, val)"
          @blur="flushPendingCommits"
          @keydown.enter="flushPendingCommits"
        />
      </div>
    </div>
  </div>
  <FlowSheetOverview v-else :runtime="runtime" :revision="revision" />
</template>
