import type { BusinessMainConfig, BusinessRuntimeContext, BusinessViewConfig, InspectorTabConfig } from './types'

export const RESERVED_BUSINESS_PROPS = ['runtime', 'data', 'revision', 'session', 'dataPath', 'viewMode', 'selection', 'setSelection'] as const

export function resolveViewMode(main?: BusinessMainConfig, stored?: string): string {
  const modes = main?.modes ?? []
  if (stored && modes.some(mode => mode.key === stored))
    return stored
  return modes.find(mode => mode.key === main?.defaultMode)?.key ?? modes[0]?.key ?? ''
}

type Intersect<U> = (U extends unknown ? (value: U) => void : never) extends (value: infer I) => void ? I : never

export function mergeBusinessConfigs<const T extends Record<string, object>[]>(...groups: T): Intersect<T[number]> {
  const merged: Record<string, BusinessViewConfig> = {}
  for (const group of groups) {
    for (const [key, entry] of Object.entries(group)) {
      // 动态注册边界统一擦除领域泛型；配置声明处保留数据和组件 props 检查。
      const config = entry as BusinessViewConfig
      if (Object.hasOwn(merged, key))
        throw new Error(`[BusinessConfig] 重复业务 key: ${key}`)
      const modes = config.main.modes ?? []
      if (new Set(modes.map(mode => mode.key)).size !== modes.length)
        throw new Error(`[BusinessConfig] ${key}: 重复模式 key`)
      if (config.main.defaultMode && !modes.some(mode => mode.key === config.main.defaultMode))
        throw new Error(`[BusinessConfig] ${key}: defaultMode 不属于 modes`)
      const tabs = config.inspectorTabs ?? []
      if (new Set(tabs.map(tab => tab.id)).size !== tabs.length)
        throw new Error(`[BusinessConfig] ${key}: 重复右侧页签 id`)
      for (const entry of [config.main, ...modes, ...tabs]) {
        if (RESERVED_BUSINESS_PROPS.some(name => Object.hasOwn(entry.props ?? {}, name)))
          throw new Error(`[BusinessConfig] ${key}: props 使用了保留参数`)
      }
      merged[key] = config
    }
  }
  // 注册边界：运行时校验后保留各域的字面量 key，查询返回统一契约。
  return merged as Intersect<T[number]>
}

export function evaluateBusiness<T>(ctx: BusinessRuntimeContext | undefined, phase: string, evaluate: () => T): { value: T, error?: undefined } | { error: string, value?: undefined } {
  try {
    return { value: evaluate() }
  }
  catch (error) {
    const message = `[${ctx?.tab.componentKey ?? 'default'} / ${ctx?.tab.id ?? '-'} / session ${ctx?.session ?? '-'} / ${phase}] ${String(error)}`
    console.error(message)
    return { error: message }
  }
}

export function resolveBusinessProps(entry: BusinessMainConfig | InspectorTabConfig, ctx: BusinessRuntimeContext, modeProps?: Record<string, unknown>) {
  const dynamic = entry.resolveProps?.(ctx) ?? {}
  if (RESERVED_BUSINESS_PROPS.some(name => Object.hasOwn(dynamic, name)))
    throw new Error('resolveProps 使用了框架保留参数')
  return { ...entry.props, ...modeProps, ...dynamic, runtime: ctx, ...ctx }
}
