<script setup lang="ts">
import type { FlowDraft } from './flow-table.types'
import { NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
import { reactive, ref, watch } from 'vue'
import { FLOW_OPCODES, FLOW_RESULTS } from './flow-model'

const emit = defineEmits<{ submit: [draft: FlowDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): FlowDraft {
  return {
    label: '',
    enable: '',
    opcode: 'Test',
    parameter: '',
    tName: '',
    tNum: '',
    binPass: '',
    binFail: '',
    sortPass: '',
    sortFail: '',
    result: '',
    actionPass: '',
    actionFail: '',
    state: '',
    groupSpecifier: '',
    groupSense: '',
    groupCondition: '',
    groupName: '',
    deviceSense: '',
    deviceCondition: '',
    deviceName: '',
    debugAssume: '',
    debugSites: '',
    comment: '',
  }
}

const draft = reactive<FlowDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.opcode.trim()) {
    error.value = '请填写 Opcode'
    return
  }
  emit('submit', { ...draft, opcode: draft.opcode.trim() })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 Flow 行" class="max-w-620px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <div class="grid grid-cols-1 gap-x-12px sm:grid-cols-2">
        <NFormItem label="Opcode" required>
          <NSelect
            v-model:value="draft.opcode"
            filterable
            tag
            :options="FLOW_OPCODES.map(value => ({ label: value, value }))"
            aria-label="新增 Opcode"
          />
        </NFormItem>
        <NFormItem label="Parameter">
          <NInput v-model:value="draft.parameter" :input-props="{ 'aria-label': '新增 Parameter' }" />
        </NFormItem>
        <NFormItem label="Label">
          <NInput v-model:value="draft.label" :input-props="{ 'aria-label': '新增 Label' }" />
        </NFormItem>
        <NFormItem label="Enable">
          <NInput v-model:value="draft.enable" :input-props="{ 'aria-label': '新增 Enable' }" />
        </NFormItem>
        <NFormItem label="TName">
          <NInput v-model:value="draft.tName" :input-props="{ 'aria-label': '新增 TName' }" />
        </NFormItem>
        <NFormItem label="TNum">
          <NInput v-model:value="draft.tNum" :input-props="{ 'aria-label': '新增 TNum' }" />
        </NFormItem>
        <NFormItem label="Bin Pass">
          <NInput v-model:value="draft.binPass" :input-props="{ 'aria-label': '新增 Bin Pass' }" />
        </NFormItem>
        <NFormItem label="Bin Fail">
          <NInput v-model:value="draft.binFail" :input-props="{ 'aria-label': '新增 Bin Fail' }" />
        </NFormItem>
        <NFormItem label="Sort Pass">
          <NInput v-model:value="draft.sortPass" :input-props="{ 'aria-label': '新增 Sort Pass' }" />
        </NFormItem>
        <NFormItem label="Sort Fail">
          <NInput v-model:value="draft.sortFail" :input-props="{ 'aria-label': '新增 Sort Fail' }" />
        </NFormItem>
        <NFormItem label="Result">
          <NSelect
            v-model:value="draft.result"
            clearable
            filterable
            tag
            :options="FLOW_RESULTS.map(value => ({ label: value, value }))"
            aria-label="新增 Result"
          />
        </NFormItem>
        <NFormItem label="Comment">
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
