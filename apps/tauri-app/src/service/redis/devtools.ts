import type {
  RedisDevtoolsRow,
  RedisFlatResponse,
  RedisOutgoingMessage,
  RedisPushMessage,
} from './types'
import { getCurrentWindowLabel, logger } from '@/plugins/tauri'
import { emitAppEvent, listenAppEvent } from '@/services/events'

/** 流量记录器：由 RedisClient 在请求发送、响应结算、服务端推送节点调用 */
export interface RedisTrafficRecorder {
  onRequest: (message: RedisOutgoingMessage) => void
  onSettle: (requestId: string, result: RedisFlatResponse<unknown>) => void
  onPush: (message: RedisPushMessage) => void
}

/** 内存中最多保留的记录数，防止长时间运行内存无限增长 */
const MAX_ROWS = 1000

/** 淘汰 Map 中最早插入的一条记录，将容量控制在 MAX_ROWS 以内 */
function evictOldest<K, V>(map: Map<K, V>, maxSize = MAX_ROWS) {
  if (map.size <= maxSize)
    return
  const oldestKey = map.keys().next().value
  if (oldestKey !== undefined)
    map.delete(oldestKey)
}

/**
 * 开发模式记录器：缓存完整请求/响应载荷并实时广播至调试面板窗口
 *
 * TODO: Rust 侧完成后，数据源改为 Rust emit 的 `redis://devtools` 事件，面板 UI 无需改动
 */
function createDevRecorder(): RedisTrafficRecorder {
  const rows = new Map<string, RedisDevtoolsRow>()
  let source = 'main'
  let pushSeq = 0

  void getCurrentWindowLabel().then((label) => {
    source = label
  })

  // 响应调试面板打开时主动拉取的全量快照请求
  listenAppEvent('redis-devtools:sync', () => {
    void emitAppEvent('redis-devtools:snapshot', { source, rows: [...rows.values()] })
  }).catch(() => {})

  function upsert(row: RedisDevtoolsRow) {
    // 先删后插以刷新 Map 插入顺序，确保淘汰时移除最久未更新的条目
    rows.delete(row.key)
    rows.set(row.key, row)
    evictOldest(rows)
    void emitAppEvent('redis-devtools:row', row)
  }

  return {
    onRequest(message) {
      upsert({
        key: message.requestId,
        kind: 'rpc',
        name: message.method,
        source,
        status: 'pending',
        startedAt: message.timestamp,
        request: message.params,
      })
    },
    onSettle(requestId, result) {
      const row = rows.get(requestId)
      if (!row)
        return
      upsert({
        ...row,
        status: result.error ? 'error' : 'success',
        duration: Date.now() - row.startedAt,
        response: result.data ?? undefined,
        error: result.error ?? undefined,
      })
    },
    onPush(message) {
      const now = Date.now()
      pushSeq += 1
      upsert({
        key: `push-${now}-${pushSeq}`,
        kind: 'push',
        name: message.topic,
        source,
        status: 'success',
        startedAt: now,
        response: message.data,
      })
    },
  }
}

/**
 * 生产模式记录器：仅记录 RPC 耗时与状态摘要到日志（不落盘参数与响应体，避免泄露敏感数据）
 * 失败详情已由 RedisClient 以 warn 级别单独记录
 */
function createProdRecorder(): RedisTrafficRecorder {
  const pending = new Map<string, { method: string, startedAt: number }>()

  return {
    onRequest(message) {
      pending.set(message.requestId, { method: message.method, startedAt: message.timestamp })
      // 防止异常断连导致未结算请求长期滞留内存
      evictOldest(pending)
    },
    onSettle(requestId, result) {
      const item = pending.get(requestId)
      if (!item)
        return
      pending.delete(requestId)
      const status = result.error ? `${result.error.type}${result.error.code ? `:${result.error.code}` : ''}` : 'OK'
      void logger.info(`[redis] ${item.method} ${requestId} ${Date.now() - item.startedAt}ms ${status}`)
    },
    onPush() {},
  }
}

/** 按运行环境创建对应的 Redis 流量记录器 */
export function createTrafficRecorder(): RedisTrafficRecorder {
  return import.meta.env.DEV ? createDevRecorder() : createProdRecorder()
}
