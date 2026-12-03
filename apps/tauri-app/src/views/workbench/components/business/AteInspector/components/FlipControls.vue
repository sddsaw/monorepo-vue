<script setup lang="ts">
import { NButton } from 'naive-ui'

defineProps<{ angle: number, disabled: boolean }>()
const emit = defineEmits<{ 'update:angle': [angle: number] }>()
</script>

<template>
  <div class="flip-controls text-ui-12" role="group" aria-label="连接臂翻转">
    <span class="flip-label">测试头翻转</span>
    <NButton
      size="tiny"
      :type="angle === 0 ? 'primary' : 'default'"
      :secondary="angle !== 0"
      :aria-pressed="angle === 0"
      :disabled="disabled"
      @click="emit('update:angle', 0)"
    >
      左侧 · 朝上
    </NButton>
    <input
      aria-label="测试头翻转角度"
      type="range"
      min="0"
      max="180"
      step="1"
      :value="angle"
      :disabled="disabled"
      :aria-valuetext="`${angle} 度，${angle === 0 ? '左侧朝上' : angle === 180 ? '右侧朝下' : '翻转中间位置'}`"
      @input="emit('update:angle', Number(($event.target as HTMLInputElement).value))"
    >
    <output aria-live="off">{{ angle }}°</output>
    <NButton
      size="tiny"
      :type="angle === 180 ? 'primary' : 'default'"
      :secondary="angle !== 180"
      :aria-pressed="angle === 180"
      :disabled="disabled"
      @click="emit('update:angle', 180)"
    >
      右侧 · 朝下
    </NButton>
  </div>
</template>

<style scoped>
.flip-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
}

.flip-label {
  color: var(--text-muted);
}

input {
  flex: 1;
  min-width: 64px;
  accent-color: rgb(var(--primary-color));
  cursor: pointer;
}

input:focus-visible {
  outline: 2px solid rgb(var(--primary-color));
  outline-offset: 2px;
}

input:disabled {
  cursor: default;
}

output {
  width: 4ch;
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
