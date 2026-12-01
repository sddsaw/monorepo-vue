<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { TestInstanceIssue, TestInstanceRowSelection } from './test-instance.types'
import { SvgIcon } from '@sa/components'
import { NEmpty, NTag } from 'naive-ui'
import { computed, ref, watch } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { readTestInstanceRows, validateTestInstanceRows } from './test-instance-model'

defineOptions({ name: 'TestInstanceIssuesPanel' })

const props = defineProps<{
  runtime: BusinessRuntimeContext<Record<string, unknown>, TestInstanceRowSelection>
  revision?: number
}>()

const tpStore = useTpStore()
let scrollSeq = 0

const rows = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readTestInstanceRows(props.runtime.data, props.runtime.dataPath)
})
const issues = computed(() => validateTestInstanceRows(rows.value))
const selectedKey = computed(() => props.runtime.selection?.entityId)
const activeIssueId = ref('')

watch(selectedKey, (key) => {
  if (!key || !issues.value.some(issue => issue.id === activeIssueId.value && issue.rowKey === key))
    activeIssueId.value = ''
})

function locateIssue(issue: TestInstanceIssue) {
  activeIssueId.value = issue.id
  props.runtime.setSelection({
    kind: 'test-instance-row',
    entityId: issue.rowKey,
    scrollRequest: ++scrollSeq,
  })
}
</script>

<template>
  <div class="test-instance-issues-panel h-full min-h-0 flex flex-col gap-10px">
    <div class="flex shrink-0 items-center justify-between gap-8px border-b border-[var(--border-color)] pb-8px">
      <span class="text-base-text font-600 text-ui-13">测试项校验问题</span>
      <NTag :type="issues.length ? 'error' : 'success'" size="small" :bordered="false">
        {{ issues.length ? `${issues.length} 个问题` : '全部通过' }}
      </NTag>
    </div>

    <div v-if="!issues.length" class="flex flex-1 items-center justify-center py-24px">
      <NEmpty description="当前测试项表未检测到校验问题" size="small">
        <template #icon>
          <SvgIcon icon="ri:checkbox-circle-line" class="text-success text-ui-28" />
        </template>
      </NEmpty>
    </div>

    <div v-else class="min-h-0 flex flex-col flex-1 gap-6px overflow-y-auto pr-2px" role="list">
      <button
        v-for="issue in issues"
        :key="issue.id"
        type="button"
        role="listitem"
        class="w-full flex flex-col gap-4px border rounded-[var(--theme-radius)] p-8px text-left transition-colors"
        :class="issue.id === activeIssueId && issue.rowKey === selectedKey
          ? 'border-primary bg-primary/10'
          : 'border-[var(--border-color)] bg-container hover:border-error/50 hover:bg-[var(--hover-color)]'"
        @click="locateIssue(issue)"
      >
        <div class="flex items-center justify-between gap-8px">
          <div class="min-w-0 flex items-center gap-6px">
            <SvgIcon icon="ri:error-warning-fill" class="shrink-0 text-error text-ui-14" />
            <span class="shrink-0 text-[var(--text-muted)] font-mono text-ui-12">#{{ issue.rowNumber }}</span>
            <span class="truncate text-base-text font-600 text-ui-12">
              {{ issue.testName || '(空 Test Name)' }}
            </span>
          </div>
          <NTag type="error" size="tiny" :bordered="false" class="shrink-0">
            {{ issue.kind === 'duplicate-test-name' ? '重名' : '必填' }}
          </NTag>
        </div>
        <div class="text-error leading-snug text-ui-12">
          {{ issue.message }}
        </div>
      </button>
    </div>
  </div>
</template>
