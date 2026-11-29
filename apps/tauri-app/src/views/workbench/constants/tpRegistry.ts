import type { Component } from 'vue'
import {
  BUSINESS_VIEW_CONFIGS,
  DEFAULT_INSPECTOR_TABS,
  getBusinessViewConfig,
  resolveInspectorTabs,
} from '@/views/workbench/config/business'

export type {
  BusinessMainConfig,
  BusinessRuntimeContext,
  BusinessViewConfig,
  DataPath,
  InspectorTabConfig,
  ViewModeOption,
} from '@/views/workbench/config/business'

export {
  BUSINESS_VIEW_CONFIGS,
  DEFAULT_INSPECTOR_TABS,
  getBusinessViewConfig,
  resolveInspectorTabs,
}

/**
 * 兼容旧入口：从业务配置中心派生主组件映射字典
 * 新增业务请优先在 `views/workbench/config/business/*.config.ts` 中配置
 */
export const TP_COMPONENTS: Record<string, Component> = Object.fromEntries(
  Object.entries(BUSINESS_VIEW_CONFIGS).map(([key, config]) => [key, config.main.component]),
)

/** 业务组件键名类型 */
export type TPComponentKey = keyof typeof BUSINESS_VIEW_CONFIGS

/**
 * 安全获取已注册业务主组件
 * @param key 业务组件键名
 * @returns Vue 组件构造器或 undefined
 */
export function getBusinessComponent(key: string): Component | undefined {
  return getBusinessViewConfig(key)?.main.component
}
