<script setup lang="ts">
import type { WbTabItem } from '@/store/modules/tp'
import { computed } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { useBusinessRuntime } from '../../../../composables/useBusinessRuntime'
import BusinessComponent from '../../BusinessComponent.vue'
import ComponentErrorBoundary from '../../ComponentErrorBoundary/index.vue'
import FallbackJsonView from '../../FallbackJsonView/index.vue'

defineOptions({
  name: 'BusinessView',
})

// 由父级按标签 ID 挂载，离场动画期间仍使用原标签的数据。
const props = defineProps<{ tab?: WbTabItem }>()

const tpStore = useTpStore()
const currentTab = computed(() => props.tab)
const { config: viewConfig, context: runtimeContext, viewMode, snapshot } = useBusinessRuntime(currentTab)
const draftError = computed(() => currentTab.value ? tpStore.getDraftError(currentTab.value.id) : '')
const currentData = computed(() => snapshot.value.data)
const activeModeOption = computed(() => viewConfig.value?.main.modes?.find(mode => mode.key === viewMode.value))
</script>

<template>
  <div class="relative h-full min-h-full flex flex-col rounded-[var(--theme-radius)] bg-container">
    <div v-if="draftError" role="alert" class="flex items-center gap-8px p-8px text-error text-ui-12">
      <span>{{ draftError }}</span>
      <button type="button" @click="tpStore.flushDrafts(currentTab?.id)">
        重试草稿
      </button>
      <button type="button" @click="tpStore.discardDrafts(currentTab?.id)">
        取消草稿
      </button>
    </div>
    <!-- 空状态提示 (未打开任何测试项时展示) -->
    <div
      v-if="!currentTab"
      class="min-h-240px flex flex-col flex-1 select-none items-center justify-center text-[var(--text-muted)] text-ui-13"
    >
      <div class="mb-8px opacity-40 text-ui-28">
        📄
      </div>
      <span>未打开任何测试项</span>
    </div>

    <!-- 业务组件主展示区 -->
    <div v-else class="min-h-0 flex flex-col flex-1">
      <ComponentErrorBoundary
        :key="`${tpStore.projectSession}:${currentTab.id}`"
        :node-id="currentTab.id"
        :node-label="currentTab.label"
        :component-key="currentTab.componentKey"
        :file-name="tpStore.fileName"
        :data-path="currentTab.dataPath"
        :raw-data="currentData"
      >
        <BusinessComponent
          v-if="viewConfig && runtimeContext && currentData !== undefined"
          :entry="viewConfig.main"
          :runtime="runtimeContext"
          :mode="activeModeOption"
        />
        <FallbackJsonView
          v-else
          :missing-key="currentTab.componentKey"
          :raw-data="currentData"
          :data-path="currentTab.dataPath"
        />
      </ComponentErrorBoundary>
    </div>
  </div>
</template>
