<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { TPTreeNode } from '@/core/tpModule'
import { SvgIcon } from '@sa/components'
import { NButton, NTag } from 'naive-ui'
import { computed, reactive } from 'vue'
import { isObject } from '@/core/table-columns'
import { isTauri } from '@/plugins/tauri'
import { openFileWithDialog } from '@/services/ipc/system'
import { useTpStore } from '@/store/modules/tp'
import { buildJobGraph, readJobs, resolveActiveJob } from './job-list-model'

defineOptions({ name: 'JobListOverview' })

const props = defineProps<{
  runtime: BusinessRuntimeContext
  revision?: number
}>()

const tpStore = useTpStore()

const sections = reactive({
  common: true,
  stats: true,
  related: true,
})

const jobs = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readJobs(props.runtime.data)
})
const activeJob = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return resolveActiveJob(props.runtime.data)
})
const graph = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return buildJobGraph(props.runtime.data, tpStore.rawJson)
})
const assignedCount = computed(() => graph.value.nodes.filter(node => node.data?.assignedFile).length)

const metadata = computed(() => {
  void props.revision
  void tpStore.dataRevision
  const data = props.runtime.data
  return isObject(data) && isObject(data.metadata) ? data.metadata : undefined
})

const formattedUpdatedAt = computed(() => {
  const raw = metadata.value?.updatedAt
  if (typeof raw !== 'string' || !raw.trim())
    return '—'
  const date = new Date(raw)
  if (Number.isNaN(date.getTime()))
    return raw
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
})

function resolveAbsoluteDocPath(basePath: string, docPath: string): string {
  const cleanBase = basePath.replace(/^\\\\\?\\/, '').replace(/[\\/]+$/, '')
  if (!docPath)
    return cleanBase
  if (/^[a-z]:[\\/]|^\\\\|^\//i.test(docPath))
    return docPath.replace(/^\\\\\?\\/, '')
  if (!cleanBase)
    return docPath
  const sep = cleanBase.includes('\\') ? '\\' : '/'
  const baseDir = /\.[a-z0-9]+$/i.test(cleanBase) ? cleanBase.replace(/[\\/][^\\/]+$/, '') : cleanBase
  const normalizedDoc = docPath.replace(/^[\\/]+/, '').replace(/[\\/]/g, sep)
  return `${baseDir}${sep}${normalizedDoc}`
}

const resolvedDocumentPath = computed(() => {
  const targetPath = props.runtime.dataPath
  const matched = [...tpStore.projectDocuments]
    .filter(doc => doc.dataPath.length <= targetPath.length && doc.dataPath.every((seg, i) => seg === targetPath[i]))
    .sort((a, b) => b.dataPath.length - a.dataPath.length)[0]
  return resolveAbsoluteDocPath(tpStore.filePath || '', matched?.path || '')
})
const rawFilePath = computed(() => resolvedDocumentPath.value || tpStore.fileName || '')
const displayFilePath = computed(() => rawFilePath.value.replace(/^\\\\\?\\/, '') || '未关联本地文件')
const canOpenFilePath = computed(() => Boolean(resolvedDocumentPath.value))

async function openFileWithExternalApp() {
  if (!resolvedDocumentPath.value)
    return
  if (!isTauri()) {
    window.$message?.warning('请在桌面客户端中打开系统“打开方式”弹窗')
    return
  }
  try {
    await openFileWithDialog(resolvedDocumentPath.value)
  }
  catch (error) {
    const message = error instanceof Error
      ? error.message
      : isObject(error) && typeof error.message === 'string'
        ? error.message
        : String(error)
    window.$message?.error(message)
  }
}

async function copyFilePath() {
  const text = displayFilePath.value
  if (!rawFilePath.value)
    return
  try {
    await navigator.clipboard.writeText(text)
    window.$message?.success('已复制文件路径')
  }
  catch {
    window.$message?.warning('当前环境不支持剪贴板复制')
  }
}

function collectRelatedNodes(nodes: TPTreeNode[], list: TPTreeNode[] = []): TPTreeNode[] {
  for (const node of nodes) {
    if (node.nodeType === 'file' && !node.disabled && node.id !== props.runtime.tab.id)
      list.push(node)
    if (node.children?.length)
      collectRelatedNodes(node.children, list)
  }
  return list
}

const relatedNodes = computed(() => collectRelatedNodes(tpStore.treeData).slice(0, 6))
</script>

<template>
  <div class="job-list-overview flex flex-col gap-6px text-ui-13">
    <section class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container">
      <button
        type="button"
        class="w-full flex items-center justify-between px-10px py-8px text-left text-base-text font-600 text-ui-13"
        @click="sections.common = !sections.common"
      >
        <span class="flex items-center gap-6px">
          <SvgIcon :icon="sections.common ? 'ri:arrow-down-s-line' : 'ri:arrow-right-s-line'" class="text-[var(--text-muted)] text-ui-16" />
          <span>Common Properties</span>
        </span>
        <NTag :type="tpStore.isDirty ? 'warning' : 'success'" size="small" :bordered="false">
          {{ tpStore.isDirty ? '未保存' : '已保存' }}
        </NTag>
      </button>
      <div v-show="sections.common" class="flex flex-col gap-8px border-t border-[var(--border-color)] px-10px py-10px">
        <div class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">Active Job</span>
          <span class="truncate text-primary font-600">{{ activeJob?.jobName || '—' }}</span>
        </div>
        <div class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">Jobs Count</span>
          <span class="text-base-text font-mono">{{ jobs.length }}</span>
        </div>
        <div class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">Last Modified</span>
          <span class="text-base-text font-mono text-ui-12">{{ formattedUpdatedAt }}</span>
        </div>
        <div class="flex items-center justify-between gap-8px">
          <span class="shrink-0 text-[var(--text-muted)]">File Path</span>
          <div class="min-w-0 flex items-center gap-4px">
            <span class="truncate text-base-text font-mono text-ui-12" :title="displayFilePath">
              {{ displayFilePath }}
            </span>
            <NButton
              v-if="rawFilePath"
              quaternary
              size="tiny"
              class="shrink-0 !h-22px !w-22px !p-0"
              title="复制文件路径"
              aria-label="复制文件路径"
              @click="copyFilePath"
            >
              <template #icon>
                <SvgIcon icon="ri:file-copy-line" class="text-[var(--text-muted)] text-ui-14" />
              </template>
            </NButton>
            <NButton
              v-if="canOpenFilePath"
              quaternary
              size="tiny"
              class="shrink-0 !h-22px !w-22px !p-0"
              title="选择软件打开此文件"
              aria-label="选择软件打开此文件"
              @click="openFileWithExternalApp"
            >
              <template #icon>
                <SvgIcon icon="ri:folder-open-line" class="text-[var(--text-muted)] text-ui-14" />
              </template>
            </NButton>
          </div>
        </div>
      </div>
    </section>

    <section class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container">
      <button
        type="button"
        class="w-full flex items-center justify-between px-10px py-8px text-left text-base-text font-600 text-ui-13"
        @click="sections.stats = !sections.stats"
      >
        <span class="flex items-center gap-6px">
          <SvgIcon :icon="sections.stats ? 'ri:arrow-down-s-line' : 'ri:arrow-right-s-line'" class="text-[var(--text-muted)] text-ui-16" />
          <span>Assembly Status</span>
        </span>
      </button>
      <div v-show="sections.stats" class="flex flex-col gap-8px border-t border-[var(--border-color)] px-10px py-10px">
        <div class="flex items-center justify-between gap-6px">
          <div class="flex-1 border border-[var(--border-color)] rounded-[var(--theme-radius)] px-8px py-6px">
            <div class="text-[var(--text-muted)] text-ui-12">
              Assigned Sheets
            </div>
            <div class="text-base-text font-600 font-mono text-ui-15">
              {{ assignedCount }}
            </div>
          </div>
          <div class="flex-1 border border-[var(--border-color)] rounded-[var(--theme-radius)] px-8px py-6px">
            <div class="text-[var(--text-muted)] text-ui-12">
              Total Nodes
            </div>
            <div class="text-base-text font-600 font-mono text-ui-15">
              {{ graph.nodes.length }}
            </div>
          </div>
        </div>
        <div class="flex flex-col gap-4px border border-[var(--border-color)] rounded-[var(--theme-radius)] px-8px py-6px text-ui-11">
          <div class="text-[var(--text-muted)] font-500">
            状态说明
          </div>
          <div class="flex items-center gap-6px">
            <span class="inline-block h-6px w-6px shrink-0 rounded-full bg-[var(--text-muted)]/60" />
            <span class="text-base-text font-mono">Not assigned</span>
            <span class="text-[var(--text-muted)]">尚未为当前 Job 关联文件</span>
          </div>
          <div class="flex items-center gap-6px">
            <span class="inline-block h-6px w-6px shrink-0 rounded-full bg-success" />
            <span class="text-base-text font-mono">Ready</span>
            <span class="text-[var(--text-muted)]">已关联文件且校验通过</span>
          </div>
          <div class="flex items-center gap-6px">
            <span class="inline-block h-6px w-6px shrink-0 rounded-full bg-error" />
            <span class="text-base-text font-mono">N issues</span>
            <span class="text-[var(--text-muted)]">已关联文件但存在校验问题</span>
          </div>
          <div class="flex items-center gap-6px">
            <span class="inline-block h-6px w-6px shrink-0 rounded-full bg-info" />
            <span class="text-base-text font-mono">Unchecked</span>
            <span class="text-[var(--text-muted)]">已关联文件，暂未配置校验器</span>
          </div>
        </div>
      </div>
    </section>

    <section class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container">
      <button
        type="button"
        class="w-full flex items-center justify-between px-10px py-8px text-left text-base-text font-600 text-ui-13"
        @click="sections.related = !sections.related"
      >
        <span class="flex items-center gap-6px">
          <SvgIcon :icon="sections.related ? 'ri:arrow-down-s-line' : 'ri:arrow-right-s-line'" class="text-[var(--text-muted)] text-ui-16" />
          <span>Related</span>
        </span>
        <span class="text-[var(--text-muted)] font-normal font-mono text-ui-12">{{ relatedNodes.length }}</span>
      </button>
      <div v-show="sections.related" class="flex flex-col gap-4px border-t border-[var(--border-color)] px-10px py-10px">
        <div v-if="!relatedNodes.length" class="text-[var(--text-muted)] text-ui-12">
          暂无其他关联工程项
        </div>
        <button
          v-for="node in relatedNodes"
          :key="node.id"
          type="button"
          class="flex items-center justify-between gap-8px rounded-[var(--theme-radius)] px-6px py-5px text-left transition-colors hover:bg-[var(--hover-color)]"
          @click="tpStore.openTab(node)"
        >
          <span class="min-w-0 flex items-center gap-6px">
            <SvgIcon icon="ri:file-text-line" class="shrink-0 text-[var(--text-muted)] text-ui-14" />
            <span class="truncate text-base-text">{{ node.label }}</span>
          </span>
          <SvgIcon icon="ri:arrow-right-up-line" class="shrink-0 text-[var(--text-muted)] text-ui-14" />
        </button>
      </div>
    </section>
  </div>
</template>
