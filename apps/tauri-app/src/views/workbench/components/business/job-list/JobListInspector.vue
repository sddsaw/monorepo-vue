<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { JobListSelection } from './job-list.types'
import type { TPTreeNode } from '@/core/tpModule'
import { SvgIcon } from '@sa/components'
import { NButton, NSelect, NTag } from 'naive-ui'
import { computed } from 'vue'
import { isObject } from '@/core/table-columns'
import { useTpStore } from '@/store/modules/tp'
import {
  buildJobGraph,
  JOB_NODE_SPECS,
  readDefinitionSummaries,
  resolveActiveJob,
} from './job-list-model'
import JobListOverview from './JobListOverview.vue'

const props = defineProps<{
  rowSelection?: JobListSelection | null
  runtime: BusinessRuntimeContext
  revision?: number
}>()

const tpStore = useTpStore()

const canEdit = computed(() => tpStore.projectSession === props.runtime.session
  && tpStore.getItemData(props.runtime.dataPath) === props.runtime.data)

const activeJob = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return resolveActiveJob(props.runtime.data)
})

const selectedNode = computed(() => {
  void props.revision
  void tpStore.dataRevision
  if (!props.rowSelection?.entityId)
    return undefined
  const graph = buildJobGraph(props.runtime.data, tpStore.rawJson, props.rowSelection.entityId)
  return graph.nodes.find(node => node.id === props.rowSelection?.entityId)
})

const nodeSpec = computed(() => JOB_NODE_SPECS.find(spec => spec.id === selectedNode.value?.id))

const candidateOptions = computed(() => {
  void props.revision
  void tpStore.dataRevision
  const spec = nodeSpec.value
  if (!spec?.field)
    return []
  const defs = readDefinitionSummaries(tpStore.rawJson)
  const filtered = spec.defTypes.length
    ? defs.filter(def => spec.defTypes.includes(def.type))
    : defs
  const list = filtered.length ? filtered : defs
  return list.map(def => ({ label: `${def.fileName} (${def.recordCount} records)`, value: def.path }))
})

const currentAssignedPath = computed(() => selectedNode.value?.data?.resolvedDefPath ?? null)

const singleCandidateLabel = computed(() => {
  if (currentAssignedPath.value) {
    return candidateOptions.value.find(opt => opt.value === currentAssignedPath.value)?.label
      ?? selectedNode.value?.data?.assignedFile
      ?? currentAssignedPath.value
  }
  return candidateOptions.value[0]?.label ?? ''
})

const statusMeta = computed(() => {
  const status = selectedNode.value?.data?.status
  const issueCount = selectedNode.value?.data?.issueCount ?? 0
  if (status === 'ready') {
    return {
      tagType: 'success' as const,
      dotClass: 'bg-success',
      description: '已关联 Sheet 文件，且该表校验全部通过（0 个问题）。',
    }
  }
  if (status === 'error') {
    return {
      tagType: 'error' as const,
      dotClass: 'bg-error',
      description: `已关联的 Sheet 文件存在 ${issueCount} 个校验问题，请点击下方按钮打开文件并查看 Issues 面板修复。`,
    }
  }
  if (status === 'unchecked') {
    return {
      tagType: 'info' as const,
      dotClass: 'bg-info',
      description: '已关联 Sheet 文件，但该类型暂未配置自动校验规则。',
    }
  }
  return {
    tagType: 'default' as const,
    dotClass: 'bg-[var(--text-muted)]/60',
    description: 'Not assigned 表示当前激活 Job 尚未为该模块指定 JSON 文件，可在下方选择文件或点击节点右上角切换。',
  }
})

function updateAssignedFile(nextPath: string | null) {
  const spec = nodeSpec.value
  const job = activeJob.value
  if (!spec?.field || !job || !canEdit.value || !isObject(props.runtime.data))
    return
  tpStore.applyChanges([{
    dataPath: [...props.runtime.dataPath, 'jobs', job.index],
    field: spec.field,
    value: nextPath ?? '',
  }], { session: props.runtime.session })
}

function findTreeNode(nodes: TPTreeNode[], targetId: string): TPTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === targetId)
      return node
    if (node.children?.length) {
      const matched = findTreeNode(node.children, targetId)
      if (matched)
        return matched
    }
  }
  return undefined
}

function openFile() {
  const defPath = selectedNode.value?.data?.resolvedDefPath
  if (!defPath)
    return
  const node = findTreeNode(tpStore.treeData, `definition:${defPath}`)
  if (node)
    tpStore.openTab(node)
}

function backToOverview() {
  props.runtime.setSelection(null)
}
</script>

<template>
  <div v-if="selectedNode?.data" class="job-list-inspector flex flex-col gap-12px">
    <div class="flex items-center justify-between gap-8px border-b border-[var(--border-color)] pb-8px">
      <div class="min-w-0 flex items-center gap-6px">
        <NButton
          quaternary
          size="tiny"
          class="shrink-0 text-[var(--text-muted)] !px-6px hover:text-base-text"
          aria-label="返回概览"
          @click="backToOverview"
        >
          <template #icon>
            <SvgIcon icon="ri:arrow-left-line" class="text-ui-13" />
          </template>
          概览
        </NButton>
        <div class="min-w-0 flex flex-wrap items-baseline gap-x-6px gap-y-2px">
          <span class="truncate text-base-text font-600 text-ui-13">
            {{ selectedNode.data.title }}
          </span>
          <span class="truncate text-[var(--text-muted)] text-ui-11">
            {{ activeJob?.jobName || 'Active Job' }}
          </span>
        </div>
      </div>
      <NTag v-if="selectedNode.data.optional" size="tiny" :bordered="false">
        OPT
      </NTag>
    </div>

    <div class="flex flex-col gap-10px">
      <div class="flex flex-col gap-6px border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container p-8px text-ui-12">
        <div class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">状态</span>
          <NTag :type="statusMeta.tagType" size="small" :bordered="false">
            <span class="flex items-center gap-5px">
              <span class="inline-block h-6px w-6px rounded-full" :class="statusMeta.dotClass" />
              <span>{{ selectedNode.data.statusLabel }}</span>
            </span>
          </NTag>
        </div>
        <p class="text-[var(--text-muted)] leading-relaxed text-ui-11">
          {{ statusMeta.description }}
        </p>
      </div>
      <div class="flex items-center justify-between gap-8px text-ui-12">
        <span class="text-[var(--text-muted)]">记录数</span>
        <span class="font-mono">{{ selectedNode.data.recordCount !== null ? `${selectedNode.data.recordCount} records` : '—' }}</span>
      </div>
      <div v-if="nodeSpec?.field" class="flex flex-col gap-4px">
        <label class="text-[var(--text-muted)] font-500 text-ui-12">关联 Sheet 文件</label>
        <NSelect
          v-if="candidateOptions.length > 1"
          clearable
          filterable
          size="small"
          :disabled="!canEdit"
          :value="currentAssignedPath"
          :options="candidateOptions"
          placeholder="选择或清空关联文件"
          @update:value="updateAssignedFile"
        />
        <div
          v-else-if="candidateOptions.length === 1 || currentAssignedPath"
          class="flex items-center justify-between gap-8px border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container px-10px py-6px text-ui-12"
        >
          <span class="truncate text-base-text font-mono" :title="singleCandidateLabel">
            {{ singleCandidateLabel }}
          </span>
          <NButton
            v-if="canEdit && !currentAssignedPath && candidateOptions.length === 1"
            size="tiny"
            type="primary"
            secondary
            class="shrink-0"
            @click="updateAssignedFile(candidateOptions[0].value)"
          >
            关联
          </NButton>
        </div>
        <div
          v-else
          class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container px-10px py-6px text-[var(--text-muted)] text-ui-12"
        >
          暂无可关联文件
        </div>
      </div>
      <NButton
        v-if="selectedNode.data.resolvedDefPath"
        size="small"
        type="primary"
        secondary
        block
        @click="openFile"
      >
        打开 {{ selectedNode.data.assignedFile }}
      </NButton>
    </div>
  </div>
  <JobListOverview v-else :runtime="runtime" :revision="revision" />
</template>
