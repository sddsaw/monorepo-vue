import type { App } from 'vue'
import { logger } from './tauri/logger'

export function setupAppErrorHandle(app: App) {
  app.config.errorHandler = (err, vm, info) => {
    const componentName = vm?.$options?.name || vm?.$options?.__name
    const errorInput = err instanceof Error ? err : String(err)
    void logger.error(errorInput, {
      info,
      ...(componentName ? { component: componentName } : {}),
    })
  }
}
