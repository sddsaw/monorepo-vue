<script setup lang="ts">
import { SvgIcon } from '@sa/components'
import { NButton } from 'naive-ui'

defineOptions({
  name: 'ModulePlaceholder',
})

defineProps<{
  module: 'MaintenanceTest' | 'EQM'
}>()

const emit = defineEmits<{
  (e: 'goCalibration'): void
}>()
</script>

<template>
  <section class="placeholder-card">
    <div class="placeholder-inner">
      <!-- MaintenanceTest 示波器/芯片诊断矢量插图 -->
      <svg
        v-if="module === 'MaintenanceTest'"
        viewBox="0 0 200 130"
        class="placeholder-svg"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="16"
          y="16"
          width="168"
          height="98"
          rx="8"
          class="svg-surface"
          stroke-width="1.5"
        />
        <line x1="16" y1="36" x2="184" y2="36" class="svg-border" stroke-width="1" />
        <circle cx="30" cy="26" r="3" class="svg-dot-success" />
        <circle cx="42" cy="26" r="3" class="svg-dot-warning" />
        <circle cx="54" cy="26" r="3" class="svg-dot-muted" />
        <path
          d="M32 78 L54 78 L64 52 L76 96 L88 64 L100 84 L112 48 L126 92 L138 72 L168 72"
          class="svg-accent"
          stroke-width="2"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <line x1="32" y1="78" x2="168" y2="78" class="svg-grid" stroke-dasharray="3 3" />
      </svg>

      <!-- EQM 三层机架监控矢量插图 -->
      <svg
        v-else
        viewBox="0 0 200 130"
        class="placeholder-svg"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="30"
          y="18"
          width="140"
          height="26"
          rx="5"
          class="svg-surface"
          stroke-width="1.5"
        />
        <circle cx="46" cy="31" r="4" class="svg-dot-success" />
        <rect x="60" y="28" width="66" height="6" rx="2" class="svg-bar" />
        <rect x="138" y="28" width="18" height="6" rx="2" class="svg-accent-fill" />

        <rect
          x="30"
          y="52"
          width="140"
          height="26"
          rx="5"
          class="svg-surface"
          stroke-width="1.5"
        />
        <circle cx="46" cy="65" r="4" class="svg-dot-warning" />
        <rect x="60" y="62" width="54" height="6" rx="2" class="svg-bar" />
        <rect x="138" y="62" width="18" height="6" rx="2" class="svg-bar" />

        <rect
          x="30"
          y="86"
          width="140"
          height="26"
          rx="5"
          class="svg-surface"
          stroke-width="1.5"
        />
        <circle cx="46" cy="99" r="4" class="svg-dot-muted" />
        <rect x="60" y="96" width="76" height="6" rx="2" class="svg-bar" />
        <rect x="138" y="96" width="18" height="6" rx="2" class="svg-bar" />
      </svg>

      <h2 class="m-0 text-base-text font-600 text-ui-16">
        {{ module === 'MaintenanceTest' ? 'MaintenanceTest 模块预留' : 'EQM 模块预留' }}
      </h2>
      <p class="m-0 max-w-440px text-center text-[var(--text-muted)] leading-relaxed text-ui-13">
        {{
          module === 'MaintenanceTest'
            ? '通用硬件维护测试程序 · 当前阶段校准维护内容请在 Calibration 模块中查看与执行'
            : '原 SMC 模块重命名 · 设备健康监控与机台生命周期指标规划于后续版本接入'
        }}
      </p>

      <NButton size="small" type="primary" secondary class="mt-6px" @click="emit('goCalibration')">
        <template #icon>
          <SvgIcon icon="ri:equalizer-line" class="text-ui-14" />
        </template>
        前往 Calibration 校准视图
      </NButton>
    </div>
  </section>
</template>

<style scoped>
.placeholder-card {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  background-color: var(--panel-bg-color);
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
}

.placeholder-inner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
}

.placeholder-svg {
  width: 196px;
  height: 128px;
  margin-bottom: 4px;
}

.svg-surface {
  fill: rgb(var(--layout-bg-color));
  stroke: var(--border-color);
}

.svg-border {
  stroke: var(--border-color);
}

.svg-grid {
  stroke: var(--border-color);
}

.svg-accent {
  stroke: rgb(var(--primary-color));
}

.svg-accent-fill {
  fill: rgb(var(--primary-color) / 0.55);
}

.svg-bar {
  fill: var(--hover-color);
}

.svg-dot-success {
  fill: rgb(var(--success-color));
}

.svg-dot-warning {
  fill: rgb(var(--warning-color));
}

.svg-dot-muted {
  fill: var(--text-muted);
  opacity: 0.5;
}
</style>
