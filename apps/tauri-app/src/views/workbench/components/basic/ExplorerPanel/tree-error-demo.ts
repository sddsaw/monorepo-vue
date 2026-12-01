import type { TPTreeNode } from '@/core/tpModule'
import { getDemoTreeIssues, getTreeErrorCounts } from '@/core/tree-errors'

/** 仅在 SCU(0) 模拟 3 个异常；复用只读异常列表，不复制工程树。 */
export function getDemoTreeErrorCounts(nodes: TPTreeNode[]): Map<string, number> {
  return getTreeErrorCounts(nodes, getDemoTreeIssues(nodes))
}
