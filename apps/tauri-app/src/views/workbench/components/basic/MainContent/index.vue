<script setup lang="ts">
import type { DockviewApi, IDockviewPanel } from 'dockview-vue'
import type { DialogReactive } from 'naive-ui'
import type { WorkbenchTabAction } from './components/TabHeader.vue'
import { addColorAlpha, transformColorWithOpacity } from '@sa/color'
import { createDockview } from 'dockview-vue'
import { useDialog } from 'naive-ui'
import { computed, onBeforeUnmount, onMounted, shallowRef, useTemplateRef, watch } from 'vue'
import { $t } from '@/locales'
import { useThemeStore } from '@/store/modules/theme'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchLayoutStore } from '@/store/modules/workbenchLayout'
import BusinessView from './components/BusinessView.vue'
import TabHeader from './components/TabHeader.vue'
import TabPanel from './components/TabPanel.vue'
import 'dockview-vue/dist/styles/dockview.css'
import './workbench-sashes.css'

defineOptions({
  name: 'MainContent',
})

interface PanelMount {
  id: string
  content: HTMLElement
  tab: HTMLElement
  panel: IDockviewPanel
}

const themeStore = useThemeStore()
const tpStore = useTpStore()
const layoutStore = useWorkbenchLayoutStore()
const dialog = useDialog()
const host = useTemplateRef<HTMLElement>('dockview')

// ─── Dockview 实例与标签同步 ───
const mounts = shallowRef<PanelMount[]>([])
let api: DockviewApi | undefined
let syncing = false
let disposed = false
let closeDialog: DialogReactive | undefined
const subscriptions: { dispose: () => void }[] = []
const elements = new Map<string, { content?: HTMLElement, tab?: HTMLElement }>()
const removedIds = new Set<string>()

function reconcileRemovedPanels() {
  if (disposed || !api)
    return
  // Reconcile a whole native operation before Vue can recreate a still-pending tab.
  for (const id of removedIds) {
    if (!api.getPanel(id)) {
      if (tpStore.closeTab(id) === false) {
        syncPanels()
        continue
      }
      elements.delete(id)
    }
  }
  removedIds.clear()
  tpStore.setActiveTab(api.activePanel?.id ?? '')
}

function createRenderer(id: string, kind: 'content' | 'tab') {
  const element = document.createElement('div')
  element.style.height = '100%'
  if (kind === 'content')
    element.style.width = '100%'
  const entry = elements.get(id) ?? {}
  entry[kind] = element
  elements.set(id, entry)
  return { element, init() {} }
}

function syncPanels() {
  if (!api || disposed)
    return
  syncing = true
  try {
    const ids = new Set(tpStore.tabs.map(tab => tab.id))
    for (const panel of api.panels) {
      if (!ids.has(panel.id)) {
        api.removePanel(panel)
        elements.delete(panel.id)
      }
    }
    for (const tab of tpStore.tabs) {
      const panel = api.getPanel(tab.id)
      if (!panel) {
        api.addPanel({
          id: tab.id,
          title: tab.label,
          component: 'business',
          tabComponent: 'business-tab',
          renderer: 'always',
          inactive: tab.id !== tpStore.activeTabId,
        })
      }
      else if (panel.title !== tab.label) {
        panel.api.setTitle(tab.label)
      }
    }
    mounts.value = api.panels.map((panel) => {
      const { content, tab } = elements.get(panel.id)!
      return { id: panel.id, content: content!, tab: tab!, panel }
    })
    const active = api.getPanel(tpStore.activeTabId)
    if (active && api.activePanel !== active)
      active.api.setActive()
  }
  finally {
    syncing = false
  }
}

function relayout() {
  if (host.value && api && !disposed)
    api.layout(host.value.clientWidth, host.value.clientHeight, true)
}

// Share the same current group order and pinned protection with the menu.
function getCloseTargets(panel: IDockviewPanel, action: WorkbenchTabAction) {
  const groupPanels = [...panel.group.panels]
  const index = groupPanels.indexOf(panel)
  return groupPanels.filter((candidate, i) => {
    if (tpStore.isTabPinned(candidate.id))
      return false
    switch (action) {
      case 'closeCurrent': return candidate === panel
      case 'closeOther': return candidate !== panel
      case 'closeLeft': return i < index
      case 'closeRight': return i > index
      case 'closeAll': return true
      default: return false
    }
  })
}

function getDisabledTabActions(id: string): WorkbenchTabAction[] {
  const panel = api?.getPanel(id)
  if (!panel)
    return []
  const closeActions: WorkbenchTabAction[] = ['closeCurrent', 'closeOther', 'closeLeft', 'closeRight', 'closeAll']
  const disabled = closeActions.filter(action => !getCloseTargets(panel, action).length)
  if (panel.group.panels.length < 2)
    disabled.push('splitRight', 'splitDown')
  return disabled
}

function handleTabAction(id: string, action: WorkbenchTabAction) {
  const panel = api?.getPanel(id)
  if (!panel)
    return
  if (action === 'pin') {
    tpStore.setTabPinned(id, !tpStore.isTabPinned(id))
    return
  }
  if (action === 'splitRight' || action === 'splitDown') {
    if (panel.group.panels.length > 1)
      panel.api.moveTo({ group: panel.group, position: action === 'splitRight' ? 'right' : 'bottom' })
    return
  }
  const targets = getCloseTargets(panel, action)
  if (closeDialog || !targets.length)
    return

  const requestedData = tpStore.rawJson
  const requestedTabs = targets.map(target => ({ panel: target, tab: tpStore.tabs.find(tab => tab.id === target.id) }))
  const closeTargets = () => {
    if (disposed || tpStore.rawJson !== requestedData)
      return
    for (const { panel: targetPanel, tab } of requestedTabs) {
      if (api?.getPanel(targetPanel.id) === targetPanel && tpStore.tabs.find(item => item.id === targetPanel.id) === tab
        && !tpStore.isTabPinned(targetPanel.id)) {
        if (tpStore.flushDrafts(targetPanel.id))
          targetPanel.api.close()
      }
    }
  }
  const dirtyCount = requestedTabs.filter(({ tab }) => tab?.isDirty).length
  if (!dirtyCount) {
    closeTargets()
    return
  }

  // 批量关闭只确认一次；取消、Esc 和关闭弹窗均不移除任何目标标签。
  closeDialog = dialog.warning({
    title: $t('workbench.tabs.closeConfirmTitle'),
    content: $t('workbench.tabs.closeConfirmContent', { count: dirtyCount }),
    positiveText: $t('workbench.tabs.closeConfirmAction'),
    negativeText: $t('common.cancel'),
    maskClosable: false,
    onPositiveClick: closeTargets,
    onAfterLeave: () => {
      closeDialog = undefined
    },
  })
}

// ─── 激活标签居中滚动 ───
const strips = new Set<HTMLElement>()
const observed = new Set<HTMLElement>()
let resizeObserver: ResizeObserver | undefined
let mutationObserver: MutationObserver | undefined
let centerFrame = 0

function centerTabs() {
  centerFrame = 0
  for (const strip of strips) {
    const overflowing = themeStore.tab.visible && strip.scrollWidth > strip.clientWidth + 1
    strip.parentElement?.classList.toggle('is-overflowing', overflowing)
    const active = strip.querySelector<HTMLElement>(':scope > .tab.active-tab')
    if (!active || strip.clientWidth === 0)
      continue
    const viewport = strip.getBoundingClientRect()
    const tab = active.getBoundingClientRect()
    // Same center-delta approach as admin's global-tab; clamp naturally at either end.
    const delta = tab.left + tab.width / 2 - viewport.left - viewport.width / 2
    const scale = viewport.width / strip.offsetWidth || 1
    const target = Math.max(0, Math.min(strip.scrollWidth - strip.clientWidth, strip.scrollLeft + delta / scale))
    if (Math.abs(strip.scrollLeft - target) > 0.5)
      strip.scrollLeft = target
  }
}

function scheduleCenter() {
  if (!centerFrame)
    centerFrame = requestAnimationFrame(centerTabs)
}

function syncStrips() {
  const current = new Set(host.value?.querySelectorAll<HTMLElement>('.tabs-container'))
  for (const strip of strips) {
    if (!current.has(strip))
      strips.delete(strip)
  }
  for (const strip of current) {
    if (!strips.has(strip))
      strips.add(strip)
  }
  // Observe tab widths too: font changes and delayed font loading can change
  // the active center without changing the strip's overall dimensions.
  const sizedElements = new Set<HTMLElement>(current)
  for (const strip of current)
    strip.querySelectorAll<HTMLElement>(':scope > .tab').forEach(tab => sizedElements.add(tab))
  for (const element of observed) {
    if (!sizedElements.has(element)) {
      resizeObserver?.unobserve(element)
      observed.delete(element)
    }
  }
  for (const element of sizedElements) {
    if (!observed.has(element)) {
      resizeObserver?.observe(element)
      observed.add(element)
    }
  }
  scheduleCenter()
}

// ─── 主题变量与派生视图数据 ───
// The editor uses compact tabs independently of the application navigation tab bar.
const tabHeight = computed(() => Math.ceil(32 * Math.max(1, themeStore.fontSize / 14)))
const tabThemeVars = computed(() => {
  const primary = themeStore.themeColors.primary
  const dark = themeStore.darkMode
  return {
    '--dock-tab-primary': primary,
    '--dock-tab-active-bg': dark
      ? transformColorWithOpacity(primary, 0.3, '#000000')
      : transformColorWithOpacity(primary, 0.1, '#ffffff'),
    '--dock-tab-active-bg-alpha': addColorAlpha(primary, dark ? 0.15 : 0.1),
    '--dock-tab-border-alpha': addColorAlpha(primary, 0.3),
    '--dock-tab-close-hover-text': dark ? '#000000' : '#ffffff',
  }
})
const panels = computed(() => mounts.value.flatMap((mount) => {
  const tab = tpStore.tabs.find(tab => tab.id === mount.id)
  return tab ? [{ ...mount, item: tab }] : []
}))

onMounted(() => {
  if (!host.value)
    return
  api = createDockview(host.value, {
    disableFloatingGroups: true,
    // Reserve a 1px hairline between groups (VS Code style) while keeping the 4px sash clear of scrollbars.
    gap: 1,
    createComponent: ({ id }) => createRenderer(id, 'content'),
    createTabComponent: ({ id }) => createRenderer(id, 'tab'),
  })
  subscriptions.push(
    api.onDidActivePanelChange((panel) => {
      if (!syncing && panel && tpStore.activeTabId !== panel.id)
        tpStore.setActiveTab(panel.id)
    }),
    api.onDidRemovePanel((panel) => {
      if (syncing)
        return
      // Moving a panel can emit remove/add. Wait until the native operation finishes.
      if (!removedIds.size)
        queueMicrotask(reconcileRemovedPanels)
      removedIds.add(panel.id)
    }),
  )
  syncPanels()

  resizeObserver = new ResizeObserver(scheduleCenter)
  mutationObserver = new MutationObserver((records) => {
    if (records.some((record) => {
      if (record.type === 'childList') {
        return record.target instanceof Element && (record.target.closest('.tabs-container') !== null
          || [...record.addedNodes, ...record.removedNodes].some(node => node instanceof Element
            && (node.matches('.groupview, .tabs-container') || node.querySelector('.tabs-container'))))
      }
      return record.target instanceof Element && record.target.matches('.tab')
        && record.target.classList.contains('active-tab') !== (record.oldValue?.split(' ').includes('active-tab') ?? false)
    })) {
      syncStrips()
    }
  })
  mutationObserver.observe(host.value, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true })
  syncStrips()
})

watch(() => tpStore.tabs.map(tab => [tab.id, tab.label]), syncPanels, { flush: 'post' })
watch(() => tpStore.activeTabId, () => {
  if (!syncing && api && api.activePanel?.id !== tpStore.activeTabId)
    api.getPanel(tpStore.activeTabId)?.api.setActive()
}, { flush: 'post' })
watch([
  () => themeStore.tab.visible,
  tabHeight,
  () => themeStore.fontSize,
  () => layoutStore.sidebarVisible,
  () => layoutStore.secondarySidebarVisible,
  () => layoutStore.bottomPanelVisible,
], relayout, { flush: 'post' })
watch([() => tpStore.activeTabId, () => themeStore.tab.mode, tabHeight], scheduleCenter, { flush: 'post' })

onBeforeUnmount(() => {
  disposed = true
  closeDialog?.destroy()
  subscriptions.forEach(subscription => subscription.dispose())
  api?.dispose()
  elements.clear()
  mutationObserver?.disconnect()
  resizeObserver?.disconnect()
  cancelAnimationFrame(centerFrame)
  strips.clear()
  observed.clear()
})

function preventSashTextSelection(event: PointerEvent) {
  if (event.button === 0 && event.target instanceof Element && event.target.closest('.sash:not(.disabled)')) {
    // Dockview 1.x does not cancel the native selection gesture (notably in WebKit).
    // Keep propagation intact: Dockview still needs pointerdown to start resizing.
    event.preventDefault()
  }
}

function openTabMenuFromKeyboard(event: KeyboardEvent) {
  if (event.key !== 'ContextMenu' && !(event.shiftKey && event.key === 'F10'))
    return
  if (!(event.target instanceof Element))
    return
  const tab = event.target.closest('.tab')?.querySelector<HTMLElement>('.workbench-dock-tab')
  if (!tab)
    return
  event.preventDefault()
  event.stopPropagation()
  const rect = tab.getBoundingClientRect()
  // Delegate at the host: Dockview can replace or move native tab wrappers when docking.
  tab.dispatchEvent(new MouseEvent('contextmenu', {
    bubbles: true,
    cancelable: true,
    clientX: rect.left,
    clientY: rect.bottom,
  }))
}
</script>

<template>
  <section
    class="workbench-editor relative min-h-0 min-w-0 flex-1 overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)]"
  >
    <div
      ref="dockview"
      class="workbench-dockview absolute left-0 top-0"
      :class="themeStore.darkMode ? 'dockview-theme-dark' : 'dockview-theme-light'"
      :data-tab-mode="themeStore.tab.mode"
      :style="{
        ...tabThemeVars,
        '--workbench-tab-height': `calc(${themeStore.tab.visible ? tabHeight : 0}px * var(--app-zoom))`,
        '--dv-tabs-and-actions-container-height': themeStore.tab.visible ? `calc(${tabHeight}px * var(--app-zoom))` : '0px',
        '--dv-tabs-and-actions-container-font-size': `calc(${themeStore.fontSize}px * var(--app-zoom))`,
      }"
      @pointerdown.capture="preventSashTextSelection"
      @keydown="openTabMenuFromKeyboard"
    />
    <div v-if="!tpStore.tabs.length" class="pointer-events-none absolute inset-0 overflow-auto">
      <BusinessView />
    </div>
    <!-- Teleport keeps Naive UI theme/message providers and Vue state across native panel moves. -->
    <template v-for="panel in panels" :key="panel.id">
      <Teleport :to="panel.content">
        <TabPanel :tab="panel.item" @activate="panel.panel.api.setActive()" />
      </Teleport>
      <Teleport :to="panel.tab">
        <TabHeader
          :tab="panel.item"
          :chrome="themeStore.tab.mode === 'chrome'"
          :get-disabled-actions="() => getDisabledTabActions(panel.id)"
          @action="handleTabAction(panel.id, $event)"
        />
      </Teleport>
    </template>
  </section>
</template>

<style scoped>
.workbench-dockview {
  /* Dockview 1.x measures pointer movement in viewport pixels. Keep its grid unzoomed. */
  zoom: calc(1 / var(--app-zoom));
  width: 100%;
  height: 100%;
  --dv-background-color: rgb(var(--layout-bg-color));
  --dv-group-view-background-color: rgb(var(--layout-bg-color));
  --dv-tabs-and-actions-container-background-color: var(--tab-bar-bg-color);
  --dv-activegroup-visiblepanel-tab-background-color: transparent;
  --dv-activegroup-hiddenpanel-tab-background-color: transparent;
  --dv-inactivegroup-visiblepanel-tab-background-color: transparent;
  --dv-inactivegroup-hiddenpanel-tab-background-color: transparent;
  --dv-activegroup-visiblepanel-tab-color: rgb(var(--base-text-color));
  --dv-activegroup-hiddenpanel-tab-color: var(--text-muted);
  --dv-inactivegroup-visiblepanel-tab-color: rgb(var(--base-text-color));
  --dv-inactivegroup-hiddenpanel-tab-color: var(--text-muted);
  --dv-tab-divider-color: var(--border-color);
  --dv-separator-border: var(--border-color);
  --dv-active-sash-color: rgb(var(--primary-color));
  --dv-drag-over-background-color: var(--active-color);
  --dv-drag-over-border-color: rgb(var(--primary-color));
  --dv-icon-hover-background-color: var(--hover-color);
  --dv-paneview-active-outline-color: rgb(var(--primary-color));
  --dv-tabs-container-scrollbar-color: var(--border-color);
}

/* Only decorate native tabs; Dockview continues to own their order, focus and drag targets. */
.workbench-dockview :deep(.tabs-and-actions-container) {
  min-height: var(--dv-tabs-and-actions-container-height);
}

/* 仅在标签栏真正横向溢出时预留 6px 滚动条轨道，平时不留多余色带。 */
.workbench-dockview :deep(.tabs-and-actions-container.is-overflowing) {
  --dv-tabs-and-actions-container-height: calc(var(--workbench-tab-height) + 6px);
}

.workbench-dockview :deep(.tabs-container) {
  min-width: 0;
  align-items: flex-start;
  overflow-x: auto;
  /* A reserved track prevents native scrollbars from squeezing tab content. */
  scrollbar-width: auto;
}

.workbench-dockview :deep(.tabs-container::-webkit-scrollbar) {
  height: 6px;
}

.workbench-dockview :deep(.tabs-container > .tab) {
  flex: 0 0 auto;
  height: var(--workbench-tab-height);
}

.workbench-dockview :deep(.tabs-container > .tab::before) {
  display: none;
}

.workbench-dockview :deep(.workbench-dock-tab) {
  box-sizing: border-box;
  transition: background-color 150ms, border-color 150ms, color 150ms;
}

.workbench-dockview :deep(.tab.active-tab .workbench-dock-tab) {
  color: var(--dock-tab-primary);
  font-weight: 600;
}

/* The computed surface marks selection; the accent also identifies the focused split. */
.workbench-dockview:not([data-tab-mode='chrome']) :deep(.groupview.active-group .tab.active-tab .workbench-dock-tab) {
  box-shadow: inset 0 2px rgb(var(--primary-color));
}

/* Connected tabs: hover stays flat; only selection joins the content surface. */
.workbench-dockview[data-tab-mode='chrome'] :deep(.tabs-and-actions-container) {
  background: var(--tab-bar-bg-color);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tabs-and-actions-container.is-overflowing) {
  background: linear-gradient(to top, var(--tab-active-bg-color) 6px, var(--tab-bar-bg-color) 6px);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tabs-container > .tab::after) {
  /* Replace Dockview's mouse-focus rectangle; keyboard focus is styled below. */
  display: none;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tabs-container) {
  padding-right: calc(8px * var(--app-zoom));
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tabs-container > .tab.active-tab) {
  z-index: 1;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab .workbench-dock-tab) {
  background: transparent;
  padding-inline: 12px;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab .dock-tab-button--dirty),
.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:focus-within .dock-tab-button) {
  visibility: visible;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.dock-chrome-background),
.workbench-dockview[data-tab-mode='chrome'] :deep(.dock-chrome-divider) {
  display: block;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:not(.active-tab):hover .dock-chrome-background) {
  color: var(--tab-hover-bg-color);
  border-radius: var(--theme-radius);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab.active-tab .dock-chrome-background),
.workbench-dockview[data-tab-mode='chrome'] :deep(.tab.active-tab:hover .dock-chrome-background) {
  color: var(--tab-active-bg-color);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab .dock-tab-button:hover) {
  background-color: #9ca3af;
  color: var(--dock-tab-close-hover-text);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab.active-tab .dock-tab-button:hover) {
  background-color: var(--dock-tab-primary);
  color: var(--dock-tab-close-hover-text);
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab.active-tab .dock-chrome-background::before),
.workbench-dockview[data-tab-mode='chrome'] :deep(.tab.active-tab .dock-chrome-background::after) {
  content: '';
}

/* The first tab meets the group boundary without an inset or a left foot. */
.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:first-child.active-tab .dock-chrome-background) {
  border-top-left-radius: 0;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:first-child.active-tab .dock-chrome-background::before) {
  content: none;
}

.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:is(.active-tab, :hover) .dock-chrome-divider),
.workbench-dockview[data-tab-mode='chrome'] :deep(.tab:has(+ .tab:is(.active-tab, :hover)) .dock-chrome-divider) {
  opacity: 0;
}

/* Button: separated bordered pills, with space above and below. */
.workbench-dockview[data-tab-mode='button'] :deep(.tabs-container > .tab) {
  padding: calc(3px * var(--app-zoom));
}

.workbench-dockview[data-tab-mode='button'] :deep(.workbench-dock-tab) {
  border: 1px solid var(--border-color);
  border-radius: 4px;
}

.workbench-dockview[data-tab-mode='button'] :deep(.tab:not(.active-tab):hover .workbench-dock-tab) {
  background-color: transparent;
  color: var(--dock-tab-primary);
  border-color: var(--dock-tab-border-alpha);
}

.workbench-dockview[data-tab-mode='button'] :deep(.tab.active-tab .workbench-dock-tab) {
  color: var(--dock-tab-primary);
  border-color: var(--dock-tab-border-alpha);
  background-color: var(--dock-tab-active-bg-alpha);
}

.workbench-dockview[data-tab-mode='button'] :deep(.tab .dock-tab-button:hover) {
  background-color: var(--dock-tab-primary);
  color: var(--dock-tab-close-hover-text);
}

/* Slider: full-height tabs with an underline on the visible panel of each group. */
.workbench-dockview[data-tab-mode='slider'] :deep(.workbench-dock-tab) {
  background-color: transparent;
  border-bottom: 2px solid transparent;
}

.workbench-dockview[data-tab-mode='slider'] :deep(.tab:not(.active-tab):hover .workbench-dock-tab) {
  background-color: transparent;
  color: var(--dock-tab-primary);
}

.workbench-dockview[data-tab-mode='slider'] :deep(.tab.active-tab .workbench-dock-tab) {
  color: var(--dock-tab-primary);
  background-color: var(--dock-tab-active-bg-alpha);
  border-bottom-color: var(--dock-tab-primary);
}

.workbench-dockview[data-tab-mode='slider'] :deep(.tab .dock-tab-button:hover) {
  background-color: var(--dock-tab-primary);
  color: var(--dock-tab-close-hover-text);
}

.workbench-dockview :deep(.tab:focus-visible) {
  outline: calc(2px * var(--app-zoom)) solid rgb(var(--primary-color));
  outline-offset: calc(-2px * var(--app-zoom));
}
</style>
