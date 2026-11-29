import type { PinRowSelection } from '../src/views/workbench/components/business/pin-map/pin-table.types'
import type { BUSINESS_VIEW_CONFIGS } from '../src/views/workbench/config/business'
import type { BusinessRuntimeContext } from '../src/views/workbench/config/business/types'
import PinRowInspector from '../src/views/workbench/components/business/pin-map/PinRowInspector.vue'
import { bindBusinessComponent } from '../src/views/workbench/config/business/types'

/** 由 vue-tsc 检查负例；预期错误消失也必须导致检查失败。 */
export function checkBusinessConfigTypes(ctx: BusinessRuntimeContext<{ enabled: boolean }, PinRowSelection>) {
  // @ts-expect-error 领域数据通过只读接口暴露。
  ctx.data.enabled = true
  // @ts-expect-error selection 不携带可过期的数组位置。
  void ctx.selection?.path
  const bind = bindBusinessComponent<{ enabled: boolean }, PinRowSelection>()
  bind(PinRowInspector, {
    resolveProps: value => ({ rowSelection: value.selection }),
  })
  bind(PinRowInspector, {
    // @ts-expect-error 动态 props 必须符合组件 props 类型。
    resolveProps: () => ({ rowSelection: 42 }),
  })
  // @ts-expect-error 注册表的 key 不允许退化为任意 string。
  const invalidKey: keyof typeof BUSINESS_VIEW_CONFIGS = 'MissingBusiness'
  return invalidKey
}
