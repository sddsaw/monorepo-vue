<script setup lang="ts">
import type { GlobalThemeOverrides, TreeOption } from 'naive-ui'
import type { TPTreeNode } from '@/core/tpModule'
import { SvgIcon } from '@sa/components'
import { NBadge } from 'naive-ui'
import { computed, h, ref, shallowRef, watch } from 'vue'
import ResizeHandle from '@/components/ResizeHandle/index.vue'
import { getTreeErrorCounts } from '@/core/tree-errors'
import { useThemeStore } from '@/store/modules/theme'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchLayoutStore } from '@/store/modules/workbenchLayout'
import { getUiFontSize } from '@/theme/typography'

export type { TPTreeNode }

defineOptions({
  name: 'ExplorerPanel',
})

const props = withDefaults(
  defineProps<{
    /** 树形数据源（若传入则优先使用外部数据，未传入时使用 tpStore.treeData） */
    treeData?: TPTreeNode[]
    /** 当前激活选中的节点 ID */
    activeNodeId?: string
    /** 初始宽度 (默认 248) */
    initialWidth?: number
    /** 最小宽度 (默认 200) */
    minWidth?: number
    /** 最大宽度 (默认 500) */
    maxWidth?: number
    /** 节点单行高度 (默认 28px 工业标准行高) */
    nodeHeight?: number
    /** 缩进层级宽度 (默认 16px) */
    indent?: number
  }>(),
  {
    treeData: undefined,
    activeNodeId: undefined,
    initialWidth: 300,
    minWidth: 300,
    maxWidth: 500,
    nodeHeight: 28,
    indent: 16,
  },
)

const emit = defineEmits<{
  (e: 'nodeClick', node: TPTreeNode): void
  (e: 'update:activeNodeId', id: string): void
}>()

const layoutStore = useWorkbenchLayoutStore()
const tpStore = useTpStore()

// ─── 1. 侧边栏宽度与拉伸逻辑 ───
const sidebarWidth = ref<number>(props.initialWidth)

// ─── 2. 节点树数据与展开逻辑 ───
/** 当前展开的目录节点 ID 列表 */
const expandedKeys = ref<string[]>([])
/** 替换工程树时重建 NTree，清除上一个数据源的展开动画缓存。 */
const treeVersion = shallowRef(0)

/** 当前生效的树形数据源 */
const sourceTree = computed(() => props.treeData ?? tpStore.treeData)
/** 异常变化只更新计数，不重建源树，保留用户的展开与选中状态。 */
const nodeErrorCounts = computed(() => getTreeErrorCounts(
  sourceTree.value,
  props.treeData ? [] : tpStore.validationResult.issues,
))
/** 当前生效的选中节点 ID */
const currentActiveNodeId = computed(() => (props.activeNodeId !== undefined ? props.activeNodeId : tpStore.activeNodeId))

/** ATE 工业树组件主题变量，遵循 UI 设计规范（树节点基准 13px，最小行高 28px） */
const themeStore = useThemeStore()
const treeFontSize = computed(() => getUiFontSize(13, themeStore.fontSize))
const treeNodeHeight = computed(() => Math.max(props.nodeHeight, Math.ceil(treeFontSize.value * 1.4 + 10)))
const treeThemeOverrides = computed<NonNullable<GlobalThemeOverrides['Tree']>>(() => ({
  nodeHeight: `${treeNodeHeight.value}px`,
  nodeWrapperPadding: '1px 0',
  nodeBorderRadius: 'var(--theme-radius)',
  nodeColorHover: 'var(--hover-color)',
  nodeColorPressed: 'var(--active-color)',
  nodeColorActive: 'var(--active-color)',
  nodeTextColor: 'rgb(var(--base-text-color))',
  nodeTextColorDisabled: 'var(--text-muted)',
  arrowColor: 'var(--text-muted)',
  lineColor: 'var(--border-color)',
  fontSize: `${treeFontSize.value}px`,
  lineHeight: '1.4',
}))

/** 递归查找树中的首个叶子测试项节点 (非 folder 节点) */
function findFirstLeafNode(nodes: TPTreeNode[]): TPTreeNode | null {
  for (const node of nodes) {
    if (node.nodeType === 'file' && !node.disabled) {
      return node
    }
    if (node.children?.length) {
      const child = findFirstLeafNode(node.children)
      if (child) {
        return child
      }
    }
    else if (node.nodeType !== 'folder') {
      return node
    }
  }
  return null
}

/** 找到选中节点的祖先路径；节点不存在时返回 null，顶级节点返回空路径。 */
function findAncestorKeys(nodes: TPTreeNode[], id: string): string[] | null {
  for (const node of nodes) {
    if (node.id === id)
      return []
    const ancestors = node.children && findAncestorKeys(node.children, id)
    if (ancestors)
      return [node.id, ...ancestors]
  }
  return null
}

/** 工程树初始化时只展开选中路径；后续手动展开/收起由 NTree 的 v-model 管理。 */
watch(
  sourceTree,
  (newTree) => {
    treeVersion.value += 1
    const currentPath = findAncestorKeys(newTree, currentActiveNodeId.value)
    const needsDefault = currentPath === null || (!props.treeData && tpStore.tabs.length === 0)
    const firstNode = needsDefault ? findFirstLeafNode(newTree) : null
    expandedKeys.value = firstNode
      ? findAncestorKeys(newTree, firstNode.id) ?? []
      : currentPath ?? []

    if (firstNode) {
      emit('nodeClick', firstNode)
      emit('update:activeNodeId', firstNode.id)
      if (!props.treeData)
        tpStore.openTab(firstNode)
    }
  },
  { immediate: true },
)

/** 当通过 Tab 切换或外部跳转激活节点时，自动展开其缺失的祖先目录 */
watch(currentActiveNodeId, (nodeId) => {
  if (!nodeId)
    return
  const ancestors = findAncestorKeys(sourceTree.value, nodeId)
  if (!ancestors?.length)
    return
  const missing = ancestors.filter(key => !expandedKeys.value.includes(key))
  if (missing.length)
    expandedKeys.value = [...expandedKeys.value, ...missing]
})

/** 切换目录展开/收起状态 */
function toggleExpand(id: string) {
  const idx = expandedKeys.value.indexOf(id)
  if (idx > -1) {
    expandedKeys.value.splice(idx, 1)
  }
  else {
    expandedKeys.value.push(id)
  }
}

/** 拦截整行节点点击：目录类型仅展开/折叠，文件类型打开对应工作区 Tab 并派发事件 */
function nodeProps({ option }: { option: TreeOption }) {
  const node = option as unknown as TPTreeNode
  const isFolder = node.nodeType === 'folder'
  const errorCount = nodeErrorCounts.value.get(node.id) ?? 0
  // 汇总数用于角标；扣除子节点的异常后，仅自身报错的节点标红。
  const childErrorCount = (node.children ?? []).reduce((sum, child) => sum + (nodeErrorCounts.value.get(child.id) ?? 0), 0)
  return {
    title: `${node.description || node.label}${errorCount > 0 ? ` · ${errorCount} 个异常` : ''}`,
    class: [
      isFolder ? 'ate-tree-node--folder' : 'ate-tree-node--item',
      errorCount > childErrorCount && 'ate-tree-node--error',
    ],
    onClick: () => {
      if (node.disabled)
        return
      if (isFolder) {
        toggleExpand(node.id)
      }
      else {
        emit('nodeClick', node)
        emit('update:activeNodeId', node.id)
        // 若未传入自定义外部 treeData，则执行工作台默认打开 Tab 行为
        if (!props.treeData) {
          tpStore.openTab(node)
        }
      }
    },
  }
}

/** 业务分类保留语义图标；只有通用文件夹随展开状态切换。 */
function renderPrefix({ option }: { option: TreeOption }) {
  const node = option as unknown as TPTreeNode
  const isFolder = node.nodeType === 'folder'
  const isExpanded = expandedKeys.value.includes(node.id)
  const isGenericFolder = isFolder && (!node.icon || node.icon === 'ri:folder-line')
  const icon = isGenericFolder
    ? (isExpanded ? 'ri:folder-open-line' : 'ri:folder-line')
    : (node.icon || 'ri:file-code-line')
  const iconColor = isFolder ? 'text-[var(--text-muted)]' : 'text-primary'

  return h(SvgIcon, {
    icon,
    class: `text-ui-16 shrink-0 ${iconColor}`,
  })
}

/** 后缀独立占位，长节点名截断时仍能看到完整异常数量。 */
function renderSuffix({ option }: { option: TreeOption }) {
  const node = option as unknown as TPTreeNode
  const count = nodeErrorCounts.value.get(node.id) ?? 0
  return count > 0
    ? h(NBadge, {
        'value': count,
        'max': 99,
        'type': 'error',
        'aria-label': `${count} 个异常`,
      })
    : null
}
</script>

<template>
  <div :style="{ display: layoutStore.sidebarVisible ? undefined : 'none' }" class="h-full flex shrink-0 items-center">
    <!-- 主侧边栏 ATE 工业导航面板 (仅保留 NTree) -->
    <aside
      :style="{ width: `${sidebarWidth}px` }"
      class="z-20 h-full flex flex-col shrink-0 select-none overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)] text-base-text"
    >
      <div class="h-full w-full flex flex-col overflow-hidden text-ui-13">
        <div class="flex-1 overflow-x-hidden overflow-y-auto px-8px py-8px">
          <NTree
            :key="treeVersion"
            v-model:expanded-keys="expandedKeys"
            block-line
            show-line
            :indent="indent"
            :theme-overrides="treeThemeOverrides"
            :data="(sourceTree as any)"
            :selected-keys="currentActiveNodeId ? [currentActiveNodeId] : []"
            :node-props="nodeProps"
            :render-prefix="renderPrefix"
            :render-suffix="renderSuffix"
            key-field="id"
            label-field="label"
            children-field="children"
            class="ate-workbench-tree"
          />
        </div>
      </div>
    </aside>

    <!-- 主侧边栏显示时可拖拽调节宽度 -->
    <ResizeHandle
      v-model="sidebarWidth"
      direction="col"
      :min="minWidth"
      :max="maxWidth"
      title="拖拽调节宽度"
    />
  </div>
</template>
