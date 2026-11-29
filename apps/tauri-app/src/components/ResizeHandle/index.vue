<script setup lang="ts">
import { useDraggable } from '@vueuse/core'
import { onUnmounted, ref, watch } from 'vue'

defineOptions({ name: 'ResizeHandle' })

const props = withDefaults(defineProps<Props>(), {
  modelValue: 240,
  direction: 'col',
  min: 160,
  max: 600,
  reverse: false,
  title: '拖拽调节尺寸',
})

const emit = defineEmits<{
  /** 更新 v-model 绑定的尺寸值 */
  (e: 'update:modelValue', value: number): void
  /** 开始拖拽时触发 */
  (e: 'start'): void
  /** 拖拽过程中尺寸变化时触发 */
  (e: 'resize', value: number): void
  /** 结束拖拽时触发 */
  (e: 'end'): void
}>()

interface Props {
  /** 绑定的尺寸数值（支持 v-model 双向绑定） */
  modelValue?: number
  /** 分割线方向：'col' 为垂直分割线（水平拖拽调宽），'row' 为水平分割线（垂直拖拽调高） */
  direction?: 'col' | 'row'
  /** 允许调节的最小尺寸（px） */
  min?: number
  /** 允许调节的最大尺寸（px） */
  max?: number
  /** 是否反向计算位移增量（如右侧边栏向左拖变宽、底部面板向上拖变高） */
  reverse?: boolean
  /** 鼠标悬停时的原生提示文案 */
  title?: string
}

/** 拖拽手柄 DOM 引用 */
const handleRef = ref<HTMLElement | null>(null)

/** 拖拽起点坐标与初始尺寸快照 */
let startCoord = 0
let startSize = 0

/** 恢复拖拽期间临时修改的全局 body 鼠标样式与文本选中状态 */
function resetBodyDragStyle() {
  document.body.style.cursor = ''
  document.body.style.userSelect = ''
}

const { isDragging } = useDraggable(handleRef, {
  preventDefault: true,
  onStart: (_, e: PointerEvent) => {
    emit('start')
    startCoord = props.direction === 'col' ? e.clientX : e.clientY
    startSize = props.modelValue
  },
  onMove: (_, e: PointerEvent) => {
    const currentCoord = props.direction === 'col' ? e.clientX : e.clientY
    const rawDelta = currentCoord - startCoord
    const delta = props.reverse ? -rawDelta : rawDelta
    // 将目标尺寸限制在 [min, max] 区间内
    const newSize = Math.max(props.min, Math.min(props.max, startSize + delta))

    emit('update:modelValue', newSize)
    emit('resize', newSize)
  },
  onEnd: () => {
    emit('end')
  },
})

/** 拖拽时锁定全局光标与禁止文本选中，避免指针移出手柄后闪烁 */
watch(isDragging, (dragging) => {
  if (dragging) {
    document.body.style.cursor = props.direction === 'col' ? 'col-resize' : 'row-resize'
    document.body.style.userSelect = 'none'
  }
  else {
    resetBodyDragStyle()
  }
})

/** 组件卸载时兜底清理全局样式，防止拖拽中断导致光标残留 */
onUnmounted(resetBodyDragStyle)
</script>

<template>
  <div
    ref="handleRef"
    class="group relative flex shrink-0 select-none items-center justify-center bg-[rgb(var(--layout-bg-color))]"
    :class="direction === 'col' ? 'h-full w-4px cursor-col-resize' : 'w-full h-4px cursor-row-resize'"
    :title="title"
  >
    <!-- 拖拽感应/高亮指示中线 -->
    <div
      class="transition-colors duration-150"
      :class="[
        direction === 'col' ? 'h-full w-1px' : 'w-full h-1px',
        isDragging ? 'bg-primary' : 'group-hover:bg-primary/50',
      ]"
    />

    <!-- 居中的三点拉伸指示图标 -->
    <div
      class="absolute left-1/2 top-1/2 flex items-center gap-3px rounded-full p-1px transition-colors duration-150 -translate-x-1/2 -translate-y-1/2"
      :class="[
        direction === 'col' ? 'flex-col' : 'flex-row',
        isDragging ? 'bg-primary/20' : 'group-hover:bg-[var(--hover-color)]',
      ]"
    >
      <span
        v-for="dot in 3"
        :key="dot"
        class="h-2px w-2px rounded-full bg-[var(--text-muted)] transition-colors"
        :class="isDragging ? 'bg-primary' : 'group-hover:bg-gray-300'"
      />
    </div>
  </div>
</template>
