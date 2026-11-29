import type { Ref } from 'vue'
import type { BusinessRuntimeContext } from '../config/business/types'
import type { WbTabItem } from '@/store/modules/tp'
import { computed } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchTabStateStore } from '@/store/modules/workbenchTabState'
import { getBusinessViewConfig } from '../config/business'
import { resolveViewMode } from '../config/business/runtime'

/** 三个渲染壳共享模式、选中态、版本信号和会话限定命令。 */
export function useBusinessRuntime(tab: Readonly<Ref<WbTabItem | undefined>>) {
  const store = useTpStore()
  const tabState = useWorkbenchTabStateStore()
  const config = computed(() => getBusinessViewConfig(tab.value?.componentKey))
  const modes = computed(() => config.value?.main.modes ?? [])
  const viewMode = computed(() => resolveViewMode(config.value?.main, tab.value ? tabState.getTabState(tab.value.id)?.viewMode : undefined))
  const context = computed<BusinessRuntimeContext | undefined>(() => {
    const current = tab.value
    if (!current)
      return undefined
    const session = store.projectSession
    const root = store.rawJson
    const isCurrent = () => store.projectSession === session && store.rawJson === root
      && store.tabs.some(item => item.id === current.id)
    return {
      tab: current,
      data: store.getItemData(current.dataPath),
      revision: store.dataRevision,
      session,
      dataPath: current.dataPath,
      viewMode: viewMode.value,
      selection: tabState.getTabState(current.id)?.selection ?? null,
      setSelection: (selection) => {
        if (isCurrent())
          tabState.setSelection(current.id, selection)
      },
      updateField: (path, field, value) => isCurrent() && store.applyChanges([
        { dataPath: [...current.dataPath, ...path], field, value },
      ], { session }),
    }
  })
  // 必须消费整个外壳/版本；仅返回相同 raw 对象的 computed 不能传递更新。
  const snapshot = computed(() => ({ data: context.value?.data, revision: store.dataRevision, session: store.projectSession }))
  function setViewMode(mode: string) {
    if (tab.value && modes.value.some(item => item.key === mode) && store.flushDrafts(tab.value.id))
      tabState.setViewMode(tab.value.id, mode)
  }
  return { config, modes, viewMode, context, snapshot, setViewMode }
}
