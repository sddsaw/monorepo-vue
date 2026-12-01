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
import { useWorkbenchTabStateStore } from '@/store/modules/workbenchTabState'
import { CHANNEL_PIN_TYPES, readChannelRows, readSiteKeys, validateChannelRows } from './channel-model'

defineOptions({ name: 'ChannelSheetOverview' })

const props = defineProps<{
  runtime: BusinessRuntimeContext
  revision?: number
}>()

const tpStore = useTpStore()
const tabStateStore = useWorkbenchTabStateStore()

const sections = reactive({
  common: true,
  stats: true,
  validation: true,
  related: true,
})

const rows = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readChannelRows(props.runtime.data, props.runtime.dataPath)
})
const siteKeys = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readSiteKeys(props.runtime.data, rows.value)
})
const issues = computed(() => validateChannelRows(rows.value, siteKeys.value))
const emptyIssueCount = computed(() =>
  issues.value.filter(item => item.kind === 'empty-pin-name' || item.kind === 'empty-type' || item.kind === 'empty-channel').length,
)
const invalidTypeCount = computed(() => issues.value.filter(item => item.kind === 'invalid-type').length)
const formatIssueCount = computed(() => issues.value.filter(item => item.kind === 'chinese-channel').length)
const duplicatePinCount = computed(() => issues.value.filter(item => item.kind === 'duplicate-pin-name').length)
const duplicateChannelCount = computed(() => issues.value.filter(item => item.kind === 'duplicate-channel').length)

const configInfo = computed(() => {
  void props.revision
  void tpStore.dataRevision
  const data = props.runtime.data
  return isObject(data) && isObject(data.config) ? data.config : undefined
})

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

const typeStats = computed(() => {
  const counts = new Map<string, number>()
  for (const type of CHANNEL_PIN_TYPES)
    counts.set(type, 0)
  for (const row of rows.value) {
    const type = row.type.trim()
    if (!type)
      continue
    counts.set(type, (counts.get(type) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .map(([type, count]) => ({ type, count }))
    .sort((a, b) => (b.count > 0 ? 1 : 0) - (a.count > 0 ? 1 : 0) || b.count - a.count)
})

const tableUi = computed(() => tabStateStore.getUiState(props.runtime.tab.id, 'channel-table'))
const activeTypeFilter = computed(() => {
  if (tableUi.value.searchColumn === 'type' && typeof tableUi.value.search === 'string' && tableUi.value.search)
    return tableUi.value.search
  return ''
})

function toggleTypeFilter(type: string) {
  const ui = tableUi.value
  if (activeTypeFilter.value === type) {
    ui.search = ''
    ui.searchColumn = 'all'
    return
  }
  ui.searchColumn = 'type'
  ui.search = type
}

function clearFilter() {
  tableUi.value.search = ''
  tableUi.value.searchColumn = 'all'
}

function openIssuesTab() {
  tabStateStore.setActiveInspectorTabId(props.runtime.tab.id, 'issues')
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
  <div class="channel-sheet-overview flex flex-col gap-6px text-ui-13">
    <!-- 1. Common Properties -->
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
          <span class="text-[var(--text-muted)]">Sheet Name</span>
          <span class="truncate text-base-text font-500">{{ runtime.tab.label || 'Channel Map' }}</span>
        </div>
        <div class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">Row Count</span>
          <span class="text-base-text font-mono">
            {{ rows.length }}
            <span class="text-[var(--text-muted)] text-ui-12">({{ siteKeys.length }} Sites)</span>
          </span>
        </div>
        <div v-if="configInfo?.DIB_ID" class="flex items-center justify-between gap-8px">
          <span class="text-[var(--text-muted)]">DIB ID</span>
          <span class="text-base-text font-mono text-ui-12">{{ configInfo.DIB_ID }}</span>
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

    <!-- 2. Channel Statistics -->
    <section class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container">
      <button
        type="button"
        class="w-full flex items-center justify-between px-10px py-8px text-left text-base-text font-600 text-ui-13"
        @click="sections.stats = !sections.stats"
      >
        <span class="flex items-center gap-6px">
          <SvgIcon :icon="sections.stats ? 'ri:arrow-down-s-line' : 'ri:arrow-right-s-line'" class="text-[var(--text-muted)] text-ui-16" />
          <span>Channel Statistics</span>
        </span>
        <span class="text-[var(--text-muted)] font-normal text-ui-12">点击类型可筛选</span>
      </button>
      <div v-show="sections.stats" class="flex flex-col gap-8px border-t border-[var(--border-color)] px-10px py-10px">
        <div class="flex items-center justify-between gap-6px pb-2px">
          <button
            type="button"
            class="flex-1 border rounded-[var(--theme-radius)] px-8px py-6px text-left transition-colors"
            :class="!activeTypeFilter
              ? 'border-primary bg-primary/10 text-primary'
              : 'border-[var(--border-color)] hover:bg-[var(--hover-color)]'"
            @click="clearFilter"
          >
            <div class="text-[var(--text-muted)] text-ui-12">
              Total Channels
            </div>
            <div class="font-600 font-mono text-ui-15">
              {{ rows.length }}
            </div>
          </button>
          <div class="flex-1 border border-[var(--border-color)] rounded-[var(--theme-radius)] px-8px py-6px">
            <div class="text-[var(--text-muted)] text-ui-12">
              Sites
            </div>
            <div class="text-base-text font-600 font-mono text-ui-15">
              {{ siteKeys.length }}
            </div>
          </div>
        </div>

        <div class="grid grid-cols-2 gap-6px">
          <button
            v-for="item in typeStats"
            :key="item.type"
            type="button"
            class="flex items-center justify-between border rounded-[var(--theme-radius)] px-8px py-5px text-left transition-colors"
            :class="[
              activeTypeFilter === item.type
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-[var(--border-color)] hover:bg-[var(--hover-color)]',
              item.count === 0 && activeTypeFilter !== item.type ? 'opacity-45' : '',
            ]"
            @click="toggleTypeFilter(item.type)"
          >
            <span class="truncate text-ui-13">{{ item.type }}</span>
            <span class="font-600 font-mono text-ui-13">{{ item.count }}</span>
          </button>
        </div>
      </div>
    </section>

    <!-- 3. Validation Results -->
    <section class="border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-container">
      <button
        type="button"
        class="w-full flex items-center justify-between px-10px py-8px text-left text-base-text font-600 text-ui-13"
        @click="sections.validation = !sections.validation"
      >
        <span class="flex items-center gap-6px">
          <SvgIcon :icon="sections.validation ? 'ri:arrow-down-s-line' : 'ri:arrow-right-s-line'" class="text-[var(--text-muted)] text-ui-16" />
          <span>Validation Results</span>
        </span>
        <NTag :type="issues.length ? 'error' : 'success'" size="small" :bordered="false">
          {{ issues.length ? `${issues.length} 个问题` : '通过' }}
        </NTag>
      </button>
      <div v-show="sections.validation" class="flex flex-col gap-8px border-t border-[var(--border-color)] px-10px py-10px">
        <div v-if="!issues.length" class="flex items-center gap-6px text-success">
          <SvgIcon icon="ri:checkbox-circle-line" class="shrink-0 text-ui-16" />
          <span>所有 {{ rows.length }} 条通道映射校验通过</span>
        </div>
        <template v-else>
          <div class="flex items-center justify-between text-error">
            <span>发现 {{ issues.length }} 处异常</span>
            <span class="text-[var(--text-muted)] text-ui-12">
              必填 {{ emptyIssueCount }} · 枚举 {{ invalidTypeCount }} · 格式 {{ formatIssueCount }} · 重名 {{ duplicatePinCount }} · 通道冲突 {{ duplicateChannelCount }}
            </span>
          </div>
          <NButton size="small" type="error" secondary block @click="openIssuesTab">
            查看 Issues 列表
          </NButton>
        </template>
      </div>
    </section>

    <!-- 4. Related -->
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
