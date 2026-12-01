<script setup lang="ts">
import type { InspectorTabConfig } from '@/views/workbench/constants/tpRegistry'
import { SvgIcon } from '@sa/components'
import { NBadge } from 'naive-ui'
import { computed, ref, shallowRef, useId, useTemplateRef } from 'vue'
import ResizeHandle from '@/components/ResizeHandle/index.vue'
import { setupIconifyOffline } from '@/plugins/iconify'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchLayoutStore } from '@/store/modules/workbenchLayout'
import { useWorkbenchTabStateStore } from '@/store/modules/workbenchTabState'
import { uiControlSizeCss } from '@/theme/typography'
import { resolveInspectorTabs } from '@/views/workbench/constants/tpRegistry'
import { useBusinessRuntime } from '../../../composables/useBusinessRuntime'
import { evaluateBusiness } from '../../../config/business/runtime'
import BusinessComponent from '../BusinessComponent.vue'
import ComponentErrorBoundary from '../ComponentErrorBoundary/index.vue'

defineOptions({
  name: 'InspectorPanel',
})

setupIconifyOffline()

const layoutStore = useWorkbenchLayoutStore()
const tpStore = useTpStore()
const tabStateStore = useWorkbenchTabStateStore()

const activeWorkbenchTab = computed(() => tpStore.activeTab)
const { config: activeConfig, context: runtimeContext, snapshot } = useBusinessRuntime(activeWorkbenchTab)
const activeData = computed(() => snapshot.value.data)
const retry = ref(0)
const resolvedTabs = computed(() => {
  void retry.value
  return evaluateBusiness(runtimeContext.value, 'visible', () => resolveInspectorTabs(activeConfig.value, runtimeContext.value))
})
const tabs = computed<InspectorTabConfig[]>(() => resolvedTabs.value.value ?? [])

const isPanelVisible = computed(() => layoutStore.secondarySidebarVisible && (tabs.value.length > 0 || Boolean(resolvedTabs.value.error)))

const fallbackActiveTab = shallowRef<string>('inspector')

const activeTab = computed<string>({
  get() {
    const list = tabs.value
    if (!list.length)
      return ''
    const wbTab = activeWorkbenchTab.value
    const preferred = wbTab
      ? tabStateStore.getTabState(wbTab.id)?.activeInspectorTabId
      : fallbackActiveTab.value
    if (preferred && list.some(item => item.id === preferred))
      return preferred
    return list[0].id
  },
  set(nextId: string) {
    const wbTab = activeWorkbenchTab.value
    if (wbTab)
      tabStateStore.setActiveInspectorTabId(wbTab.id, nextId)
    else
      fallbackActiveTab.value = nextId
  },
})

function getPanelInstanceKey(tab: InspectorTabConfig): string {
  return `${tpStore.projectSession}:${activeWorkbenchTab.value?.id ?? 'default'}:${tab.id}`
}

function getTabBadge(tab: InspectorTabConfig): number {
  if (!tab.badge || !runtimeContext.value)
    return 0
  return tab.badge(runtimeContext.value)
}

const tabId = useId()
const tabButtons = useTemplateRef<HTMLButtonElement[]>('tabButtons')

function handleTabKeydown(event: KeyboardEvent, index: number) {
  const list = tabs.value
  if (!list.length)
    return
  let nextIndex: number
  switch (event.key) {
    case 'ArrowRight':
      nextIndex = (index + 1) % list.length
      break
    case 'ArrowLeft':
      nextIndex = (index - 1 + list.length) % list.length
      break
    case 'Home':
      nextIndex = 0
      break
    case 'End':
      nextIndex = list.length - 1
      break
    default: return
  }
  event.preventDefault()
  activeTab.value = list[nextIndex].id
  const button = tabButtons.value?.[nextIndex]
  button?.focus({ preventScroll: true })
  button?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

const sidebarWidth = ref<number>(340)
const isMaximized = ref(false)

/** 手动拖拽过程中重置最大化状态 */
function handleResize() {
  if (isMaximized.value) {
    isMaximized.value = false
  }
}
</script>

<template>
  <div :style="{ display: isPanelVisible ? undefined : 'none' }" class="h-full flex shrink-0 items-center">
    <!-- 辅助侧边栏显示时可拖拽调节宽度 -->
    <ResizeHandle
      v-model="sidebarWidth"
      direction="col"
      :reverse="true"
      :min="260"
      :max="600"
      title="拖拽调节宽度"
      @resize="handleResize"
    />

    <aside
      :style="{ width: `${sidebarWidth}px` }"
      class="z-20 h-full flex flex-col shrink-0 select-none overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)] text-[var(--text-muted)]"
    >
      <div v-if="resolvedTabs.error" role="alert" class="p-12px text-error text-ui-12">
        {{ resolvedTabs.error }}
        <button type="button" @click="retry++">
          重试
        </button>
      </div>
      <div class="sidebar-tabs" role="tablist" aria-label="辅助侧边栏">
        <button
          v-for="(tab, index) in tabs"
          :id="`${tabId}-tab-${tab.id}`"
          :key="tab.id"
          ref="tabButtons"
          type="button"
          role="tab"
          class="sidebar-tab"
          :class="{ 'is-active': activeTab === tab.id }"
          :style="{ minHeight: uiControlSizeCss(32) }"
          :aria-selected="activeTab === tab.id"
          :aria-controls="`${tabId}-panel-${tab.id}`"
          :tabindex="activeTab === tab.id ? 0 : -1"
          @click="activeTab = tab.id"
          @keydown="handleTabKeydown($event, index)"
        >
          <span class="sidebar-tab-background" aria-hidden="true" />
          <SvgIcon v-if="tab.icon" :icon="tab.icon" class="shrink-0 text-ui-16" aria-hidden="true" />
          <span>{{ tab.label }}</span>
          <NBadge
            v-if="getTabBadge(tab) > 0"
            :value="getTabBadge(tab)"
            type="error"
            size="small"
            class="ml-2px"
          />
        </button>
      </div>
      <div
        v-for="tab in tabs"
        v-show="activeTab === tab.id"
        :id="`${tabId}-panel-${tab.id}`"
        :key="tab.id"
        role="tabpanel"
        :aria-labelledby="`${tabId}-tab-${tab.id}`"
        tabindex="0"
        class="sidebar-tab-panel"
      >
        <ComponentErrorBoundary
          v-if="tab.component && activeTab === tab.id"
          :key="getPanelInstanceKey(tab)"
          :node-id="getPanelInstanceKey(tab)"
          :node-label="tab.label"
          :component-key="activeWorkbenchTab?.componentKey"
          :file-name="tpStore.fileName"
          :data-path="activeWorkbenchTab?.dataPath"
          :raw-data="activeData"
        >
          <BusinessComponent v-if="runtimeContext" :entry="tab" :runtime="runtimeContext" />
        </ComponentErrorBoundary>
      </div>
    </aside>
  </div>
</template>

<style scoped>
.sidebar-tabs {
  display: flex;
  flex-shrink: 0;
  overflow-x: auto;
  padding-right: 8px;
  border-bottom: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
  scrollbar-width: thin;
}

.sidebar-tab {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-shrink: 0;
  align-items: center;
  gap: 4px;
  padding: 0 12px;
  border: 0;
  background: transparent;
  color: var(--text-muted);
  font: inherit;
  font-size: var(--app-font-size);
  white-space: nowrap;
  cursor: pointer;
}

.sidebar-tab-background {
  position: absolute;
  inset: 0;
  z-index: -1;
  border-radius: var(--theme-radius) var(--theme-radius) 0 0;
  color: transparent;
  background: currentColor;
  pointer-events: none;
  transition: color 150ms;
}

.sidebar-tab:not(.is-active):hover .sidebar-tab-background {
  color: var(--hover-color);
  border-radius: var(--theme-radius);
}

.sidebar-tab.is-active {
  z-index: 1;
  color: rgb(var(--primary-color));
}

.sidebar-tab.is-active .sidebar-tab-background {
  color: var(--panel-bg-color);
}

/* The selected tab joins its panel; the first tab stays flush with the left edge. */
.is-active .sidebar-tab-background::before,
.is-active .sidebar-tab-background::after {
  content: '';
  position: absolute;
  bottom: 0;
  width: 8px;
  height: 8px;
}

.is-active .sidebar-tab-background::before {
  right: 100%;
  background: radial-gradient(circle at 0 0, transparent 8px, currentColor 8px);
}

.is-active .sidebar-tab-background::after {
  left: 100%;
  background: radial-gradient(circle at 100% 0, transparent 8px, currentColor 8px);
}

.sidebar-tab:first-child.is-active .sidebar-tab-background {
  border-top-left-radius: 0;
}

.sidebar-tab:first-child.is-active .sidebar-tab-background::before {
  content: none;
}

.sidebar-tab:not(:last-child)::after {
  content: '';
  position: absolute;
  right: 0;
  top: 50%;
  width: 1px;
  height: 16px;
  transform: translateY(-50%);
  background: var(--border-color);
  pointer-events: none;
}

.sidebar-tab:is(.is-active, :hover)::after,
.sidebar-tab:has(+ .sidebar-tab:is(.is-active, :hover))::after {
  display: none;
}

.sidebar-tab:focus-visible,
.sidebar-tab-panel:focus-visible {
  outline: 2px solid rgb(var(--primary-color));
  outline-offset: -2px;
}

.sidebar-tab-panel {
  flex: 1;
  min-height: 0;
  overflow: auto;
  padding: 6px;
  background: var(--panel-bg-color);
  color: rgb(var(--base-text-color));
}

@media (prefers-reduced-motion: reduce) {
  .sidebar-tab-background {
    transition: none;
  }
}
</style>
