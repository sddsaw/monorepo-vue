<script setup lang="ts">
import type { GlobalSpecDraft } from './global-spec.types'
import { NButton, NForm, NFormItem, NInput, NModal } from 'naive-ui'
import { reactive, ref, watch } from 'vue'

const emit = defineEmits<{ submit: [draft: GlobalSpecDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): GlobalSpecDraft {
  return {
    symbol: '',
    job: '',
    value: '',
    comment: '',
  }
}

const draft = reactive<GlobalSpecDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.symbol.trim() || !draft.value.trim()) {
    error.value = '请填写 Symbol 和 Value'
    return
  }
  emit('submit', {
    ...draft,
    symbol: draft.symbol.trim(),
    value: draft.value.trim(),
  })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 Global Spec" class="max-w-480px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <NFormItem label="Symbol" required>
        <NInput v-model:value="draft.symbol" :input-props="{ 'aria-label': '新增 Symbol' }" />
      </NFormItem>
      <NFormItem label="Job">
        <NInput v-model:value="draft.job" placeholder="可选" :input-props="{ 'aria-label': '新增 Job' }" />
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
