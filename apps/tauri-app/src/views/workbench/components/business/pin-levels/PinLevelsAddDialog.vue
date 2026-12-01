<script setup lang="ts">
import type { PinLevelsDraft } from './pin-levels.types'
import { NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
import { reactive, ref, watch } from 'vue'
import { PIN_LEVELS_PARAMETERS } from './pin-levels-model'

const props = defineProps<{
  pinGroupOptions: string[]
}>()
const emit = defineEmits<{ submit: [draft: PinLevelsDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): PinLevelsDraft {
  return {
    pinGroup: props.pinGroupOptions[0] ?? '',
    seq: '',
    parameter: 'VDriveLo',
    value: '',
    comment: '',
  }
}

const draft = reactive<PinLevelsDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.pinGroup.trim() || !draft.parameter.trim() || !draft.value.trim()) {
    error.value = '请填写 Pin / Group、Parameter 和 Value'
    return
  }
  emit('submit', {
    ...draft,
    pinGroup: draft.pinGroup.trim(),
    parameter: draft.parameter.trim(),
    value: draft.value.trim(),
  })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 Pin Level" class="max-w-480px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <NFormItem label="Pin / Group" required>
        <NSelect
          v-model:value="draft.pinGroup"
          filterable
          tag
          :options="pinGroupOptions.map(value => ({ label: value, value }))"
          aria-label="新增 Pin / Group"
        />
      </NFormItem>
      <NFormItem label="Seq">
        <NInput v-model:value="draft.seq" placeholder="可选" :input-props="{ 'aria-label': '新增 Seq' }" />
      </NFormItem>
      <NFormItem label="Parameter" required>
        <NSelect
          v-model:value="draft.parameter"
          filterable
          tag
          :options="PIN_LEVELS_PARAMETERS.map(value => ({ label: value, value }))"
          aria-label="新增 Parameter"
        />
      </NFormItem>
      <NFormItem label="Value" required>
        <NInput v-model:value="draft.value" :input-props="{ 'aria-label': '新增 Value' }" />
      </NFormItem>
      <NFormItem label="Comment">
        <NInput v-model:value="draft.comment" :input-props="{ 'aria-label': '新增 Comment' }" />
      </NFormItem>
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
