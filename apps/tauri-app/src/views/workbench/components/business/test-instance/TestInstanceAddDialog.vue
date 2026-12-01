<script setup lang="ts">
import type { TestInstanceDraft } from './test-instance.types'
import { NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
import { reactive, ref, watch } from 'vue'
import { TEST_INSTANCE_TYPES } from './test-instance-model'

const emit = defineEmits<{ submit: [draft: TestInstanceDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): TestInstanceDraft {
  return {
    testName: '',
    type: 'CSharp',
    name: '',
    dcSpecsCategory: '',
    dcSpecsSelector: '',
    acSpecsCategory: '',
    acSpecsSelector: '',
    timeSets: '',
    pinLevels: '',
    mixedSignalTiming: '',
    overlay: '',
    arguments: '',
    comment: '',
  }
}

const draft = reactive<TestInstanceDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.testName.trim() || !draft.type.trim()) {
    error.value = '请填写 Test Name 和 Type'
    return
  }
  emit('submit', { ...draft, testName: draft.testName.trim(), type: draft.type.trim() })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 Test Instance" class="max-w-620px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <div class="grid grid-cols-1 gap-x-12px sm:grid-cols-2">
        <NFormItem label="Test Name" required>
          <NInput v-model:value="draft.testName" :input-props="{ 'aria-label': '新增 Test Name' }" />
        </NFormItem>
        <NFormItem label="Type" required>
          <NSelect
            v-model:value="draft.type"
            filterable
            tag
            :options="TEST_INSTANCE_TYPES.map(value => ({ label: value, value }))"
            aria-label="新增 Type"
          />
        </NFormItem>
        <NFormItem label="Name" class="sm:col-span-2">
          <NInput v-model:value="draft.name" :input-props="{ 'aria-label': '新增 Name' }" />
        </NFormItem>
        <NFormItem label="Time Sets">
          <NInput v-model:value="draft.timeSets" :input-props="{ 'aria-label': '新增 Time Sets' }" />
        </NFormItem>
        <NFormItem label="Pin Levels">
          <NInput v-model:value="draft.pinLevels" :input-props="{ 'aria-label': '新增 Pin Levels' }" />
        </NFormItem>
        <NFormItem label="DC Specs Category">
          <NInput v-model:value="draft.dcSpecsCategory" :input-props="{ 'aria-label': '新增 DC Specs Category' }" />
        </NFormItem>
        <NFormItem label="DC Specs Selector">
          <NInput v-model:value="draft.dcSpecsSelector" :input-props="{ 'aria-label': '新增 DC Specs Selector' }" />
        </NFormItem>
        <NFormItem label="AC Specs Category">
          <NInput v-model:value="draft.acSpecsCategory" :input-props="{ 'aria-label': '新增 AC Specs Category' }" />
        </NFormItem>
        <NFormItem label="AC Specs Selector">
          <NInput v-model:value="draft.acSpecsSelector" :input-props="{ 'aria-label': '新增 AC Specs Selector' }" />
        </NFormItem>
        <NFormItem label="Arguments">
          <NInput v-model:value="draft.arguments" :input-props="{ 'aria-label': '新增 Arguments' }" />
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
