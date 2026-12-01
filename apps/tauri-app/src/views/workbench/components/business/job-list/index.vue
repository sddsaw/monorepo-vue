<script setup lang="ts">
import type { NodeMouseEvent } from '@vue-flow/core'
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { JobListSelection } from './job-list.types'
import type { TPTreeNode } from '@/core/tpModule'
import { SvgIcon } from '@sa/components'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { VueFlow } from '@vue-flow/core'
import { NButton, NSelect, NTag } from 'naive-ui'
import { computed } from 'vue'
import { isObject } from '@/core/table-columns'
import { useTpStore } from '@/store/modules/tp'
import { buildJobGraph, JOB_NODE_SPECS, readJobs, resolveActiveJob } from './job-list-model'
import JobSheetNode from './JobSheetNode.vue'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'

defineOptions({ name: 'JobListGraphView' })

const props = defineProps<{
  runtime?: BusinessRuntimeContext
  revision?: number
  data?: Record<string, unknown>
  dataPath?: (string | number)[]
  viewMode?: string
  selection?: JobListSelection | null
  setSelection?: (next: JobListSelection | null) => void
}>()

const store = useTpStore()

const source = computed(() => {
  void props.revision
  void store.dataRevision
  return props.data
})

const canEdit = computed(() => {
  void store.dataRevision
  const path = props.dataPath
  return (!props.runtime || props.runtime.session === store.projectSession)
    && path !== undefined
    && store.getItemData(path) === source.value
    && isObject(source.value)
})

const jobs = computed(() => {
  void props.revision
  void store.dataRevision
  return readJobs(source.value)
})

const activeJob = computed(() => {
  void props.revision
  void store.dataRevision
  return resolveActiveJob(source.value)
})

const jobOptions = computed(() => jobs.value.map(job => ({
  label: job.jobName,
  value: job.jobName,
})))

const graph = computed(() => {
  void props.revision
  void store.dataRevision
  return buildJobGraph(source.value, store.rawJson, props.selection?.entityId, canEdit.value)
})

const assignedCount = computed(() => graph.value.nodes.filter(node => node.data?.assignedFile).length)

function switchActiveJob(jobName: string) {
  if (!canEdit.value || !props.dataPath || !isObject(source.value))
    return
  const nextJobs = Array.isArray(source.value.jobs)
    ? source.value.jobs.map(job => isObject(job) ? { ...job, isActive: String(job.jobName ?? '') === jobName } : job)
    : []
  store.applyChanges([
    { dataPath: props.dataPath, field: 'activeJob', value: jobName },
    { dataPath: props.dataPath, field: 'jobs', value: nextJobs },
  ], { session: props.runtime?.session })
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

function openDefinitionFile(defPath: string) {
  const node = findTreeNode(store.treeData, `definition:${defPath}`)
  if (node)
    store.openTab(node)
}

function assignSheetFile(nodeId: string, filePath: string) {
  const spec = JOB_NODE_SPECS.find(item => item.id === nodeId)
  const job = activeJob.value
  if (!spec?.field || !job || !canEdit.value || !props.dataPath)
    return
  store.applyChanges([{
    dataPath: [...props.dataPath, 'jobs', job.index],
    field: spec.field,
    value: filePath,
  }], { session: props.runtime?.session })
}

function handleNodeClick({ node }: NodeMouseEvent) {
  props.setSelection?.({ kind: 'job-node', entityId: node.id })
}

function handleNodeDoubleClick({ node }: NodeMouseEvent) {
  const defPath = (node.data as { resolvedDefPath?: string } | undefined)?.resolvedDefPath
  if (defPath) {
    openDefinitionFile(defPath)
    return
  }
  window.$message?.info('该节点尚未关联文件，请点击右上角 ⇄ 选择文件')
}

function handlePaneClick() {
  if (props.selection)
    props.setSelection?.(null)
}
</script>

<template>
  <section class="job-list-graph-view h-full min-h-0 min-w-0 flex flex-col select-text text-base-text" aria-label="Job Composer">
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-12px border-b border-[var(--border-color)] px-12px py-10px">
      <div class="flex items-center gap-8px">
        <h2 class="font-600 text-ui-14">
          JOB COMPOSER
        </h2>
        <NTag size="small" :bordered="false" type="info">
          {{ assignedCount }} / {{ graph.nodes.length }} 已关联
        </NTag>
      </div>
      <div class="flex items-center gap-8px">
        <span class="text-[var(--text-muted)] text-ui-12">Active Job</span>
        <NSelect
          :value="activeJob?.jobName ?? null"
          :options="jobOptions"
          :disabled="!canEdit || !jobOptions.length"
          size="small"
          class="w-180px"
          placeholder="暂无 Job"
          @update:value="switchActiveJob"
        />
        <NButton
          v-if="selection"
          size="small"
          quaternary
          @click="setSelection?.(null)"
        >
          <template #icon>
            <SvgIcon icon="ri:close-line" />
          </template>
          取消选中
        </NButton>
      </div>
    </div>

    <div class="relative min-h-0 flex-1">
      <VueFlow
        :nodes="graph.nodes"
        :edges="graph.edges"
        :nodes-draggable="true"
        :nodes-connectable="false"
        :fit-view-on-init="true"
        :min-zoom="0.35"
        :max-zoom="1.8"
        class="h-full w-full"
        @node-click="handleNodeClick"
        @node-double-click="handleNodeDoubleClick"
        @pane-click="handlePaneClick"
      >
        <Background :gap="18" :size="1.2" pattern-color="rgba(148, 163, 184, 0.25)" />
        <Controls position="bottom-left" />
        <template #node-job-sheet="nodeProps">
          <JobSheetNode :data="nodeProps.data" @open-file="openDefinitionFile" @select-file="assignSheetFile" />
        </template>
      </VueFlow>
    </div>
  </section>
</template>

<style scoped>
:deep(.vue-flow__controls) {
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: var(--container-color, var(--n-color));
  box-shadow: none;
}

:deep(.vue-flow__controls-button) {
  border-bottom-color: var(--border-color);
  background: transparent;
  color: var(--base-text-color);
  fill: currentColor;
}

:deep(.vue-flow__controls-button:hover) {
  background: var(--hover-color);
}
</style>
