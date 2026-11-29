import type { PluginOption } from 'vite'
import type { ElegantRouterOptions } from '../types.js'
import ElegantVueRouter from '@elegant-router/vue/vite'

export function setupElegantRouter(options?: ElegantRouterOptions) {
  return ElegantVueRouter({
    layouts: {
      app: 'src/layouts/index.vue',
    },
    defaultLayout: 'app',
    routePathTransformer: options?.routePathTransformer,
    onRouteMetaGen: options?.onRouteMetaGen,
  }) as PluginOption
}
