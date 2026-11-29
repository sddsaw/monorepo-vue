import type { BusinessRuntimeContext, BusinessViewConfig, InspectorTabConfig } from './types'
import { DEFAULT_INSPECTOR_TABS } from './defaultInspector'
import { LEVELS_CONFIGS } from './levels.config'
import { PIN_MAP_CONFIGS } from './pin-map.config'
import { PROJECT_CONFIGS } from './project.config'
import { mergeBusinessConfigs } from './runtime'
import { TEST_FLOW_CONFIGS } from './test-flow.config'

export * from './defaultInspector'
export * from './types'

/**
 * 汇总全部业务域配置（后续新增业务只需在对应域的 *.config.ts 中补充并在此汇入）
 */
export const BUSINESS_VIEW_CONFIGS = mergeBusinessConfigs(
  PROJECT_CONFIGS,
  TEST_FLOW_CONFIGS,
  PIN_MAP_CONFIGS,
  LEVELS_CONFIGS,
)

export function getBusinessViewConfig(key?: string): BusinessViewConfig | undefined {
  if (!key || !Object.hasOwn(BUSINESS_VIEW_CONFIGS, key))
    return undefined
  return (BUSINESS_VIEW_CONFIGS as Record<string, BusinessViewConfig>)[key]
}

/**
 * 解析当前业务应当展示的右侧页签列表：
 * - 未配置 inspectorTabs 时回退默认 3 个页签
 * - 显式配置了 inspectorTabs（含 []）时按 visible 过滤；结果为 [] 表示隐藏右侧栏
 */
export function resolveInspectorTabs(
  config: BusinessViewConfig | undefined,
  ctx: BusinessRuntimeContext | undefined,
): InspectorTabConfig[] {
  if (!config || config.inspectorTabs === undefined)
    return DEFAULT_INSPECTOR_TABS
  if (!ctx)
    return []
  return config.inspectorTabs.filter(tab => tab.visible?.(ctx) ?? true)
}
