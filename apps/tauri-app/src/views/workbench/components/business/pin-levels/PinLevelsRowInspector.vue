<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { PinLevelsRowSelection } from './pin-levels.types'
import type { BusinessColumn, ColumnValue } from '@/core/table-columns'
import { SvgIcon } from '@sa/components'
import { NButton, NInput, NInputNumber, NSelect, NSwitch } from 'naive-ui'
import { computed, onBeforeUnmount, watch } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import {
  createPinLevelsDraft,
  PIN_LEVELS_PARAMETERS,
  pinLevelsDraftId,
  readPinLevelsFields,
  readPinLevelsRows,
  readPinLevelsValue,
  readPinMapOptions,
} from './pin-levels-model'
import PinLevelsSheetOverview from './PinLevelsSheetOverview.vue'

const props = defineProps<{
  rowSelection?: PinLevelsRowSelection | null
  runtime: BusinessRuntimeContext
  revision?: number
}>()

const tpStore = useTpStore()
const rows = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readPinLevelsRows(props.runtime.data, props.runtime.dataPath)
})
const fields = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readPinLevelsFields(props.runtime.data, rows.value)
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
  const draft = tpStore.fieldDrafts.get(pinLevelsDraftId(props.runtime, row.key, column.key))
  return draft ? draft.value as ColumnValue | null : readPinLevelsValue(row, column)
}

const pinMapOptions = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readPinMapOptions(tpStore.rawJson)
})

function getPinGroupOptions(current: string) {
  return [...new Set([...pinMapOptions.value, current].filter(Boolean))].map(value => ({ label: value, value }))
}

function getParameterOptions(current: string) {
  return [...new Set([...PIN_LEVELS_PARAMETERS, current].filter(Boolean))].map(value => ({ label: value, value }))
}

function stage(column: BusinessColumn, value: ColumnValue | null) {
  const row = selectedRow.value
  if (!row || !canEdit.value)
    return false
  return tpStore.stageDraft(createPinLevelsDraft(props.runtime, row, column, value, tpStore.getItemData))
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
  <div v-if="selectedRow && rowRecord" class="pin-levels-row-inspector flex flex-col gap-12px">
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
            {{ selectedRow.pinGroup || `#${selectedRow.number}` }}{{ selectedRow.parameter ? ` · ${selectedRow.parameter}` : '' }}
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
          <span v-if="column.key === 'pinGroup' || column.key === 'parameter' || column.key === 'value'" class="text-error">*</span>
        </label>

        <NSelect
          v-if="column.key === 'pinGroup' || column.key === 'parameter'"
          size="small"
          filterable
          tag
          :disabled="!canEdit"
          :value="String(getFieldValue(column))"
          :options="column.key === 'pinGroup' ? getPinGroupOptions(String(getFieldValue(column))) : getParameterOptions(String(getFieldValue(column)))"
          @update:value="(val: string) => commitImmediate(column, val)"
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
          :value="String(getFieldValue(column) ?? '')"
          :placeholder="`输入 ${column.title}`"
          @update:value="(val: string) => scheduleCommit(column, val)"
          @blur="flushPendingCommits"
          @keydown.enter="flushPendingCommits"
        />
      </div>
    </div>
  </div>
  <PinLevelsSheetOverview v-else :runtime="runtime" :revision="revision" />
</template>
