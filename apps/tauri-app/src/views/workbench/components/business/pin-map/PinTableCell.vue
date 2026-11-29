<script setup lang="ts">
import type { SelectOption } from 'naive-ui'
import type { ColumnValue, ColumnValueType } from '@/core/table-columns'
import { NInput, NSelect, NTooltip } from 'naive-ui'
import { nextTick, onBeforeUnmount, ref, useTemplateRef, watch } from 'vue'

const props = defineProps<{ value: ColumnValue, valueType?: ColumnValueType, label: string, disabled?: boolean, required?: boolean, options?: SelectOption[], pending?: boolean, editor?: { stage: (value: unknown) => void, commit: () => boolean, cancel: () => void, error: () => string } }>()
const emit = defineEmits<{ update: [value: ColumnValue], activate: [] }>()
const editing = ref(false)
const draft = ref('')
const error = ref('')
const input = useTemplateRef('input')
const button = useTemplateRef('button')
let activeEditor: typeof props.editor
watch(() => props.pending, (pending, previous) => {
  if (previous && pending === false) {
    editing.value = false
    error.value = ''
  }
})

async function start() {
  activeEditor = props.editor
  emit('activate')
  draft.value = String(props.value)
  error.value = ''
  editing.value = true
  await nextTick()
  input.value?.focus()
}

function updateDraft(value: string) {
  draft.value = value
  activeEditor?.stage(value)
}

onBeforeUnmount(() => {
  if (editing.value)
    activeEditor?.commit()
})

function commit(restoreFocus = false) {
  if (!editing.value)
    return
  if (props.required && !draft.value.trim()) {
    error.value = 'Pin Name 不能为空'
    return
  }
  let value: ColumnValue = draft.value
  if (props.valueType === 'number') {
    if (!draft.value.trim() || !Number.isFinite(Number(draft.value))) {
      error.value = '请输入有效数字'
      return
    }
    value = Number(draft.value)
  }
  else if (props.valueType === 'boolean') {
    value = draft.value === 'true'
  }
  if (activeEditor) {
    activeEditor.stage(value)
    if (!activeEditor.commit()) {
      error.value = activeEditor.error()
      return
    }
  }
  editing.value = false
  if (!activeEditor && value !== props.value)
    emit('update', value)
  if (restoreFocus)
    nextTick(() => button.value?.focus())
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape') {
    event.stopPropagation()
    activeEditor?.cancel()
    editing.value = false
    nextTick(() => button.value?.focus())
  }
  else if (event.key === 'Enter' && !event.isComposing && !props.options) {
    event.preventDefault()
    commit(true)
  }
}
</script>

<template>
  <div v-if="editing" class="w-full p-4px" @keydown="onKeydown" @click.stop>
    <!-- Validation must not change a virtual row's height. -->
    <NTooltip :show="Boolean(error)" placement="top-start">
      <template #trigger>
        <NSelect
          v-if="options"
          ref="input"
          :value="draft"
          :options="options"
          :aria-label="label"
          show-on-focus
          size="small"
          @update:value="(value: string) => { updateDraft(value); commit(true) }"
          @update:show="(show: boolean) => { if (!show) nextTick(() => commit()) }"
        />
        <NInput
          v-else
          ref="input"
          :value="draft"
          :input-props="{ 'aria-label': label }"
          :status="error ? 'error' : undefined"
          size="small"
          @update:value="updateDraft"
          @blur="commit()"
        />
      </template>
      <span role="alert">{{ error }}</span>
    </NTooltip>
  </div>
  <button
    v-else
    ref="button"
    type="button"
    :disabled="disabled"
    :aria-label="`编辑 ${label}`"
    :title="String(value)"
    class="pin-cell w-full px-8px py-4px text-left text-ui-13 min-h-ui-28"
    @click="start"
  >
    {{ value === '' ? '\u00a0' : String(value) }}
  </button>
</template>

<style scoped>
.pin-cell { color: inherit; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; }
.pin-cell:focus-visible { outline: 2px solid rgb(var(--primary-color)); outline-offset: -2px; }
.pin-cell:disabled { cursor: default; }
</style>
