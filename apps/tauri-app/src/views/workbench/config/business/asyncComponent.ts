import type { Component } from 'vue'
import { defineAsyncComponent, defineComponent, h } from 'vue'

const LoadingBusiness = defineComponent({
  setup: () => () => h('div', { role: 'status', class: 'p-12px text-ui-12 text-[var(--text-muted)]' }, '正在加载…'),
})

/** 失败交给容器错误边界，用户点击重试后重新挂载并加载。 */
export function loadBusinessComponent<T extends Component>(loader: () => Promise<{ default: T }>) {
  // 每次边界重试创建独立请求；超时但尚未结束的旧 Promise 不阻塞重试。
  return defineComponent({
    name: 'BusinessAsyncHost',
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      const component = defineAsyncComponent<T>({ loader, loadingComponent: LoadingBusiness, delay: 150, timeout: 15000 })
      return () => h(component, attrs, slots)
    },
  }) as T
}
