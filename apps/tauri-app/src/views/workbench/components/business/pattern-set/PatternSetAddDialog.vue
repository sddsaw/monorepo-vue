<script setup lang="ts">
import type { PatternSetDraft } from './pattern-set.types'
import { NButton, NForm, NFormItem, NInput, NModal } from 'naive-ui'
import { reactive, ref, watch } from 'vue'

const emit = defineEmits<{ submit: [draft: PatternSetDraft] }>()
const show = defineModel<boolean>('show', { required: true })

function emptyDraft(): PatternSetDraft {
  return {
    patternSet: '',
    filePath: '',
    comment: '',
  }
}

const draft = reactive<PatternSetDraft>(emptyDraft())
const error = ref('')

watch(show, (value) => {
  if (value) {
    Object.assign(draft, emptyDraft())
    error.value = ''
  }
})

function submit() {
  if (!draft.patternSet.trim() || !draft.filePath.trim()) {
    error.value = '请填写 Pattern Set 和 File Path'
    return
  }
  emit('submit', {
    ...draft,
    patternSet: draft.patternSet.trim(),
    filePath: draft.filePath.trim(),
  })
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增 Pattern Set" class="max-w-480px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <NFormItem label="Pattern Set" required>
        <NInput v-model:value="draft.patternSet" :input-props="{ 'aria-label': '新增 Pattern Set' }" />
      </NFormItem>
      <NFormItem label="File Path" required>
        <NInput v-model:value="draft.filePath" placeholder="例如 DefFiles/raw_pattern.pat" :input-props="{ 'aria-label': '新增 File Path' }" />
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
