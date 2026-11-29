<script lang="ts" setup>
import { SvgIcon } from '@sa/components'
import { useBoolean } from '@sa/hooks'
import { $t } from '@/locales'
import SearchModal from './components/search-modal.vue'

defineOptions({
  name: 'GlobalSearch',
  inheritAttrs: false,
})

withDefaults(
  defineProps<{
    /** 搜索框占位提示文本 */
    placeholder?: string
    /** 是否为 macOS（用于快捷键角标展示） */
    isMac?: boolean
  }>(),
  {
    placeholder: '',
    isMac: false,
  },
)

const { bool: show, setTrue: open, setFalse: close, toggle } = useBoolean()

defineExpose({
  open,
  close,
  toggle,
})
</script>

<template>
  <button
    type="button"
    v-bind="$attrs"
    :aria-label="$t('common.search')"
    :aria-keyshortcuts="isMac ? 'Meta+P' : 'Control+P'"
    :title="placeholder || $t('common.search')"
    class="min-w-0 flex cursor-pointer items-center border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--input-bg-color)] px-8px text-left text-base-text transition-colors text-ui-14 min-h-ui-28 hover:border-primary/50"
    @click="open"
  >
    <SvgIcon icon="ri:search-line" class="mr-8px shrink-0 text-[var(--text-muted)] text-ui-16" />
    <span class="min-w-0 flex-1 truncate text-[var(--text-muted)] text-ui-14">
      {{ placeholder || $t('common.search') }}
    </span>
    <span class="ml-8px shrink-0 select-none border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-layout px-4px text-[var(--text-muted)] font-mono text-ui-12">
      {{ isMac ? '⌘P' : 'Ctrl+P' }}
    </span>
  </button>

  <SearchModal v-model:show="show" />
</template>

<style lang="scss" scoped></style>
