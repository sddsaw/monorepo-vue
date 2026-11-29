<script setup lang="ts">
import type { TPTreeNode } from '@/core/tpModule'
import type { WbTabItem } from '@/store/modules/tp'
import { SvgIcon } from '@sa/components'
import { computed } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { useBusinessRuntime } from '../../../../composables/useBusinessRuntime'

defineOptions({
  name: 'ContentBreadcrumb',
})

const props = defineProps<{ tab?: WbTabItem }>()
const tpStore = useTpStore()

const currentTab = computed(() => props.tab ?? tpStore.activeTab)

const { modes: viewModes, viewMode: activeViewMode, setViewMode: switchViewMode } = useBusinessRuntime(currentTab)

function findNodePath(nodes: TPTreeNode[], targetId: string): TPTreeNode[] | null {
  for (const node of nodes) {
    if (node.id === targetId)
      return [node]
    if (node.children?.length) {
      const childPath = findNodePath(node.children, targetId)
      if (childPath)
        return [node, ...childPath]
    }
  }
  return null
}

const treePath = computed(() => {
  if (!currentTab.value)
    return []
  return findNodePath(tpStore.treeData, currentTab.value.id) ?? []
})

const ancestorNodes = computed(() => treePath.value.slice(0, -1))

const currentLeafLabel = computed(() => treePath.value.at(-1)?.label || currentTab.value?.label || '')

const breadcrumbTitle = computed(() =>
  [...ancestorNodes.value.map(node => node.label), currentLeafLabel.value]
    .filter(Boolean)
    .join(' / '),
)
</script>

<template>
  <div
    v-if="currentTab"
    class="flex flex-wrap select-none items-center justify-between gap-x-3 border-b border-[var(--border-color)] bg-container px-12px text-[var(--text-muted)] text-ui-12 min-h-ui-26"
  >
    <!-- 左侧：UI 库 n-breadcrumb 面包屑导航 -->
    <NBreadcrumb separator="›" class="min-w-0 flex-1 overflow-hidden text-ui-11" :title="breadcrumbTitle">
      <!-- 针对系统首选项界面的面包屑 -->
      <template v-if="currentTab.componentKey === 'SettingsView'">
        <NBreadcrumbItem>
          <span class="flex items-center gap-4px text-base-text font-medium">
            <SvgIcon icon="codicon:settings-gear" class="text-primary text-ui-13" />
            系统首选项
          </span>
        </NBreadcrumbItem>
        <NBreadcrumbItem>
          <span class="text-warning/90 font-medium font-sans">
            {{ currentTab.label || '首选项与设置' }}
          </span>
        </NBreadcrumbItem>
      </template>

      <!-- 针对标准业务测试项的面包屑（与左侧资源树层级保持一致） -->
      <template v-else>
        <!-- 左侧树形祖先层级 -->
        <NBreadcrumbItem v-for="node in ancestorNodes" :key="node.id">
          <span class="text-[var(--text-muted)]">
            {{ node.label }}
          </span>
        </NBreadcrumbItem>

        <!-- 当前激活节点 -->
        <NBreadcrumbItem v-if="currentLeafLabel">
          <span class="text-warning/90 font-medium font-sans">
            {{ currentLeafLabel }}
          </span>
        </NBreadcrumbItem>
      </template>
    </NBreadcrumb>

    <!-- 右侧：多渲染模式切换 -->
    <div v-if="viewModes.length > 1" class="flex shrink-0 items-center gap-8px">
      <div
        class="inline-flex items-center gap-2px border border-[var(--border-color)] rounded bg-layout p-2px"
        role="group"
        aria-label="切换渲染模式"
      >
        <button
          v-for="mode in viewModes"
          :key="mode.key"
          type="button"
          class="inline-flex cursor-pointer items-center gap-4px rounded-2px px-6px py-1px transition-colors text-ui-11"
          :class="activeViewMode === mode.key
            ? 'bg-primary text-white font-500'
            : 'text-[var(--text-muted)] hover:text-base-text'"
          @click="switchViewMode(mode.key)"
        >
          <SvgIcon v-if="mode.icon" :icon="mode.icon" class="text-ui-12" />
          <span>{{ mode.label }}</span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
:deep(.n-breadcrumb .n-breadcrumb-item .n-breadcrumb-item__separator) {
  margin: 0 6px;
  color: var(--text-muted);
}
:deep(.n-breadcrumb .n-breadcrumb-item .n-breadcrumb-item__link) {
  display: inline-flex;
  align-items: center;
}

:deep(.n-breadcrumb ul) {
  flex-wrap: nowrap;
  white-space: nowrap;
}
</style>
