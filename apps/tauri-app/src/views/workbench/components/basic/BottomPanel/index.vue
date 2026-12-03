<script setup lang="ts">
import type { ChromeTabItem } from '@/components/ChromeTabs/index.vue'
import type { TPTreeNode, TPValidationIssue } from '@/core/tpModule'
import {
  NBadge,
  NButton,
  NEmpty,
  NScrollbar,
  NTag,
  NTooltip,
} from 'naive-ui'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import ChromeTabs from '@/components/ChromeTabs/index.vue'
import ResizeHandle from '@/components/ResizeHandle/index.vue'
import { indexTreeNodesByPath, matchIssueNodeId } from '@/core/tree-errors'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchLayoutStore } from '@/store/modules/workbenchLayout'
import { useWorkbenchTabStateStore } from '@/store/modules/workbenchTabState'
import OutputTerminal from './components/OutputTerminal.vue'
import { generateBulkLogs, startMockLogStream } from './mockLog'

defineOptions({
  name: 'BottomPanel',
})

const tpStore = useTpStore()
const layoutStore = useWorkbenchLayoutStore()
const tabStateStore = useWorkbenchTabStateStore()
let problemScrollSeq = 0

interface ProblemItem {
  text: string
  issue?: TPValidationIssue
}

const problemItems = computed<ProblemItem[]>(() => {
  const issues = tpStore.validationResult.issues ?? []
  if (issues.length > 0) {
    return issues.map(issue => ({
      text: issue.displayMessage ?? issue.message,
      issue,
    }))
  }
  return tpStore.validationResult.errors.map(text => ({ text }))
})

function findTreeNodeById(nodes: readonly TPTreeNode[], targetId: string): TPTreeNode | undefined {
  for (const node of nodes) {
    if (node.id === targetId)
      return node
    if (node.children?.length) {
      const matched = findTreeNodeById(node.children, targetId)
      if (matched)
        return matched
    }
  }
  return undefined
}

function locateProblemItem(item: ProblemItem) {
  const issue = item.issue
  if (!issue?.dataPath?.length)
    return
  const nodesByPath = indexTreeNodesByPath(tpStore.treeData)
  const nodeId = matchIssueNodeId(nodesByPath, issue.dataPath)
  if (!nodeId)
    return
  const targetNode = findTreeNodeById(tpStore.treeData, nodeId)
  if (!targetNode || targetNode.nodeType !== 'file' || targetNode.disabled)
    return
  tpStore.openTab(targetNode)
  if (issue.rowKey) {
    tabStateStore.setSelection(targetNode.id, {
      kind: 'problem-row',
      entityId: issue.rowKey,
      scrollRequest: ++problemScrollSeq,
    })
  }
}

const activeTab = ref<'problems' | 'logs' | 'output'>('problems')
const bottomTabs: ChromeTabItem[] = [
  { key: 'problems', label: '问题 (Problems)', icon: 'ri:error-warning-line' },
  { key: 'logs', label: '本地日志 (Logs)', icon: 'ri:file-list-3-line' },
  { key: 'output', label: '输出 (Output)', icon: 'ri:terminal-box-line' },
]
const isMaximized = ref(false)
const panelHeight = ref<number>(300)
const previousHeight = ref<number>(300)
const logsCleared = ref(false)
const outputTerminalRef = ref<InstanceType<typeof OutputTerminal> | null>(null)
const problemsScrollbarRef = ref<InstanceType<typeof NScrollbar> | null>(null)
const problemsContentRef = ref<HTMLElement | null>(null)
let pendingProblemsScroll = false

async function scrollProblemsToBottom(behavior: ScrollBehavior = 'smooth') {
  if (!layoutStore.bottomPanelVisible || activeTab.value !== 'problems') {
    pendingProblemsScroll = true
    return
  }
  pendingProblemsScroll = false
  await nextTick()
  const contentHeight = problemsContentRef.value?.scrollHeight ?? 0
  if (contentHeight > 0)
    problemsScrollbarRef.value?.scrollTo({ top: contentHeight, behavior })
}

watch(
  () => problemItems.value.length,
  (newLen, oldLen) => {
    if (newLen > 0 && newLen !== oldLen)
      void scrollProblemsToBottom(oldLen === 0 ? 'auto' : 'smooth')
  },
)

watch(
  () => [layoutStore.bottomPanelVisible, activeTab.value] as const,
  ([visible, tab]) => {
    if (visible && tab === 'problems' && pendingProblemsScroll)
      void scrollProblemsToBottom('auto')
  },
)

// --- Mock 日志流控制 ---
const isMockStreaming = ref(true)
let stopMockStream: (() => void) | null = null

function toggleMockStream() {
  if (isMockStreaming.value) {
    stopMockStream?.()
    stopMockStream = null
    isMockStreaming.value = false
  }
  else {
    isMockStreaming.value = true
    stopMockStream = startMockLogStream((line) => {
      outputTerminalRef.value?.appendLog(line)
    }, 400)
  }
}

/** 一键灌入 1000 条日志用于性能压测 */
function injectBulkLogs() {
  const bulk = generateBulkLogs(1000)
  bulk.forEach(line => outputTerminalRef.value?.appendLog(line))
}

onMounted(() => {
  // 默认启动 mock 日志推送
  stopMockStream = startMockLogStream((line) => {
    outputTerminalRef.value?.appendLog(line)
  }, 400)
  if (problemItems.value.length > 0)
    void scrollProblemsToBottom('auto')
})

onBeforeUnmount(() => {
  stopMockStream?.()
  stopMockStream = null
})

/** 手动拖拽过程中重置最大化状态 */
function handleResize() {
  if (isMaximized.value) {
    isMaximized.value = false
  }
}

/** 切换最大化与恢复原高度 */
function toggleMaximize() {
  if (isMaximized.value) {
    panelHeight.value = previousHeight.value
    isMaximized.value = false
  }
  else {
    previousHeight.value = panelHeight.value
    isMaximized.value = true
  }
}
</script>

<template>
  <div
    :style="{ display: layoutStore.bottomPanelVisible ? undefined : 'none' }"
    class="w-full flex flex-col"
    :class="isMaximized ? 'absolute inset-0 z-30 h-full' : 'shrink-0'"
  >
    <!-- 底部面板显示时可拖拽调节高度 -->
    <ResizeHandle
      v-show="!isMaximized"
      v-model="panelHeight"
      direction="row"
      :reverse="true"
      :min="300"
      :max="500"
      title="拖拽调节高度"
      @resize="handleResize"
    />

    <section
      :style="isMaximized ? undefined : { height: `${panelHeight}px` }"
      :class="isMaximized ? 'min-h-0 flex-1' : 'shrink-0'"
      class="z-20 w-full flex flex-col select-none overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)] text-xs"
    >
      <div class="min-h-0 flex flex-col flex-1 overflow-hidden">
        <ChromeTabs
          v-model="activeTab"
          :items="bottomTabs"
          class="bottom-chrome-tabs shrink-0 border-b border-[var(--border-color)]"
        >
          <template #default="{ item }">
            <span class="inline-flex items-center gap-1.5">
              <span>{{ item.label }}</span>
              <NBadge
                v-if="item.key === 'problems'"
                :value="tpStore.validationResult.errors.length"
                :type="tpStore.validationResult.errors.length > 0 ? 'error' : 'default'"
                :color="tpStore.validationResult.errors.length > 0 ? undefined : 'var(--hover-color)'"
                :show-zero="true"
                size="small"
              />
            </span>
          </template>

          <!-- 选项卡右侧操作区 -->
          <template #actions>
            <div class="flex items-center gap-1">
              <!-- 重新校验 DRC -->
              <NTooltip v-if="activeTab === 'problems'" placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    class="text-[var(--text-muted)] !h-22px !w-22px !p-0 hover:text-base-text"
                    @click="tpStore.runValidation()"
                  >
                    <template #icon>
                      <SvgIcon icon="ri:refresh-line" class="text-ui-13" />
                    </template>
                  </NButton>
                </template>
                <span>重新执行 DRC 校验</span>
              </NTooltip>

              <!-- 清空日志 -->
              <NTooltip v-if="activeTab === 'logs'" placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    class="text-[var(--text-muted)] !h-22px !w-22px !p-0 hover:text-base-text"
                    @click="logsCleared = true"
                  >
                    <template #icon>
                      <SvgIcon icon="ri:delete-bin-line" class="text-ui-13" />
                    </template>
                  </NButton>
                </template>
                <span>清空日志</span>
              </NTooltip>

              <!-- 模拟推流控制 (播放 / 暂停) -->
              <NTooltip v-if="activeTab === 'output'" placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    :class="isMockStreaming ? 'text-success hover:text-success' : 'text-[var(--text-muted)] hover:text-base-text'"
                    class="!h-22px !w-22px !p-0"
                    :aria-label="isMockStreaming ? '暂停模拟日志推流' : '恢复模拟日志推流'"
                    @click="toggleMockStream"
                  >
                    <template #icon>
                      <SvgIcon :icon="isMockStreaming ? 'ri:pause-line' : 'ri:play-line'" class="text-ui-13" />
                    </template>
                  </NButton>
                </template>
                <span>{{ isMockStreaming ? '暂停模拟日志推流' : '恢复模拟日志推流' }}</span>
              </NTooltip>

              <!-- 一键压测注入 1000 条 -->
              <NTooltip v-if="activeTab === 'output'" placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    class="text-warning !h-22px !w-22px !p-0 hover:text-warning"
                    aria-label="灌入 1,000 条日志"
                    @click="injectBulkLogs"
                  >
                    <template #icon>
                      <SvgIcon icon="ri:flashlight-line" class="text-ui-13" />
                    </template>
                  </NButton>
                </template>
                <span>灌入 1,000 条日志 (性能压测)</span>
              </NTooltip>

              <!-- 最大化 / 还原切换 -->
              <NTooltip placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    class="text-[var(--text-muted)] !h-22px !w-22px !p-0 hover:text-base-text"
                    :aria-label="isMaximized ? '还原面板大小' : '最大化面板'"
                    @click="toggleMaximize"
                  >
                    <template #icon>
                      <SvgIcon
                        :icon="isMaximized ? 'codicon:chrome-restore' : 'codicon:chrome-maximize'"
                        class="text-ui-13"
                      />
                    </template>
                  </NButton>
                </template>
                <span>{{ isMaximized ? '还原面板大小' : '最大化面板' }}</span>
              </NTooltip>

              <!-- 关闭面板 (Ctrl+J) -->
              <NTooltip placement="top" trigger="hover">
                <template #trigger>
                  <NButton
                    quaternary
                    size="tiny"
                    class="text-[var(--text-muted)] !h-22px !w-22px !p-0 hover:text-base-text"
                    aria-label="关闭面板"
                    @click="layoutStore.setBottomPanelVisible(false)"
                  >
                    <template #icon>
                      <SvgIcon icon="ri:close-line" class="text-ui-14" />
                    </template>
                  </NButton>
                </template>
                <span>关闭面板 (Ctrl+J)</span>
              </NTooltip>
            </div>
          </template>
        </ChromeTabs>

        <div class="min-h-0 flex-1 overflow-hidden">
          <!-- 1. 问题 (Problems) 内容区 -->
          <div v-show="activeTab === 'problems'" class="h-full min-h-0">
            <NScrollbar ref="problemsScrollbarRef" class="h-full">
              <div ref="problemsContentRef" class="p-3 text-xs">
                <!-- 无问题状态：NEmpty 展示成功反馈 -->
                <div v-if="tpStore.validationResult.errors.length === 0" class="py-6">
                  <NEmpty description="当前测试程序未检测到 DRC 规则或上下限错误" size="small">
                    <template #icon>
                      <SvgIcon icon="ri:checkbox-circle-line" class="text-success text-ui-28" />
                    </template>
                    <template #extra>
                      <NButton size="tiny" quaternary class="text-xs" @click="tpStore.runValidation()">
                        <template #icon>
                          <SvgIcon icon="ri:refresh-line" class="text-ui-12" />
                        </template>
                        重新校验 DRC
                      </NButton>
                    </template>
                  </NEmpty>
                </div>

                <!-- 存在校验错误：列表化展示 -->
                <div v-else class="select-text space-y-1.5">
                  <div
                    v-for="(item, idx) in problemItems"
                    :key="idx"
                    class="group flex cursor-pointer items-start gap-2.5 border border-transparent rounded p-2 transition-colors hover:border-error/40 hover:bg-error/25"
                    @click="locateProblemItem(item)"
                  >
                    <SvgIcon icon="ri:close-circle-fill" class="mt-0.5 shrink-0 text-error text-ui-15" />
                    <span class="flex-1 select-text text-error leading-relaxed">{{ item.text }}</span>
                    <NTag type="error" size="tiny" :bordered="false" class="shrink-0 font-mono text-ui-10">
                      DRC
                    </NTag>
                  </div>
                </div>
              </div>
            </NScrollbar>
          </div>

          <!-- 2. 本地日志 (Logs) 内容区 -->
          <div v-show="activeTab === 'logs'" class="h-full min-h-0">
            <NScrollbar class="h-full">
              <div class="select-text p-3 text-xs text-base-text space-y-2">
                <div v-if="logsCleared" class="py-4 text-center text-[var(--text-muted)] italic">
                  日志已清空
                </div>
                <template v-else>
                  <div class="flex items-start gap-2 text-[var(--text-muted)]">
                    <NTag size="tiny" type="info" :bordered="false" class="shrink-0 font-mono text-ui-10">
                      INFO
                    </NTag>
                    <span class="text-[var(--text-muted)]">ATE Studio 日志系统就绪，已关联本地 rolling app.log</span>
                  </div>
                  <div v-if="tpStore.fileName" class="flex items-start gap-2">
                    <NTag size="tiny" type="info" :bordered="false" class="shrink-0 font-mono text-ui-10">
                      INFO
                    </NTag>
                    <span class="text-primary">已加载测试程序: {{ tpStore.filePath }}</span>
                  </div>
                  <div v-if="tpStore.isDirty" class="flex items-start gap-2">
                    <NTag size="tiny" type="warning" :bordered="false" class="shrink-0 font-mono text-ui-10">
                      WARN
                    </NTag>
                    <span class="text-warning">检测到未保存的脏数据修改</span>
                  </div>
                </template>
              </div>
            </NScrollbar>
          </div>

          <!-- 3. 输出 (Output) 内容区 -->
          <div v-show="activeTab === 'output'" class="h-full min-h-0">
            <OutputTerminal
              ref="outputTerminalRef"
              :active="layoutStore.bottomPanelVisible && activeTab === 'output'"
              :adapter-name="tpStore.activeAdapter?.name"
              :active-tabs-count="tpStore.tabs.length"
            />
          </div>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.bottom-chrome-tabs {
  --bottom-panel-tab-height: max(32px, calc(var(--app-font-size, 14px) * 32 / 14));
  min-height: var(--bottom-panel-tab-height);
  font-size: var(--app-font-size, 12px);
}
</style>
