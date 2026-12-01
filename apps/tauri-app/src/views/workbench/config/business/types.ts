import type { Component } from 'vue'
import type { WbTabItem } from '@/store/modules/tp'

export type DataPath = (string | number)[]

/**
 * 传给业务配置解析函数（resolveProps / visible）的统一运行时上下文
 */
export interface BusinessRuntimeContext<TData = unknown, TSelection = unknown> {
  /** 当前标签页元信息 */
  tab: WbTabItem
  /** 当前业务项数据（随 tpStore.dataRevision 响应式更新） */
  data: Readonly<TData>
  revision: number
  session: number
  /** 当前业务项在工程 JSON 中的绝对路径 */
  dataPath: DataPath
  /** 当前标签页激活的渲染模式（如 'table' | 'list' | 'graph'） */
  viewMode: string
  /** 当前标签页的局部交互选中态（如表格选中行） */
  selection: TSelection | null
  /** 更新当前标签页的局部交互选中态 */
  setSelection: (next: TSelection | null) => void
  /** 按相对路径回写当前业务项字段 */
  updateField: (relativePath: DataPath, field: string, value: unknown) => boolean
}

/** 主区域可选的渲染模式声明 */
export interface ViewModeOption {
  key: string
  label: string
  icon?: string
  /** 该模式独立使用的组件（可选；不传则由主组件内部根据 viewMode prop 切换） */
  component?: Component
  /** 切换到该模式时附加的静态 props */
  props?: Record<string, unknown>
}

/** 右侧辅助栏单个页签的配置 */
export interface InspectorTabConfig<TData = unknown, TSelection = unknown, TProps extends Record<string, unknown> = Record<string, unknown>> {
  id: string
  label: string
  icon?: string
  /** 页签内渲染的组件（不传则渲染空面板，用于默认占位页签） */
  component?: Component
  /** 静态 props */
  props?: TProps
  /** 按运行时上下文计算的动态 props */
  resolveProps?: (ctx: BusinessRuntimeContext<TData, TSelection>) => TProps
  /** 动态控制该页签是否显示；全部不可见时右侧栏自动隐藏 */
  visible?: (ctx: BusinessRuntimeContext<TData, TSelection>) => boolean
  /** 动态计算页签角标数量（大于 0 时展示错误角标） */
  badge?: (ctx: BusinessRuntimeContext<TData, TSelection>) => number
}

/** 主区域组件配置 */
export interface BusinessMainConfig<TData = unknown, TSelection = unknown, TProps extends Record<string, unknown> = Record<string, unknown>> {
  component: Component
  props?: TProps
  resolveProps?: (ctx: BusinessRuntimeContext<TData, TSelection>) => TProps
  /** 支持切换的渲染模式列表（长度 > 1 时界面自动显示模式切换器） */
  modes?: ViewModeOption[]
  /** 默认渲染模式 key */
  defaultMode?: string
}

/** 单个业务类型的完整配置 */
export interface BusinessViewConfig<TData = unknown, TSelection = unknown> {
  main: BusinessMainConfig<TData, TSelection>
  /**
   * 右侧辅助栏页签：
   * - 省略（undefined）：使用默认内置的 3 个页签（Inspector / Help / Issues）
   * - 传 [] 或所有页签 visible 均为 false：隐藏右侧栏
   * - 传 1~N 个：按配置动态渲染
   */
  inspectorTabs?: InspectorTabConfig<TData, TSelection>[]
}

/** 领域配置可显式指定数据与 selection；注册表仅在查询边界擦除领域类型。 */
export function defineBusinessConfig<TData, TSelection = unknown>() {
  return <const T extends BusinessViewConfig<TData, TSelection>>(config: T) => config
}

type ComponentProps<C> = C extends new (...args: never[]) => { $props: infer P } ? P : Record<string, unknown>
type ExtraProps<C> = Partial<Omit<ComponentProps<C>, 'runtime' | 'data' | 'revision' | 'session' | 'dataPath' | 'viewMode' | 'selection' | 'setSelection'>>

/** 同一参数映射可用于主组件、模式组件和右侧组件。 */
export function bindBusinessComponent<TData, TSelection = unknown>() {
  return <C extends Component>(component: C, options: {
    props?: ExtraProps<C>
    resolveProps?: (ctx: BusinessRuntimeContext<TData, TSelection>) => ExtraProps<C>
    visible?: (ctx: BusinessRuntimeContext<TData, TSelection>) => boolean
  } = {}) => ({ component, ...options })
}
