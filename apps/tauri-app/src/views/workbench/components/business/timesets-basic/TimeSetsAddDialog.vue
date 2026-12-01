<script setup lang="ts">
import type { TimeSetsDraft } from './timesets.types'
import { NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
import { reactive, ref, watch } from 'vue'
import {
  TIMESETS_COMPARE_MODES,
  TIMESETS_DATA_SRCS,
  TIMESETS_DDR_SETUPS,
  TIMESETS_FMTS,
  TIMESETS_PIN_GROUP_SETUPS,
} from './timesets-model'

const emit = defineEmits<{ submit: [draft: TimeSetsDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): TimeSetsDraft {
  return {
    timeSet: '',
    cyclePeriod: '1.00E-07',
    cpp: '1',
    pinGroup: '',
    ddrSetup: 'SDR',
    pinGroupSetup: 'I/O',
    dataSrc: 'PAT',
    fmt: 'NR',
    d0: '',
    d1: '',
    d2: '',
    d3: '',
    compareMode: 'Window',
    r0: '',
    r1: '',
    tsetIndex: '',
    pinGroupName: '',
    comment: '',
  }
}

const draft = reactive<TimeSetsDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.timeSet.trim() || !draft.cyclePeriod.trim() || !draft.pinGroup.trim()) {
    error.value = '请填写 Time Set、Cycle Period 和 Pin / Group'
    return
  }
  emit('submit', {
    ...draft,
    timeSet: draft.timeSet.trim(),
    cyclePeriod: draft.cyclePeriod.trim(),
    pinGroup: draft.pinGroup.trim(),
  })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 TimeSet" class="max-w-640px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <div class="grid grid-cols-1 gap-x-12px sm:grid-cols-3">
        <NFormItem label="Time Set" required>
          <NInput v-model:value="draft.timeSet" :input-props="{ 'aria-label': '新增 Time Set' }" />
        </NFormItem>
        <NFormItem label="Cycle Period" required>
          <NInput v-model:value="draft.cyclePeriod" :input-props="{ 'aria-label': '新增 Cycle Period' }" />
        </NFormItem>
        <NFormItem label="CPP">
          <NInput v-model:value="draft.cpp" :input-props="{ 'aria-label': '新增 CPP' }" />
        </NFormItem>
        <NFormItem label="Pin / Group" required>
          <NInput v-model:value="draft.pinGroup" :input-props="{ 'aria-label': '新增 Pin / Group' }" />
        </NFormItem>
        <NFormItem label="DDR Setup">
          <NSelect v-model:value="draft.ddrSetup" filterable tag :options="TIMESETS_DDR_SETUPS.map(v => ({ label: v, value: v }))" aria-label="新增 DDR Setup" />
        </NFormItem>
        <NFormItem label="Pin Group Setup">
          <NSelect v-model:value="draft.pinGroupSetup" filterable tag :options="TIMESETS_PIN_GROUP_SETUPS.map(v => ({ label: v, value: v }))" aria-label="新增 Pin Group Setup" />
        </NFormItem>
        <NFormItem label="Data Src">
          <NSelect v-model:value="draft.dataSrc" filterable tag :options="TIMESETS_DATA_SRCS.map(v => ({ label: v, value: v }))" aria-label="新增 Data Src" />
        </NFormItem>
        <NFormItem label="Fmt">
          <NSelect v-model:value="draft.fmt" filterable tag :options="TIMESETS_FMTS.map(v => ({ label: v, value: v }))" aria-label="新增 Fmt" />
        </NFormItem>
        <NFormItem label="Compare Mode">
          <NSelect v-model:value="draft.compareMode" filterable tag :options="TIMESETS_COMPARE_MODES.map(v => ({ label: v, value: v }))" aria-label="新增 Compare Mode" />
        </NFormItem>
        <NFormItem label="D0">
          <NInput v-model:value="draft.d0" :input-props="{ 'aria-label': '新增 D0' }" />
        </NFormItem>
        <NFormItem label="D1">
          <NInput v-model:value="draft.d1" :input-props="{ 'aria-label': '新增 D1' }" />
        </NFormItem>
        <NFormItem label="D2">
          <NInput v-model:value="draft.d2" :input-props="{ 'aria-label': '新增 D2' }" />
        </NFormItem>
        <NFormItem label="D3">
          <NInput v-model:value="draft.d3" :input-props="{ 'aria-label': '新增 D3' }" />
        </NFormItem>
        <NFormItem label="R0">
          <NInput v-model:value="draft.r0" :input-props="{ 'aria-label': '新增 R0' }" />
        </NFormItem>
        <NFormItem label="R1">
          <NInput v-model:value="draft.r1" :input-props="{ 'aria-label': '新增 R1' }" />
        </NFormItem>
        <NFormItem label="Comment" class="sm:col-span-3">
          <NInput v-model:value="draft.comment" :input-props="{ 'aria-label': '新增 Comment' }" />
        </NFormItem>
      </div>
      <p v-if="error" role="alert" class="mb-12px text-error">
        {{ error }}
      </p>
      <div class="flex justify-end gap-8px">
        <NButton @click="show = false">
          取消
        </NButton>
        <NButton type="primary" attr-type="submit">
          添加
        </NButton>
      </div>
    </NForm>
  </NModal>
</template>
