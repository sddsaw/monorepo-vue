<script setup lang="ts">
import type {
  CalibrationStatus,
  LogEntry,
  MaintenanceNode,
  MaintenanceTabKey,
  TestCoverage,
} from './types'
import { SvgIcon } from '@sa/components'
import { NButton, NDivider, NInputNumber, NSelect, NTabPane, NTabs, NTooltip } from 'naive-ui'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import ResizeHandle from '@/components/ResizeHandle/index.vue'
import WindowTitleBar from '@/views/workbench/components/basic/WindowTitleBar/index.vue'
import BoardTreePanel from './components/BoardTreePanel.vue'
import LogConsolePanel from './components/LogConsolePanel.vue'
import ModulePlaceholder from './components/ModulePlaceholder.vue'
import MonitorTablePanel from './components/MonitorTablePanel.vue'
import {
  COVERAGE_OPTIONS,
  createInitialBoardTree,
  createInitialLogs,
} from './data'

defineOptions({
  name: 'MaintenanceView',
})

const router = useRouter()

// ─── 核心视图状态 ───
const activeTab = ref<MaintenanceTabKey>('Calibration')
const boardTree = ref<MaintenanceNode[]>(createInitialBoardTree())
const selectedNodeId = ref<string | null>('mio6')
const logs = ref<LogEntry[]>(createInitialLogs())
let logSeq = logs.value.length + 1

function collectAllParentIds(nodes: MaintenanceNode[]): string[] {
  const ids: string[] = []
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      ids.push(node.id, ...collectAllParentIds(node.children))
    }
  }
  return ids
}

function collectInitialCheckedLeafIds(nodes: MaintenanceNode[]): string[] {
  const ids: string[] = []
  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      ids.push(...collectInitialCheckedLeafIds(node.children))
    }
    else if (node.checked) {
      ids.push(node.id)
    }
  }
  return ids
}

const expandedKeys = ref<string[]>(collectAllParentIds(boardTree.value))
const checkedKeys = ref<string[]>(collectInitialCheckedLeafIds(boardTree.value))

// ─── 工具栏与运行配置 ───
const testCoverage = ref<TestCoverage>('Full')
const loopCount = ref<number>(1)

// ─── 执行状态 ───
const isRunning = ref(false)
const isPaused = ref(false)
const statusText = ref('Calibration Completed')
const statusTone = ref<'success' | 'running' | 'warning' | 'error'>('success')
const progressPercent = ref(0)
let runTimer: ReturnType<typeof setTimeout> | null = null
let runQueue: Array<{ leaf: MaintenanceNode, path: string }> = []
let runIndex = 0
let currentLoop = 1
let runTotalSteps = 0
let runCompletedSteps = 0

// ─── 面板拉伸尺寸（复用 Workbench ResizeHandle） ───
const treeWidth = ref(280)
const consoleHeight = ref(190)
const isConsoleMaximized = ref(false)
const previousConsoleHeight = ref(190)

function handleConsoleResize() {
  if (isConsoleMaximized.value) {
    isConsoleMaximized.value = false
  }
}

function handleToggleConsoleMaximize() {
  if (isConsoleMaximized.value) {
    consoleHeight.value = previousConsoleHeight.value
    isConsoleMaximized.value = false
  }
  else {
    previousConsoleHeight.value = consoleHeight.value
    consoleHeight.value = 400
    isConsoleMaximized.value = true
  }
}

// ─── 树遍历与辅助方法 ───
function getAllLeaves(nodes: MaintenanceNode[], prefix = ''): Array<{ leaf: MaintenanceNode, path: string }> {
  const result: Array<{ leaf: MaintenanceNode, path: string }> = []
  for (const node of nodes) {
    const path = prefix ? `${prefix}.${node.name}` : node.name
    if (node.children && node.children.length > 0) {
      result.push(...getAllLeaves(node.children, path))
    }
    else {
      result.push({ leaf: node, path })
    }
  }
  return result
}

function recomputeParentStatuses(nodes: MaintenanceNode[]): CalibrationStatus {
  let hasError = false
  let hasRunning = false
  let hasNt = false

  for (const node of nodes) {
    if (node.children && node.children.length > 0) {
      node.status = recomputeParentStatuses(node.children)
    }
    if (node.status === 'Not OK')
      hasError = true
    else if (node.status === 'Running')
      hasRunning = true
    else if (node.status === 'NT')
      hasNt = true
  }

  if (hasRunning)
    return 'Running'
  if (hasError)
    return 'Not OK'
  if (hasNt)
    return 'NT'
  return 'OK'
}

const checkedKeySet = computed(() => new Set(checkedKeys.value))

const selectedLeaves = computed(() =>
  getAllLeaves(boardTree.value).filter(item => checkedKeySet.value.has(item.leaf.id)),
)

const selectedCount = computed(() => selectedLeaves.value.length)

function formatNowTime(): string {
  return new Date().toTimeString().slice(0, 8)
}

function formatNowDate(): string {
  return new Date().toLocaleString('en-US', {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

function formatNextDate(): string {
  const next = new Date()
  next.setMonth(next.getMonth() + 6)
  return `${next.getMonth() + 1}/${next.getDate()}/${next.getFullYear()}`
}

function pushLog(level: LogEntry['level'], message: string) {
  logs.value.push({
    id: logSeq++,
    timestamp: formatNowTime(),
    level,
    message,
  })
}

// ─── 树交互事件 ───
function handleExpandAll() {
  expandedKeys.value = collectAllParentIds(boardTree.value)
}

function handleCollapseAll() {
  expandedKeys.value = []
}

function handleSelectAll() {
  if (isRunning.value)
    return
  checkedKeys.value = getAllLeaves(boardTree.value).map(item => item.leaf.id)
}

function handleClearSelection() {
  if (isRunning.value)
    return
  checkedKeys.value = []
}

// ─── 校准执行引擎（模拟） ───
function clearRunTimer() {
  if (runTimer !== null) {
    clearTimeout(runTimer)
    runTimer = null
  }
}

function startRun(targetItems?: Array<{ leaf: MaintenanceNode, path: string }>) {
  if (isRunning.value)
    return

  const items = targetItems ?? selectedLeaves.value
  if (items.length === 0) {
    window.$message?.warning('请先在左侧 System Boards 中勾选至少一个待执行的测试项')
    return
  }

  activeTab.value = 'Calibration'
  isRunning.value = true
  isPaused.value = false
  statusText.value = 'Running Calibration...'
  statusTone.value = 'running'

  const loops = Math.max(1, loopCount.value || 1)
  runQueue = items
  runIndex = 0
  currentLoop = 1
  runTotalSteps = items.length * loops
  runCompletedSteps = 0
  progressPercent.value = 0

  pushLog('info', `Starting calibration [${testCoverage.value}] — ${items.length} instance(s), ${loops} loop(s).`)
  scheduleNextStep()
}

function scheduleNextStep() {
  clearRunTimer()
  if (!isRunning.value || isPaused.value)
    return

  const loops = Math.max(1, loopCount.value || 1)
  if (runIndex >= runQueue.length) {
    if (currentLoop < loops) {
      currentLoop++
      runIndex = 0
      pushLog('info', `--- Loop ${currentLoop}/${loops} started ---`)
    }
    else {
      finishRun()
      return
    }
  }

  const current = runQueue[runIndex]
  current.leaf.status = 'Running'
  selectedNodeId.value = current.leaf.id
  recomputeParentStatuses(boardTree.value)
  pushLog('info', `Executing ${current.path} (Loop ${currentLoop}/${loops})...`)

  runTimer = setTimeout(() => {
    const isTempChannel = current.leaf.reading.includes('°C')
    const measuredValue = isTempChannel
      ? `${(46.5 + Math.random() * 4.2).toFixed(1)} °C`
      : `${(1.19 + Math.random() * 0.03).toFixed(2)} V`

    current.leaf.status = 'OK'
    current.leaf.reading = measuredValue
    current.leaf.date = formatNowDate()
    current.leaf.nextDate = formatNextDate()
    recomputeParentStatuses(boardTree.value)

    pushLog('success', `Passed ${current.path} -> ${measuredValue} [OK]`)

    runIndex++
    runCompletedSteps++
    progressPercent.value = Math.min(100, Math.round((runCompletedSteps / runTotalSteps) * 100))
    scheduleNextStep()
  }, 420)
}

function finishRun() {
  clearRunTimer()
  isRunning.value = false
  isPaused.value = false
  progressPercent.value = 100
  statusText.value = 'Calibration Completed'
  statusTone.value = 'success'
  pushLog('success', 'Calibration Completed. All selected instances verified. [Ready]')
}

function handleTogglePause() {
  if (!isRunning.value)
    return
  isPaused.value = !isPaused.value
  if (isPaused.value) {
    clearRunTimer()
    statusText.value = 'Paused'
    statusTone.value = 'warning'
    pushLog('warn', 'Execution paused by operator.')
  }
  else {
    statusText.value = 'Running Calibration...'
    statusTone.value = 'running'
    pushLog('info', 'Execution resumed.')
    scheduleNextStep()
  }
}

function handleAbortRun() {
  if (!isRunning.value)
    return
  clearRunTimer()
  for (const item of runQueue) {
    if (item.leaf.status === 'Running') {
      item.leaf.status = 'NT'
    }
  }
  recomputeParentStatuses(boardTree.value)
  isRunning.value = false
  isPaused.value = false
  progressPercent.value = 0
  statusText.value = 'Aborted'
  statusTone.value = 'error'
  pushLog('error', 'Calibration aborted by user.')
}

function handleClearLogs() {
  logs.value = []
}

function handleGoHome() {
  if (isRunning.value) {
    handleAbortRun()
  }
  router.push({ name: 'project' })
}

// ─── 键盘快捷键 ───
function handleKeyDown(e: KeyboardEvent) {
  if (e.key === 'F5' && !isRunning.value) {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey)
      startRun(getAllLeaves(boardTree.value))
    else
      startRun()
  }
  else if ((e.key === 'F7' || e.key === 'Escape') && isRunning.value) {
    e.preventDefault()
    handleAbortRun()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  clearRunTimer()
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <div class="workbench-shell flex flex-col select-none overflow-hidden bg-layout text-base-text font-sans">
    <!-- 1. 顶部原生工控风格标题栏（与工程首页、工作台一致） -->
    <WindowTitleBar
      :menus="[]"
      :show-search="false"
      :show-toolbar="false"
      :show-layout-controls="false"
      :show-adapter-status="false"
      class="shrink-0"
    />

    <!-- 2. 执行工具栏（Workbench 工具栏风格） -->
    <section
      class="flex shrink-0 flex-wrap items-center justify-between gap-x-12px gap-y-6px border-b border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px py-6px min-h-ui-32"
      aria-label="校准执行工具栏"
    >
      <div class="flex flex-wrap items-center gap-8px">
        <NTooltip trigger="hover" placement="bottom">
          <template #trigger>
            <NButton size="small" quaternary aria-label="返回工程首页" @click="handleGoHome">
              <template #icon>
                <SvgIcon icon="ph:caret-double-left-bold" class="text-ui-14" />
              </template>
              返回
            </NButton>
          </template>
          返回 Proxima 工程首页
        </NTooltip>

        <NDivider vertical class="!mx-0" />

        <NButton
          size="small"
          type="success"
          :disabled="isRunning"
          @click="startRun()"
        >
          <template #icon>
            <SvgIcon icon="ri:play-line" class="text-ui-14" />
          </template>
          Run Test
        </NButton>

        <NTooltip trigger="hover" placement="bottom">
          <template #trigger>
            <NButton
              size="small"
              secondary
              :disabled="!isRunning"
              :aria-label="isPaused ? '继续执行' : '暂停执行'"
              @click="handleTogglePause"
            >
              <template #icon>
                <SvgIcon :icon="isPaused ? 'ri:play-line' : 'ri:pause-line'" class="text-ui-16" />
              </template>
            </NButton>
          </template>
          {{ isPaused ? '继续执行 (F6)' : '暂停执行 (F6)' }}
        </NTooltip>

        <NTooltip trigger="hover" placement="bottom">
          <template #trigger>
            <NButton
              size="small"
              secondary
              type="error"
              :disabled="!isRunning"
              aria-label="中止测试"
              @click="handleAbortRun"
            >
              <template #icon>
                <SvgIcon icon="ri:close-circle-fill" class="text-ui-16" />
              </template>
            </NButton>
          </template>
          中止测试 (F7 / Esc)
        </NTooltip>

        <NDivider vertical class="!mx-0" />

        <div class="flex items-center gap-6px">
          <label class="shrink-0 text-[var(--text-muted)] text-ui-12">Test Coverage:</label>
          <NSelect
            v-model:value="testCoverage"
            size="small"
            :options="COVERAGE_OPTIONS"
            :disabled="isRunning"
            class="w-156px"
            aria-label="Test Coverage"
          />
        </div>

        <div class="flex items-center gap-6px">
          <label class="shrink-0 text-[var(--text-muted)] text-ui-12">Loop (Quantity):</label>
          <NInputNumber
            v-model:value="loopCount"
            size="small"
            :min="1"
            :max="99"
            :disabled="isRunning"
            class="w-92px"
            aria-label="Loop Quantity"
          />
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-6px">
        <NButton size="small" quaternary @click="handleExpandAll">
          <template #icon>
            <SvgIcon icon="ri:folder-open-line" class="text-ui-14" />
          </template>
          展开所有
        </NButton>
        <NButton size="small" quaternary @click="handleCollapseAll">
          <template #icon>
            <SvgIcon icon="ri:folder-line" class="text-ui-14" />
          </template>
          折叠所有
        </NButton>
        <NButton size="small" quaternary :disabled="isRunning" @click="handleSelectAll">
          <template #icon>
            <SvgIcon icon="ri:list-check-2" class="text-ui-14" />
          </template>
          全选
        </NButton>
        <NButton size="small" quaternary :disabled="isRunning" @click="handleClearSelection">
          <template #icon>
            <SvgIcon icon="ri:close-line" class="text-ui-14" />
          </template>
          清空
        </NButton>
      </div>
    </section>

    <!-- 3. 模块标签切换栏（Naive UI NTabs 风格） -->
    <div class="shrink-0 border-b border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px">
      <NTabs v-model:value="activeTab" type="line" size="small" class="maintenance-module-tabs">
        <NTabPane name="MaintenanceTest">
          <template #tab>
            <div class="flex items-center gap-6px">
              <SvgIcon icon="ri:pulse-line" class="text-ui-14" />
              <span>MaintenanceTest</span>
            </div>
          </template>
        </NTabPane>
        <NTabPane name="Calibration">
          <template #tab>
            <div class="flex items-center gap-6px">
              <SvgIcon icon="ri:equalizer-line" class="text-ui-14" />
              <span>Calibration</span>
            </div>
          </template>
        </NTabPane>
        <NTabPane name="EQM">
          <template #tab>
            <div class="flex items-center gap-6px">
              <SvgIcon icon="lucide:circuit-board" class="text-ui-14" />
              <span>EQM</span>
            </div>
          </template>
        </NTabPane>
      </NTabs>
    </div>

    <!-- 4. 主工作区（与 Workbench index.vue 相同的 m-4px + ResizeHandle 布局） -->
    <div class="relative m-4px flex flex-1 overflow-hidden rounded-md">
      <template v-if="activeTab === 'Calibration'">
        <!-- 左侧 System Boards 树 + 拖拽手柄 -->
        <div class="h-full flex shrink-0 items-center">
          <BoardTreePanel
            :style="{ width: `${treeWidth}px` }"
            :nodes="boardTree"
            :selected-node-id="selectedNodeId"
            :checked-keys="checkedKeys"
            :expanded-keys="expandedKeys"
            :selected-count="selectedCount"
            :is-running="isRunning"
            @update:checked-keys="(keys) => (checkedKeys = keys)"
            @update:expanded-keys="(keys) => (expandedKeys = keys)"
            @select-node="(id) => (selectedNodeId = id)"
          />

          <ResizeHandle
            v-model="treeWidth"
            direction="col"
            :min="200"
            :max="480"
            title="拖拽调节宽度"
          />
        </div>

        <!-- 右侧监控表与底部日志面板 -->
        <main class="min-w-0 flex flex-col flex-1 overflow-hidden">
          <MonitorTablePanel
            :nodes="boardTree"
            :expanded-keys="expandedKeys"
            :selected-node-id="selectedNodeId"
            :is-running="isRunning"
            :progress-percent="progressPercent"
            @update:expanded-keys="(keys) => (expandedKeys = keys)"
            @select-node="(id) => (selectedNodeId = id)"
          />

          <div class="w-full flex flex-col shrink-0">
            <ResizeHandle
              v-model="consoleHeight"
              direction="row"
              :reverse="true"
              :min="120"
              :max="460"
              title="拖拽调节高度"
              @resize="handleConsoleResize"
            />

            <div :style="{ height: `${consoleHeight}px` }" class="w-full shrink-0">
              <LogConsolePanel
                :logs="logs"
                :status-text="statusText"
                :status-tone="statusTone"
                :is-maximized="isConsoleMaximized"
                @clear="handleClearLogs"
                @toggle-maximize="handleToggleConsoleMaximize"
              />
            </div>
          </div>
        </main>
      </template>

      <ModulePlaceholder
        v-else
        :module="activeTab"
        @go-calibration="activeTab = 'Calibration'"
      />
    </div>
  </div>
</template>

<style scoped>
:deep(.maintenance-module-tabs .n-tabs-pane-wrapper) {
  display: none;
}

:deep(.maintenance-module-tabs .n-tabs-nav) {
  border-bottom: none;
}
</style>
