<script setup lang="ts">
import type { GlobalThemeOverrides, TreeOption } from 'naive-ui'
import type { MaintenanceNode } from '../types'
import { SvgIcon } from '@sa/components'
import { NInput, NTag, NTree } from 'naive-ui'
import { computed, h, ref } from 'vue'
import { useThemeStore } from '@/store/modules/theme'
import { getUiFontSize } from '@/theme/typography'

defineOptions({
  name: 'BoardTreePanel',
})

const props = defineProps<{
  nodes: MaintenanceNode[]
  selectedNodeId: string | null
  checkedKeys: string[]
  expandedKeys: string[]
  selectedCount: number
  isRunning: boolean
}>()

const emit = defineEmits<{
  (e: 'update:checkedKeys', keys: string[]): void
  (e: 'update:expandedKeys', keys: string[]): void
  (e: 'selectNode', nodeId: string): void
}>()

const searchKeyword = ref('')

const themeStore = useThemeStore()
const treeFontSize = computed(() => getUiFontSize(13, themeStore.fontSize))
const treeNodeHeight = computed(() => Math.max(28, Math.ceil(treeFontSize.value * 1.4 + 10)))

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

function toTreeOptions(list: MaintenanceNode[]): TreeOption[] {
  return list.map(node => ({
    key: node.id,
    label: node.name,
    disabled: props.isRunning,
    raw: node,
    children: node.children ? toTreeOptions(node.children) : undefined,
  }))
}

const treeData = computed<TreeOption[]>(() => toTreeOptions(props.nodes))

function renderPrefix({ option }: { option: TreeOption }) {
  const node = option.raw as MaintenanceNode
  const icon = node.kind === 'board'
    ? 'ri:cpu-line'
    : node.kind === 'group'
      ? 'ri:folder-open-line'
      : 'ri:test-tube-line'
  const iconColor = node.kind === 'board'
    ? 'text-primary'
    : node.kind === 'group'
      ? 'text-warning'
      : 'text-[var(--text-muted)]'

  return h(SvgIcon, {
    icon,
    class: `text-ui-16 shrink-0 ${iconColor}`,
  })
}

function renderSuffix({ option }: { option: TreeOption }) {
  const node = option.raw as MaintenanceNode
  const dotColor = node.status === 'OK'
    ? 'bg-success'
    : node.status === 'Not OK'
      ? 'bg-error'
      : node.status === 'Running'
        ? 'bg-primary'
        : 'bg-warning'

  return h('div', { class: 'flex items-center gap-6px shrink-0' }, [
    node.slot
      ? h('span', { class: 'rounded-[var(--theme-radius)] bg-[var(--hover-color)] px-5px py-1px text-[var(--text-muted)] font-mono text-ui-12' }, node.slot)
      : null,
    h('span', {
      class: `inline-block h-7px w-7px rounded-full shrink-0 ${dotColor}`,
      title: `状态: ${node.status}`,
    }),
  ])
}

function handleNodeProps({ option }: { option: TreeOption }) {
  return {
    onClick() {
      emit('selectNode', String(option.key))
    },
  }
}

function filterTree(pattern: string, node: TreeOption): boolean {
  const raw = node.raw as MaintenanceNode | undefined
  const keyword = pattern.trim().toLowerCase()
  if (!keyword)
    return true
  return (
    String(node.label ?? '').toLowerCase().includes(keyword)
    || Boolean(raw?.slot && raw.slot.toLowerCase().includes(keyword))
  )
}
</script>

<template>
  <aside
    class="z-20 h-full flex flex-col shrink-0 select-none overflow-hidden border border-[var(--border-color)] rounded-[var(--theme-radius)] bg-[var(--panel-bg-color)] text-base-text"
    aria-label="System Boards"
  >
    <!-- 面板标题栏 -->
    <div class="flex shrink-0 items-center justify-between gap-8px border-b border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px py-4px min-h-ui-32">
      <div class="min-w-0 flex items-center gap-6px">
        <SvgIcon icon="ri:cpu-line" class="shrink-0 text-primary text-ui-16" />
        <span class="truncate text-base-text font-600 text-ui-13">System Boards</span>
      </div>
      <NTag size="small" type="info" :bordered="false" class="shrink-0 tabular-nums">
        {{ selectedCount }} 选定
      </NTag>
    </div>

    <!-- 过滤搜索框 -->
    <div class="shrink-0 border-b border-[var(--border-color)] p-8px">
      <NInput
        v-model:value="searchKeyword"
        size="small"
        clearable
        placeholder="过滤板卡或测试项..."
        aria-label="过滤板卡或测试项"
      >
        <template #prefix>
          <SvgIcon icon="ri:search-line" class="text-[var(--text-muted)] text-ui-14" />
        </template>
      </NInput>
    </div>

    <!-- 树列表（复用 Workbench NTree 风格） -->
    <div class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-8px py-8px">
      <NTree
        block-line
        show-line
        checkable
        cascade
        :indent="16"
        :pattern="searchKeyword"
        :filter="filterTree"
        :show-irrelevant-nodes="false"
        :theme-overrides="treeThemeOverrides"
        :data="treeData"
        :checked-keys="checkedKeys"
        :expanded-keys="expandedKeys"
        :selected-keys="selectedNodeId ? [selectedNodeId] : []"
        :render-prefix="renderPrefix"
        :render-suffix="renderSuffix"
        :node-props="handleNodeProps"
        class="ate-workbench-tree"
        @update:checked-keys="(keys) => emit('update:checkedKeys', keys.map(String))"
        @update:expanded-keys="(keys) => emit('update:expandedKeys', keys.map(String))"
      />
    </div>

    <!-- 底部状态统计 -->
    <div class="flex shrink-0 items-center justify-between gap-8px border-t border-[var(--border-color)] bg-[var(--toolbar-bg-color)] px-12px py-4px text-[var(--text-muted)] text-ui-12 min-h-ui-28">
      <span>
        待执行测试项: <strong class="text-primary font-600 tabular-nums">{{ selectedCount }}</strong> 项
      </span>
      <span class="font-mono">调度: generic_tp.so</span>
    </div>
  </aside>
</template>

<style scoped>
:deep(.ate-workbench-tree .n-tree-node) {
  position: relative;
  border-radius: var(--theme-radius);
  transition: background-color 150ms ease, box-shadow 150ms ease;
}

:deep(.ate-workbench-tree .n-tree-node-content) {
  min-width: 0;
  padding-left: 4px;
  padding-right: 8px;
}

:deep(.ate-workbench-tree .n-tree-node-content__text) {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
