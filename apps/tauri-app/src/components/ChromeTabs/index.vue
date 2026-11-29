<script setup lang="ts">
import { SvgIcon } from '@sa/components'

/** 单个 Chrome 风格标签项的数据结构 */
export interface ChromeTabItem {
  /** 标签唯一标识（用于 v-model 双向绑定匹配与关闭事件回传） */
  key: string | number
  /** 标签展示文本（同时作为 hover 时的原生 title 提示） */
  label: string
  /** 左侧图标名称（传给 SvgIcon，如 'ri:grid-line'） */
  icon?: string
  /** 是否显示关闭按钮（若设置，优先级高于组件级 closable） */
  closable?: boolean
  /** 是否禁用当前标签（禁用后不可选中、不可关闭，且降低不透明度） */
  disabled?: boolean
}

defineOptions({ name: 'ChromeTabs' })

const props = withDefaults(defineProps<{
  /** 标签页数据列表 */
  items: ChromeTabItem[]
  /** 全局默认是否显示关闭按钮（单项未配置 closable 时生效） */
  closable?: boolean
}>(), {
  closable: false,
})

const emit = defineEmits<{
  /** 点击标签右侧关闭按钮时触发，回传对应标签 key */
  close: [key: string | number]
}>()

/** 当前激活标签的 key（支持 v-model 双向绑定） */
const activeKey = defineModel<string | number>()

/**
 * 选中标签页（点击或键盘 Enter / Space 触发）
 * @param item 目标标签项
 */
function handleSelect(item: ChromeTabItem) {
  if (!item.disabled)
    activeKey.value = item.key
}

/**
 * 关闭标签页（点击关闭按钮时触发，阻止事件冒泡避免同时选中）
 * @param item 目标标签项
 */
function handleClose(item: ChromeTabItem) {
  if (!item.disabled)
    emit('close', item.key)
}
</script>

<template>
  <div class="chrome-tabs-bar flex select-none items-stretch justify-between" role="tablist">
    <!-- 标签滚动列表 -->
    <div class="chrome-tabs-list min-w-0 flex flex-1 items-stretch overflow-x-auto pr-8px">
      <div
        v-for="item in items"
        :key="item.key"
        role="tab"
        :tabindex="item.disabled ? -1 : 0"
        :aria-selected="activeKey === item.key"
        :aria-disabled="item.disabled || undefined"
        :title="item.label"
        class="chrome-tab relative inline-flex shrink-0 cursor-pointer items-center gap-6px px-12px"
        :class="{
          'chrome-tab--active': activeKey === item.key,
          'chrome-tab--disabled': item.disabled,
        }"
        @click="handleSelect(item)"
        @keydown.enter.prevent="handleSelect(item)"
        @keydown.space.prevent="handleSelect(item)"
      >
        <!-- Chrome 风格背景层（含底部外扩圆角）与右侧分割线 -->
        <span class="chrome-tab-bg pointer-events-none absolute inset-0 -z-1" aria-hidden="true" />
        <span class="chrome-tab-divider pointer-events-none absolute right-0 top-1/2 h-16px w-1px -translate-y-1/2" aria-hidden="true" />

        <!-- 前置图标插槽：默认渲染 item.icon -->
        <slot name="prefix" :item="item" :active="activeKey === item.key">
          <SvgIcon v-if="item.icon" :icon="item.icon" class="shrink-0 text-ui-14" />
        </slot>

        <!-- 标签标题插槽：超出最大宽度时省略显示 -->
        <span class="truncate">
          <slot :item="item" :active="activeKey === item.key">{{ item.label }}</slot>
        </span>

        <!-- 后置操作插槽：默认根据单项或全局 closable 渲染关闭按钮 -->
        <slot name="suffix" :item="item" :active="activeKey === item.key">
          <button
            v-if="item.closable ?? props.closable"
            type="button"
            class="chrome-tab-close h-20px w-20px inline-flex shrink-0 items-center justify-center rounded-3px"
            :aria-label="`关闭 ${item.label}`"
            @click.stop="handleClose(item)"
          >
            <SvgIcon icon="ant-design:close-outlined" class="text-ui-12" />
          </button>
        </slot>
      </div>
    </div>

    <!-- 右侧扩展操作区 -->
    <div v-if="$slots.actions" class="flex shrink-0 items-center px-8px">
      <slot name="actions" />
    </div>
  </div>
</template>

<style scoped>
/* 标签栏容器：复用全局标签栏背景与字号变量 */
.chrome-tabs-bar {
  background: var(--tab-bar-bg-color);
  font-size: var(--app-font-size);
}

/* 标签列表：支持横向滚动但隐藏滚动条 */
.chrome-tabs-list {
  scrollbar-width: none;
}

.chrome-tabs-list::-webkit-scrollbar {
  display: none;
}

/* 单个标签：isolation 创建独立层叠上下文，避免背景层 -z-1 穿透到父级之下 */
.chrome-tab {
  isolation: isolate;
  max-width: 200px;
  min-height: 32px;
  color: var(--text-muted);
  outline: none;
}

/* 激活态：提升层级以盖住相邻标签的底部圆角，并加粗字体 */
.chrome-tab--active {
  z-index: 1;
  color: var(--base-text, inherit);
  font-weight: 600;
}

/* 禁用态 */
.chrome-tab--disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* 键盘焦点可见轮廓 */
.chrome-tab:focus-visible,
.chrome-tab-close:focus-visible {
  outline: 2px solid rgb(var(--primary-color));
  outline-offset: -2px;
  border-radius: var(--theme-radius);
}

/* 标签背景层：使用 currentColor 统一驱动主体背景色与两侧外扩圆角颜色 */
.chrome-tab-bg {
  color: transparent;
  background: currentColor;
  border-radius: var(--theme-radius) var(--theme-radius) 0 0;
  transition: color 150ms;
}

/* 激活态底部左右外扩圆角（Chrome 标签脚），通过径向渐变挖空外侧实现内凹弧线 */
.chrome-tab-bg::before,
.chrome-tab-bg::after {
  position: absolute;
  bottom: 0;
  width: 8px;
  height: 8px;
  pointer-events: none;
}

.chrome-tab-bg::before {
  right: 100%;
  background: radial-gradient(circle at 0 0, transparent 8px, currentColor 8px);
}

.chrome-tab-bg::after {
  left: 100%;
  background: radial-gradient(circle at 100% 0, transparent 8px, currentColor 8px);
}

/* 非激活、非禁用标签悬停态：显示圆角胶囊背景，不渲染底部外扩脚 */
.chrome-tab:not(.chrome-tab--active):not(.chrome-tab--disabled):hover .chrome-tab-bg {
  color: var(--tab-hover-bg-color);
  border-radius: var(--theme-radius);
}

/* 激活态：切换为主题激活背景色，并启用两侧底部外扩圆角 */
.chrome-tab--active .chrome-tab-bg {
  color: var(--tab-active-bg-color);
}

.chrome-tab--active .chrome-tab-bg::before,
.chrome-tab--active .chrome-tab-bg::after {
  content: '';
}

/* 首个标签激活时贴合容器左边界，取消左上圆角与左侧外扩脚 */
.chrome-tab:first-child.chrome-tab--active .chrome-tab-bg {
  border-top-left-radius: 0;
}

.chrome-tab:first-child.chrome-tab--active .chrome-tab-bg::before {
  content: none;
}

/* 标签右侧垂直分割线 */
.chrome-tab-divider {
  background: var(--border-color);
}

/* 激活或悬停标签自身及其左侧相邻标签均隐藏分割线，保持视觉连贯 */
.chrome-tab:is(.chrome-tab--active, :hover) .chrome-tab-divider,
.chrome-tab:has(+ .chrome-tab:is(.chrome-tab--active, :hover)) .chrome-tab-divider {
  opacity: 0;
}

/* 关闭按钮默认与悬停样式 */
.chrome-tab-close {
  color: var(--text-muted);
  transition: background-color 150ms, color 150ms;
}

.chrome-tab-close:hover {
  background: var(--hover-color);
  color: var(--base-text, inherit);
}

/* 尊重系统减弱动态效果偏好 */
@media (prefers-reduced-motion: reduce) {
  .chrome-tab-bg,
  .chrome-tab-close {
    transition: none;
  }
}
</style>
