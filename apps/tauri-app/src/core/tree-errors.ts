import type { TPTreeNode, TPValidationIssue } from './tpModule'

const EMPTY_ISSUES: readonly TPValidationIssue[] = Object.freeze([])

/** 演示模式下 SCU(0) 的只读异常列表（不可变静态文案，避免跨视图重复分配）。 */
export const DEMO_SCU_ERROR_MESSAGES: readonly string[] = Object.freeze([
  'IDPROM 校验和异常：期望 0xA4F2，实际读取 0x0000',
  '总线时钟同步超时（50 MHz 参考时钟未锁定）',
  '背板供电轨 +12V_SYS 纹波超出容差（实测 12.68V）',
])

function findNodeByPredicate(
  branch: readonly TPTreeNode[],
  predicate: (node: TPTreeNode) => boolean,
): TPTreeNode | undefined {
  for (const node of branch) {
    if (predicate(node))
      return node
    if (node.children?.length) {
      const found = findNodeByPredicate(node.children, predicate)
      if (found)
        return found
    }
  }
  return undefined
}

/** 从树中定位 SCU(0) 并生成只读演示异常，不克隆树节点。 */
export function getDemoTreeIssues(nodes: readonly TPTreeNode[]): readonly TPValidationIssue[] {
  const target = findNodeByPredicate(
    nodes,
    node => node.nodeType === 'file' && !node.disabled && node.label === 'SCU(0)' && Boolean(node.dataPath?.length),
  )
  if (!target?.dataPath?.length)
    return EMPTY_ISSUES

  const frozenPath = Object.freeze([...target.dataPath])
  return Object.freeze(
    DEMO_SCU_ERROR_MESSAGES.map(message => Object.freeze({
      message,
      dataPath: frozenPath,
    })),
  )
}

/** 获取当前生效的只读异常列表：优先使用真实校验结果，否则按需回退到演示异常。 */
export function getActiveTreeIssues(
  nodes: readonly TPTreeNode[],
  adapterId: string | undefined,
  validationIssues: readonly TPValidationIssue[] = EMPTY_ISSUES,
  enableDemo = true,
): readonly TPValidationIssue[] {
  if (validationIssues.length > 0)
    return validationIssues
  if (enableDemo && adapterId === 'adapter.proxima-project')
    return getDemoTreeIssues(nodes)
  return EMPTY_ISSUES
}

/** 按最长前缀匹配将一条异常归属到最近的树节点 ID。 */
export function matchIssueNodeId(
  nodesByPath: ReadonlyMap<string, string>,
  dataPath: readonly (string | number)[],
): string | undefined {
  const path = [...dataPath]
  while (true) {
    const id = nodesByPath.get(JSON.stringify(path))
    if (id !== undefined)
      return id
    if (!path.length)
      return undefined
    path.pop()
  }
}

/** 建立 dataPath JSON 键到树节点 ID 的只读索引。 */
export function indexTreeNodesByPath(nodes: readonly TPTreeNode[]): Map<string, string> {
  const nodesByPath = new Map<string, string>()
  function walk(branch: readonly TPTreeNode[]) {
    for (const node of branch) {
      if (node.dataPath)
        nodesByPath.set(JSON.stringify(node.dataPath), node.id)
      if (node.children?.length)
        walk(node.children)
    }
  }
  walk(nodes)
  return nodesByPath
}

/** 每条异常只归属路径最匹配的节点，再沿树逐层汇总，避免父子路径重复计数。 */
export function getTreeErrorCounts(
  nodes: readonly TPTreeNode[],
  issues: readonly TPValidationIssue[] = EMPTY_ISSUES,
): Map<string, number> {
  const nodesByPath = indexTreeNodesByPath(nodes)
  const ownCounts = new Map<string, number>()
  const totals = new Map<string, number>()

  function initOwnCounts(branch: readonly TPTreeNode[]) {
    for (const node of branch) {
      ownCounts.set(node.id, Number.isFinite(node.errorCount) ? Math.max(0, Math.floor(node.errorCount!)) : 0)
      if (node.children?.length)
        initOwnCounts(node.children)
    }
  }
  initOwnCounts(nodes)

  for (const issue of issues) {
    const id = matchIssueNodeId(nodesByPath, issue.dataPath)
    if (id !== undefined)
      ownCounts.set(id, (ownCounts.get(id) ?? 0) + 1)
  }

  function sumBranch(branch: readonly TPTreeNode[]): number {
    let sum = 0
    for (const node of branch) {
      const count = (ownCounts.get(node.id) ?? 0) + sumBranch(node.children ?? [])
      totals.set(node.id, count)
      sum += count
    }
    return sum
  }
  sumBranch(nodes)
  return totals
}
