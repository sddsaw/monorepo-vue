<script setup lang="ts">
import { computed, useId } from 'vue'

defineOptions({ name: 'ProximaLogo' })

const props = withDefaults(
  defineProps<{
    /** Logo 宽高尺寸（传数字默认按 px 处理，也可传带单位的 CSS 字符串，如 '2rem'） */
    size?: number | string
    /** 是否显示阴影效果 */
    showShadow?: boolean
  }>(),
  {
    size: 48,
    showShadow: true,
  },
)

/** 生成唯一渐变 ID，避免页面中同时存在多个 Logo 实例时 SVG defs ID 冲突 */
const uid = useId()
const cyanGreenId = `proxima-cyan-green-${uid}`
const magentaPurpleId = `proxima-magenta-purple-${uid}`
const bgGradId = `proxima-bg-grad-${uid}`

/** 标准化宽高样式值 */
const sizeValue = computed(() => (typeof props.size === 'number' ? `${props.size}px` : props.size))
</script>

<template>
  <div
    class="inline-flex shrink-0 select-none items-center justify-center"
    :style="{ width: sizeValue, height: sizeValue }"
  >
    <svg
      viewBox="0 0 100 100"
      class="h-full w-full"
      :class="{ 'drop-shadow-lg': showShadow }"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <!-- 左侧纵柱渐变 (Cyan -> Emerald Green) -->
        <linearGradient :id="cyanGreenId" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#00D2FF" />
          <stop offset="60%" stop-color="#00E5FF" />
          <stop offset="100%" stop-color="#00E676" />
        </linearGradient>

        <!-- 右侧回环渐变 (Vibrant Magenta -> Purple Pink) -->
        <linearGradient :id="magentaPurpleId" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FF1774" />
          <stop offset="50%" stop-color="#FF007F" />
          <stop offset="100%" stop-color="#B000FF" />
        </linearGradient>

        <!-- 白色底板高光微渐变 -->
        <linearGradient :id="bgGradId" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#FFFFFF" />
          <stop offset="100%" stop-color="#F0F4F8" />
        </linearGradient>
      </defs>

      <!-- 圆角白底基座 -->
      <rect width="100" height="100" rx="22" :fill="`url(#${bgGradId})`" />

      <!-- P 左侧竖立条 (Cyan-Green) -->
      <rect x="24" y="22" width="14" height="56" rx="7" :fill="`url(#${cyanGreenId})`" />

      <!-- P 右侧环形结构 (Magenta-Purple) -->
      <path
        fill-rule="evenodd"
        clip-rule="evenodd"
        d="M36 22H53C65.15 22 75 30.06 75 40C75 49.94 65.15 58 53 58H36V45H52C56.97 45 61 42.76 61 40C61 37.24 56.97 35 52 35H36V22Z"
        :fill="`url(#${magentaPurpleId})`"
      />
    </svg>
  </div>
</template>
