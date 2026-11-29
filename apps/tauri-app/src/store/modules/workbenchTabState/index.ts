import { defineStore } from 'pinia'
import { reactive, watch } from 'vue'
import { SetupStoreId } from '@/enum'
import { useTpStore } from '@/store/modules/tp'

export interface WorkbenchTabInteractionState {
  /** 当前标签页选中的渲染模式（如 'table' | 'list' | 'graph'） */
  uiState?: Record<string, Record<string, unknown>>
  viewMode?: string
  /** 当前标签页的交互选中上下文（如当前选中行，供主区与右侧栏联动） */
  selection?: unknown
  /** 当前标签页在右侧辅助栏中激活的页签 ID */
  activeInspectorTabId?: string
}

/**
 * 按 Tab 隔离的工作台交互状态 Store：
 * - 多分屏打开同类型业务时互不串状态
 * - 关闭标签或切换工程时自动回收对应状态
 */
export const useWorkbenchTabStateStore = defineStore(SetupStoreId.WorkbenchTabState, () => {
  const tpStore = useTpStore()
  const states = reactive<Record<string, WorkbenchTabInteractionState>>({})

  function ensureState(tabId: string): WorkbenchTabInteractionState {
    if (!states[tabId])
      states[tabId] = {}
    return states[tabId]
  }

  function getTabState(tabId: string): WorkbenchTabInteractionState | undefined {
    return states[tabId]
  }

  function setViewMode(tabId: string, mode: string) {
    ensureState(tabId).viewMode = mode
  }

  function setSelection(tabId: string, selection: unknown) {
    ensureState(tabId).selection = selection
  }

  function setActiveInspectorTabId(tabId: string, inspectorTabId: string) {
    ensureState(tabId).activeInspectorTabId = inspectorTabId
  }

  function getUiState(tabId: string, namespace: string): Record<string, unknown> {
    const state = ensureState(tabId)
    state.uiState ??= {}
    return state.uiState[namespace] ??= {}
  }

  function clearTab(tabId: string) {
    delete states[tabId]
  }

  function clearAll() {
    for (const key of Object.keys(states))
      delete states[key]
  }

  watch(() => tpStore.projectSession, () => {
    clearAll()
  }, { flush: 'sync' })

  watch(
    () => tpStore.tabs.map(tab => tab.id),
    (activeIds) => {
      const idSet = new Set(activeIds)
      for (const key of Object.keys(states)) {
        if (!idSet.has(key))
          delete states[key]
      }
    },
  )

  return {
    states,
    getUiState,
    getTabState,
    setViewMode,
    setSelection,
    setActiveInspectorTabId,
    clearTab,
    clearAll,
  }
})
