<script setup lang="ts">
import type { LogEntry } from '../types'
import { addColorAlpha } from '@sa/color'
import { SvgIcon } from '@sa/components'
import { FitAddon } from '@xterm/addon-fit'
import { Terminal } from '@xterm/xterm'
import { NBadge, NButton, NCheckbox, NTabPane, NTabs, NTooltip, useThemeVars } from 'naive-ui'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useThemeStore } from '@/store/modules/theme'
import { getUiFontSize } from '@/theme/typography'
import '@xterm/xterm/css/xterm.css'

defineOptions({
  name: 'LogConsolePanel',
})

const props = defineProps<{
  logs: LogEntry[]
  statusText: string
  statusTone: 'success' | 'running' | 'warning' | 'error'
  isMaximized: boolean
}>()

const emit = defineEmits<{
  (e: 'clear'): void
  (e: 'toggleMaximize'): void
}>()

const autoScroll = ref(true)
const terminalRef = ref<HTMLDivElement | null>(null)
const themeVars = useThemeVars()
const themeStore = useThemeStore()

const terminalFontSize = computed(() => getUiFontSize(12, themeStore.fontSize))
const terminalTheme = computed(() => {
  const { surfaceColors: surface, themeColors: colors } = themeStore
  return {
    background: surface.layout,
    foreground: surface.text,
    cursor: surface.layout,
    selectionBackground: addColorAlpha(colors.primary, 0.3),
    black: surface.layout,
    red: colors.error,
    green: colors.success,
    yellow: colors.warning,
    blue: colors.primary,
    magenta: colors.info,
    cyan: colors.info,
    white: surface.text,
    brightBlack: surface.muted,
    brightRed: colors.error,
    brightGreen: colors.success,
    brightYellow: colors.warning,
    brightBlue: colors.primary,
    brightMagenta: colors.info,
    brightCyan: colors.info,
    brightWhite: surface.text,
  }
})

let term: Terminal | null = null
let fitAddon: FitAddon | null = null
let resizeObserver: ResizeObserver | null = null
let rafId: number | null = null
let renderedCount = 0

function formatAnsiLine(entry: LogEntry): string {
  const time = `\x1B[90m[${entry.timestamp}]\x1B[0m`
  if (entry.level === 'warn')
    return `${time} \x1B[33m${entry.message}\x1B[0m`
  if (entry.level === 'error')
    return `${time} \x1B[31m${entry.message}\x1B[0m`
  if (entry.level === 'success')
    return `${time} \x1B[32m${entry.message}\x1B[0m`
  return `${time} ${entry.message}`
}

function flushNewLogs() {
  if (!term)
    return
  if (props.logs.length < renderedCount) {
    term.clear()
    renderedCount = 0
  }
  for (let i = renderedCount; i < props.logs.length; i++) {
    term.writeln(formatAnsiLine(props.logs[i]))
  }
  renderedCount = props.logs.length
  if (autoScroll.value) {
    term.scrollToBottom()
  }
}

function safeFit() {
  if (rafId !== null || !term)
    return
  rafId = requestAnimationFrame(() => {
    rafId = null
    const host = terminalRef.value
    if (!term || !host || !host.clientWidth || !host.clientHeight)
      return
    if (!term.element)
      term.open(host)
    const atBottom = term.buffer.active.viewportY === term.buffer.active.baseY
    fitAddon?.fit()
    if (atBottom && autoScroll.value)
      term.scrollToBottom()
  })
}

watch(() => props.logs.length, flushNewLogs)

watch(terminalTheme, (theme) => {
  if (term)
    term.options.theme = theme
})

watch(terminalFontSize, (size) => {
  if (term) {
    term.options.fontSize = size
    safeFit()
  }
})

onMounted(() => {
  if (!terminalRef.value)
    return

  term = new Terminal({
    theme: terminalTheme.value,
    fontSize: terminalFontSize.value,
    fontFamily: 'Consolas, Menlo, Monaco, "Courier New", monospace',
    lineHeight: 1.45,
    cursorBlink: false,
    disableStdin: true,
    scrollback: 20000,
    convertEol: true,
  })

  fitAddon = new FitAddon()
  term.loadAddon(fitAddon)

  renderedCount = 0
  flushNewLogs()
  safeFit()

  resizeObserver = new ResizeObserver(() => {
    safeFit()
  })
  resizeObserver.observe(terminalRef.value)
})

onBeforeUnmount(() => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  resizeObserver?.disconnect()
  resizeObserver = null
  term?.dispose()
  term = null
  fitAddon = null
})
</script>

<template>
  <section
    class="z-20 h-full w-full flex flex-col shrink-0 select-none overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)]"
    aria-label="Output Log Console"
  >
    <div class="min-h-0 flex flex-col flex-1 overflow-hidden">
      <NTabs
        default-value="console"
        type="line"
        size="small"
        class="bottom-panel-tabs h-full flex flex-col"
        pane-class="min-h-0 flex-1 overflow-hidden !p-0"
      >
        <NTabPane name="console">
          <template #tab>
            <div class="flex items-center gap-6px">
              <SvgIcon icon="ri:terminal-box-line" class="text-ui-13" />
              <span>Output Log Console</span>
              <NBadge
                :value="logs.length"
                type="default"
                color="var(--hover-color)"
                :show-zero="true"
                size="small"
              />
            </div>
          </template>

          <!-- 复用 Workbench OutputTerminal 同款 xterm.js 终端 -->
          <div
            class="output-terminal-wrapper relative h-full w-full overflow-hidden bg-layout py-1 pl-2 pr-1"
            :style="{
              '--terminal-scrollbar-width': themeVars.scrollbarWidth,
              '--terminal-scrollbar-radius': themeVars.scrollbarBorderRadius,
              '--terminal-scrollbar-color': themeVars.scrollbarColor,
              '--terminal-scrollbar-color-hover': themeVars.scrollbarColorHover,
              '--terminal-scrollbar-bezier': themeVars.cubicBezierEaseInOut,
            }"
          >
            <div ref="terminalRef" class="h-full w-full" />
          </div>
        </NTabPane>

        <template #suffix>
          <div class="flex items-center gap-8px pr-8px">
            <NCheckbox v-model:checked="autoScroll" size="small">
              <span class="text-[var(--text-muted)] text-ui-12">自动滚屏</span>
            </NCheckbox>

            <NTooltip trigger="hover" placement="top">
              <template #trigger>
                <NButton size="tiny" quaternary aria-label="清空日志" @click="emit('clear')">
                  <template #icon>
                    <SvgIcon icon="ri:delete-bin-line" class="text-ui-14" />
                  </template>
                  清空日志
                </NButton>
              </template>
              清空控制台日志
            </NTooltip>

            <NTooltip trigger="hover" placement="top">
              <template #trigger>
                <NButton
                  size="tiny"
                  quaternary
                  :aria-label="isMaximized ? '恢复默认高度' : '最大化控制台'"
                  @click="emit('toggleMaximize')"
                >
                  <template #icon>
                    <SvgIcon
                      :icon="isMaximized ? 'ri:contract-up-down-line' : 'ri:expand-up-down-line'"
                      class="text-ui-14"
                    />
                  </template>
                </NButton>
              </template>
              {{ isMaximized ? '恢复默认高度' : '最大化控制台' }}
            </NTooltip>
          </div>
        </template>
      </NTabs>
    </div>

    <!-- 底部遥测状态栏 -->
    <div class="flex shrink-0 flex-wrap items-center justify-between gap-8px border-t border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px py-4px text-[var(--text-muted)] font-mono text-ui-12 min-h-ui-28">
      <div class="flex flex-wrap items-center gap-14px">
        <span>
          Status:
          <strong :class="`telemetry-${statusTone}`">{{ statusText }}</strong>
        </span>
        <span>
          TDI: <strong class="telemetry-info">OK</strong>
        </span>
        <span>
          PWR: <strong class="telemetry-success">ON</strong>
        </span>
      </div>
      <span class="shrink-0">
        Program: generic_test_runner.so
      </span>
    </div>
  </section>
</template>

<style scoped>
:deep(.bottom-panel-tabs .n-tabs-nav) {
  padding-left: 12px;
  background-color: var(--toolbar-bg-color);
  border-bottom: 1px solid var(--border-color);
}

:deep(.bottom-panel-tabs .n-tabs-pane-wrapper) {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.output-terminal-wrapper :deep(.xterm) {
  height: 100%;
  padding: 0;
}

.output-terminal-wrapper :deep(.xterm-viewport) {
  background-color: transparent;
}

.output-terminal-wrapper :deep(.xterm-scrollable-element > .scrollbar.vertical > .slider) {
  background: transparent;
}

.output-terminal-wrapper :deep(.xterm-scrollable-element > .scrollbar.vertical > .slider::before) {
  content: '';
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: var(--terminal-scrollbar-width);
  transform: translateX(-50%);
  border-radius: var(--terminal-scrollbar-radius);
  background-color: var(--terminal-scrollbar-color);
  pointer-events: none;
  transition: background-color 200ms var(--terminal-scrollbar-bezier);
}

.output-terminal-wrapper :deep(.xterm-scrollable-element > .scrollbar.vertical > .slider:hover::before),
.output-terminal-wrapper :deep(.xterm-scrollable-element > .scrollbar.vertical > .slider.active::before) {
  background-color: var(--terminal-scrollbar-color-hover);
}

.output-terminal-wrapper :deep(.xterm-scrollable-element > .scrollbar.invisible.fade) {
  transition: opacity 200ms var(--terminal-scrollbar-bezier);
}

.telemetry-success {
  color: rgb(var(--success-color));
}

.telemetry-running,
.telemetry-info {
  color: rgb(var(--primary-color));
}

.telemetry-warning {
  color: rgb(var(--warning-color));
}

.telemetry-error {
  color: rgb(var(--error-color));
}
</style>
