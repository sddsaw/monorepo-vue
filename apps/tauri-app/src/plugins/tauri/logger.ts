import { isTauri } from './env'

type LogLevel = 'trace' | 'debug' | 'info' | 'warn' | 'error'
type LogData = Record<string, unknown>

/** 缓存插件加载 Promise，避免并发日志重复触发动态导入 */
let tauriLogPluginPromise: Promise<typeof import('@tauri-apps/plugin-log')> | null = null

function loadTauriLogPlugin() {
  if (!tauriLogPluginPromise) {
    tauriLogPluginPromise = import('@tauri-apps/plugin-log').catch((err) => {
      // 加载失败时重置缓存，允许后续调用重试
      tauriLogPluginPromise = null
      throw err
    })
  }
  return tauriLogPluginPromise
}

/** 将消息体（含 Error 堆栈）与附加结构化数据格式化为单行日志文本 */
function formatLogEntry(message: string | Error, data?: LogData): string {
  const text = message instanceof Error ? (message.stack || message.message) : message
  if (!data || Object.keys(data).length === 0)
    return text

  try {
    return `${text} | ${JSON.stringify(data)}`
  }
  catch {
    return `${text} | [Unserializable data]`
  }
}

/** 控制台回退输出（trace 使用 debug 避免浏览器打印冗余调用栈） */
function logToConsole(level: LogLevel, message: string | Error, data?: LogData) {
  const text = message instanceof Error ? (message.stack || message.message) : message
  // eslint-disable-next-line no-console
  const print = level === 'trace' ? console.debug : console[level]
  if (data && Object.keys(data).length > 0) {
    print(text, data)
  }
  else {
    print(text)
  }
}

function createLogMethod<T extends string | Error = string>(level: LogLevel) {
  return async (message: T, data?: LogData): Promise<void> => {
    if (!isTauri()) {
      logToConsole(level, message, data)
      return
    }

    try {
      const logPlugin = await loadTauriLogPlugin()
      await logPlugin[level](formatLogEntry(message, data))
    }
    catch {
      // Tauri 日志插件异常时静默降级到控制台，避免日志调用本身引发未捕获异常
      logToConsole(level, message, data)
    }
  }
}

/**
 * 前端统一日志管理器
 * - Tauri 环境：通过 @tauri-apps/plugin-log 写入本地滚动日志文件与标准输出
 * - Web 环境（或插件不可用时）：降级输出至浏览器控制台
 */
export const logger = {
  trace: createLogMethod('trace'),
  debug: createLogMethod('debug'),
  info: createLogMethod('info'),
  warn: createLogMethod('warn'),
  error: createLogMethod<string | Error>('error'),
}
