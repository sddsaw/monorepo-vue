<script setup lang="ts">
import type { ChannelDraft } from './channel-table.types'
import { NButton, NForm, NFormItem, NInput, NModal, NSelect } from 'naive-ui'
import { reactive, ref, watch } from 'vue'
import { CHANNEL_PIN_TYPES, formatSiteTitle } from './channel-model'

const props = defineProps<{
  siteKeys: string[]
}>()
const emit = defineEmits<{ submit: [draft: ChannelDraft] }>()
const show = defineModel<boolean>('show', { required: true })

const draft = reactive<ChannelDraft>({
  pinName: '',
  packagePin: '',
  type: 'I/O',
  comment: '',
})
const error = ref('')

watch(show, (value) => {
  if (!value)
    return
  for (const key of Object.keys(draft)) {
    if (!['pinName', 'packagePin', 'type', 'comment'].includes(key))
      delete draft[key]
  }
  Object.assign(draft, { pinName: '', packagePin: '', type: 'I/O', comment: '' })
  for (const siteKey of props.siteKeys)
    draft[siteKey] = ''
  error.value = ''
})

function submit() {
  if (!draft.pinName.trim() || !draft.type.trim()) {
    error.value = '请填写 Pin Name 和 Type'
    return
  }
  const payload: ChannelDraft = {
    ...draft,
    pinName: draft.pinName.trim(),
  }
  emit('submit', payload)
}
</script>

<template>
  <NModal v-model:show="show" preset="card" title="新增通道映射" class="max-w-480px" :style="{ width: 'calc(100vw - 32px)' }">
    <NForm label-placement="top" @submit.prevent="submit">
      <NFormItem label="Pin Name" required>
        <NInput v-model:value="draft.pinName" :input-props="{ 'aria-label': '新增 Pin Name' }" />
      </NFormItem>
      <NFormItem label="Package Pin">
        <NInput v-model:value="draft.packagePin" :input-props="{ 'aria-label': '新增 Package Pin' }" />
      </NFormItem>
      <NFormItem label="Type" required>
        <NSelect
          v-model:value="draft.type"
          filterable
          :options="CHANNEL_PIN_TYPES.map(value => ({ label: value, value }))"
          aria-label="新增 Type"
        />
      </NFormItem>
      <NFormItem v-for="siteKey in siteKeys" :key="siteKey" :label="formatSiteTitle(siteKey)">
        <NInput v-model:value="draft[siteKey]" :input-props="{ 'aria-label': `新增 ${formatSiteTitle(siteKey)}` }" />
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
