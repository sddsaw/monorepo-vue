<script setup lang="ts">
import type { SelectOption } from 'naive-ui'
import { SvgIcon } from '@sa/components'
import { NInput, NSelect } from 'naive-ui'

defineOptions({ name: 'UnifiedSearchBar' })

withDefaults(defineProps<{
  options: SelectOption[]
  placeholder?: string
  inputAriaLabel?: string
  selectAriaLabel?: string
}>(), {
  placeholder: 'Search...',
  inputAriaLabel: '搜索',
  selectAriaLabel: '搜索列',
})

const column = defineModel<string>('column', { required: true })
const search = defineModel<string>('search', { required: true })
</script>

<template>
  <div
    class="unified-search-bar h-28px max-w-420px min-w-220px flex flex-1 items-center overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container transition-[border-color,box-shadow] focus-within:border-primary hover:border-primary/60 focus-within:ring-2 focus-within:ring-primary/20"
  >
    <NSelect
      v-model:value="column"
      :options="options"
      size="small"
      class="unified-search-select !w-132px shrink-0"
      :consistent-menu-width="false"
      :aria-label="selectAriaLabel"
    />
    <span class="h-14px w-1px shrink-0 bg-[var(--border-color)]" aria-hidden="true" />
    <NInput
      v-model:value="search"
      clearable
      size="small"
      :placeholder="placeholder"
      :input-props="{ 'aria-label': inputAriaLabel }"
      class="unified-search-input min-w-0 flex-1"
    >
      <template #prefix>
        <SvgIcon icon="ri:search-line" class="text-[var(--text-muted)]" />
      </template>
    </NInput>
  </div>
</template>

<style scoped>
.unified-search-select :deep(.n-base-selection) {
  --n-border: none !important;
  --n-border-hover: none !important;
  --n-border-active: none !important;
  --n-border-focus: none !important;
  --n-box-shadow-active: none !important;
  --n-box-shadow-focus: none !important;
  --n-color: transparent !important;
  --n-color-active: transparent !important;
  background-color: transparent !important;
}

.unified-search-select :deep(.n-base-selection__border),
.unified-search-select :deep(.n-base-selection__state-border) {
  display: none !important;
}

.unified-search-input :deep(.n-input),
.unified-search-input.n-input {
  --n-border: none !important;
  --n-border-hover: none !important;
  --n-border-focus: none !important;
  --n-box-shadow-focus: none !important;
  --n-color: transparent !important;
  --n-color-focus: transparent !important;
  background-color: transparent !important;
}

.unified-search-input :deep(.n-input__border),
.unified-search-input :deep(.n-input__state-border) {
  display: none !important;
}
</style>
