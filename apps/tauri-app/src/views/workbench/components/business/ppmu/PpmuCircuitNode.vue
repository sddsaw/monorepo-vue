<script setup lang="ts">
import type { PpmuCircuitState, PpmuForceSetup, PpmuMode, PpmuPinOption } from './ppmu.types'
import { NButton, NInput, NSelect, NTabPane, NTabs } from 'naive-ui'
import { computed } from 'vue'
import { PPMU_CURRENT_RANGES, PPMU_VOLTAGE_RANGES } from './ppmu-model'

defineOptions({ name: 'PpmuCircuitNode' })

const props = defineProps<{
  data: {
    circuit: PpmuCircuitState
    forceSetup: PpmuForceSetup
    pinOptions: PpmuPinOption[]
  }
}>()

const emit = defineEmits<{
  setMode: [mode: PpmuMode]
  onForceTabChange: [tab: string]
  toggleMuxBlade: []
  toggleUpperRelay: []
  handleRead: []
  handleApply: []
  handleClear: []
  pinChange: [pin: string]
  cycleNextPin: []
}>()

const LAYOUT = Object.freeze({
  mode: { left: 125, top: 12 },
  voltage: { left: 15, top: 72 },
  current: { left: 15, top: 155 },
  forceRange: { left: 15, top: 238 },
  measureRange: { left: 390, top: 12 },
  measuredResult: { left: 230, top: 198 },
  readBtn: { left: 360, top: 208 },
  clampVHi: { left: 590, top: 12 },
  clampVLo: { left: 590, top: 228 },
  pin: { left: 770, top: 114 },
  dgs: { left: 770, top: 280 },
  limits: { left: 15, top: 345, width: 905, height: 65 },
  bus: {
    upperY: 145,
    lowerY: 290,
    ampBaseX: 510,
    diodeX: 635,
    relayX: 670,
    rubyBarX: 746,
  },
})

const circuit = computed(() => props.data.circuit)
const forceSetup = computed(() => props.data.forceSetup)
const currentRangeOptions = PPMU_CURRENT_RANGES.map(opt => ({ label: `${opt} A`, value: opt }))
const voltageRangeOptions = PPMU_VOLTAGE_RANGES.map(opt => ({ label: `${opt} V`, value: opt }))
const pinSelectOptions = computed(() => props.data.pinOptions.map(p => ({ label: p.pin, value: p.pin })))

const bladeTarget = computed(() => {
  if (circuit.value.mode === 'ForceVMeasureI')
    return { x: 222, y: 125 }
  if (circuit.value.mode === 'ForceIMeasureV')
    return { x: 222, y: 165 }
  return { x: 232, y: 145 }
})
</script>

<template>
  <div class="circuit-content-row">
    <!-- 1. 左侧: 激励源参数配置卡片 -->
    <aside class="force-panel-card nodrag" @mousedown.stop>
      <NTabs v-model:value="forceSetup.activeTab" type="line" size="small" class="ppmu-tabs" @update:value="(val: string) => emit('onForceTabChange', val)">
        <NTabPane name="ForceI" tab="ForceI">
          <div class="panel-form-body">
            <div class="form-item">
              <label class="form-label">Current:</label>
              <NInput v-model:value="forceSetup.forceI.current" size="small" class="text-right font-mono" placeholder="0">
                <template #suffix>
                  A
                </template>
              </NInput>
            </div>

            <div class="form-item">
              <label class="form-label">Force Current Range:</label>
              <NSelect v-model:value="forceSetup.forceI.range" size="small" :options="currentRangeOptions" />
            </div>

            <div class="form-item">
              <label class="form-label">VHi:</label>
              <NInput v-model:value="forceSetup.forceI.vHi" size="small" class="text-right font-mono" placeholder="6.500">
                <template #suffix>
                  V
                </template>
              </NInput>
            </div>

            <div class="form-item">
              <label class="form-label">VLo:</label>
              <NInput v-model:value="forceSetup.forceI.vLo" size="small" class="text-right font-mono" placeholder="-1.600">
                <template #suffix>
                  V
                </template>
              </NInput>
            </div>

            <div class="form-actions">
              <NButton size="small" class="w-half" @click="emit('handleClear')">
                Clear
              </NButton>
              <NButton type="primary" size="small" class="w-half" @click="emit('handleApply')">
                Apply
              </NButton>
            </div>
          </div>
        </NTabPane>

        <NTabPane name="ForceV" tab="ForceV">
          <div class="panel-form-body">
            <div class="form-item">
              <label class="form-label">Voltage:</label>
              <NInput v-model:value="forceSetup.forceV.voltage" size="small" class="text-right font-mono" placeholder="0.000">
                <template #suffix>
                  V
                </template>
              </NInput>
            </div>

            <div class="form-item">
              <label class="form-label">Force Voltage Range:</label>
              <NSelect v-model:value="forceSetup.forceV.range" size="small" :options="voltageRangeOptions" />
            </div>

            <div class="form-item">
              <label class="form-label">IHi:</label>
              <NInput v-model:value="forceSetup.forceV.iHi" size="small" class="text-right font-mono" placeholder="20.000 µ">
                <template #suffix>
                  A
                </template>
              </NInput>
            </div>

            <div class="form-item">
              <label class="form-label">ILo:</label>
              <NInput v-model:value="forceSetup.forceV.iLo" size="small" class="text-right font-mono" placeholder="-20.000 µ">
                <template #suffix>
                  A
                </template>
              </NInput>
            </div>

            <div class="form-actions">
              <NButton size="small" class="w-half" @click="emit('handleClear')">
                Clear
              </NButton>
              <NButton type="primary" size="small" class="w-half" @click="emit('handleApply')">
                Apply
              </NButton>
            </div>
          </div>
        </NTabPane>
      </NTabs>
    </aside>

    <!-- 2. 右侧: 原生 SVG 电路拓扑板 + 交互控件 -->
    <div class="schematic-board">
      <svg class="schematic-svg" width="940" height="440" viewBox="0 0 940 440">
        <!-- 1. 激励源进线与多路开关连接 -->
        <line :x1="LAYOUT.mode.left + 70" y1="52" :x2="LAYOUT.mode.left + 70" y2="95" class="wire-line" />

        <!-- Voltage 进线 -->
        <g class="interactive-wire nodrag" @click.stop="emit('setMode', 'ForceVMeasureI')">
          <title>点击接通 Voltage (电压激励源回路)</title>
          <path
            :d="`M ${LAYOUT.voltage.left + 100} 100 L 155 100 L 155 125 L 222 125`"
            class="wire-line"
            :class="{ 'wire-active': circuit.mode === 'ForceVMeasureI' }"
            fill="none"
          />
          <text x="142" y="116" class="wire-text" :class="{ 'text-active': circuit.mode === 'ForceVMeasureI' }">V</text>
          <path :d="`M ${LAYOUT.voltage.left + 100} 100 L 155 100 L 155 125 L 222 125`" class="wire-hit" fill="none" />
        </g>

        <!-- Current 进线 -->
        <g class="interactive-wire nodrag" @click.stop="emit('setMode', 'ForceIMeasureV')">
          <title>点击接通 Current (电流激励源回路)</title>
          <path
            :d="`M ${LAYOUT.current.left + 100} 183 L 155 183 L 155 165 L 222 165`"
            class="wire-line"
            :class="{ 'wire-active': circuit.mode === 'ForceIMeasureV' }"
            fill="none"
          />
          <text x="142" y="178" class="wire-text" :class="{ 'text-active': circuit.mode === 'ForceIMeasureV' }">A</text>
          <path :d="`M ${LAYOUT.current.left + 100} 183 L 155 183 L 155 165 L 222 165`" class="wire-hit" fill="none" />
        </g>

        <!-- MUX 选通器五边形外框与上下触区 -->
        <polygon points="185,95 240,95 265,145 240,195 185,195" class="mux-polygon" />
        <polygon points="185,95 240,95 265,145 185,145" class="hit-area nodrag" @click.stop="emit('setMode', 'ForceVMeasureI')">
          <title>点击连接顶部【Voltage 电压触点】</title>
        </polygon>
        <polygon points="185,145 265,145 240,195 185,195" class="hit-area nodrag" @click.stop="emit('setMode', 'ForceIMeasureV')">
          <title>点击连接底部【Current 电流触点】</title>
        </polygon>

        <!-- 触点 1: 电压源触点 (V 点) -->
        <g class="interactive-point nodrag" :class="{ active: circuit.mode === 'ForceVMeasureI' }" @click.stop="emit('setMode', 'ForceVMeasureI')">
          <title>触点 V: 点击连接电压源 (Force Voltage)</title>
          <circle cx="222" cy="125" r="7" class="terminal-ring" />
          <circle cx="222" cy="125" r="3" class="terminal-dot" />
          <circle cx="222" cy="125" r="14" class="hit-area" />
        </g>

        <!-- 触点 2: 电流源触点 (A 点) -->
        <g class="interactive-point nodrag" :class="{ active: circuit.mode === 'ForceIMeasureV' }" @click.stop="emit('setMode', 'ForceIMeasureV')">
          <title>触点 A: 点击连接电流源 (Force Current)</title>
          <circle cx="222" cy="165" r="7" class="terminal-ring" />
          <circle cx="222" cy="165" r="3" class="terminal-dot" />
          <circle cx="222" cy="165" r="14" class="hit-area" />
        </g>

        <!-- 触点 3: 刀闸动触点与刀闸连线 -->
        <g class="interactive-point nodrag" @click.stop="emit('toggleMuxBlade')">
          <title>刀闸动触点: 点击切换连线 (V ↔ A)</title>
          <circle cx="248" cy="145" r="6" class="terminal-ring" />
          <circle cx="248" cy="145" r="3" class="terminal-dot common-dot" />
          <circle cx="248" cy="145" r="14" class="hit-area" />
        </g>
        <g class="interactive-blade nodrag" @click.stop="emit('toggleMuxBlade')">
          <title>刀闸动触板 (点击切换连线)</title>
          <line
            x1="248"
            y1="145"
            :x2="bladeTarget.x"
            :y2="bladeTarget.y"
            class="switch-blade-active"
            :class="{
              'connect-v': circuit.mode === 'ForceVMeasureI',
              'connect-a': circuit.mode === 'ForceIMeasureV',
              'connect-none': circuit.mode === 'HighImpedance',
            }"
          />
          <circle
            :cx="bladeTarget.x"
            :cy="bladeTarget.y"
            r="3.5"
            class="blade-tip"
            :class="{
              'connect-v': circuit.mode === 'ForceVMeasureI',
              'connect-a': circuit.mode === 'ForceIMeasureV',
              'connect-none': circuit.mode === 'HighImpedance',
            }"
          />
        </g>

        <!-- 2. 主干母线 -->
        <line x1="248" :y1="LAYOUT.bus.upperY" :x2="LAYOUT.bus.relayX" :y2="LAYOUT.bus.upperY" class="wire-line main-bus" />
        <path :d="`M 210 195 L 210 ${LAYOUT.bus.lowerY} L ${LAYOUT.bus.rubyBarX - 16} ${LAYOUT.bus.lowerY}`" class="wire-line main-bus" fill="none" />

        <!-- 3. 测量采样支路与黄色差分运算放大器 -->
        <circle :cx="LAYOUT.bus.ampBaseX" :cy="LAYOUT.bus.upperY" r="3.5" class="junction-dot" />
        <circle :cx="LAYOUT.bus.ampBaseX" :cy="LAYOUT.bus.lowerY" r="3.5" class="junction-dot" />
        <path :d="`M ${LAYOUT.bus.ampBaseX} ${LAYOUT.bus.upperY} L ${LAYOUT.bus.ampBaseX} 208 L ${LAYOUT.bus.ampBaseX - 16} 208`" class="wire-line" fill="none" />
        <path :d="`M ${LAYOUT.bus.ampBaseX} ${LAYOUT.bus.lowerY} L ${LAYOUT.bus.ampBaseX} 232 L ${LAYOUT.bus.ampBaseX - 16} 232`" class="wire-line" fill="none" />
        <polygon :points="`${LAYOUT.bus.ampBaseX - 16},206 ${LAYOUT.bus.ampBaseX - 48},220 ${LAYOUT.bus.ampBaseX - 16},234`" class="amp-polygon" />
        <line :x1="LAYOUT.bus.ampBaseX - 48" y1="220" :x2="LAYOUT.readBtn.left + 52" y2="220" class="wire-line" />

        <!-- 4. 保护钳位二极管 -->
        <line :x1="LAYOUT.bus.diodeX" y1="52" :x2="LAYOUT.bus.diodeX" y2="244" class="wire-line" />
        <circle :cx="LAYOUT.bus.diodeX" :cy="LAYOUT.bus.upperY" r="3.5" class="junction-dot" />
        <polygon :points="`${LAYOUT.bus.diodeX - 8},120 ${LAYOUT.bus.diodeX + 8},120 ${LAYOUT.bus.diodeX},106`" class="diode-shape" />
        <line :x1="LAYOUT.bus.diodeX - 8" y1="106" :x2="LAYOUT.bus.diodeX + 8" y2="106" class="diode-bar" />
        <text :x="LAYOUT.bus.diodeX + 12" y="116" class="sch-sub-text">Vf=0V</text>

        <polygon :points="`${LAYOUT.bus.diodeX - 8},184 ${LAYOUT.bus.diodeX + 8},184 ${LAYOUT.bus.diodeX},170`" class="diode-shape" />
        <line :x1="LAYOUT.bus.diodeX - 8" y1="170" :x2="LAYOUT.bus.diodeX + 8" y2="170" class="diode-bar" />
        <text :x="LAYOUT.bus.diodeX + 12" y="180" class="sch-sub-text">Vf=0V</text>

        <!-- 5. 继电器 K1 -->
        <g class="relay-group interactive-relay nodrag" @click.stop="emit('toggleUpperRelay')">
          <title>{{ circuit.upperRelay ? '继电器 K1: 已闭合导通 (点击断开)' : '继电器 K1: 已断开开路 (点击闭合)' }}</title>
          <circle :cx="LAYOUT.bus.relayX" :cy="LAYOUT.bus.upperY" r="6" class="terminal-ring" :class="{ active: circuit.upperRelay }" />
          <circle :cx="LAYOUT.bus.relayX" :cy="LAYOUT.bus.upperY" r="3" class="terminal-dot" />
          <circle :cx="LAYOUT.bus.relayX + 40" :cy="LAYOUT.bus.upperY" r="6" class="terminal-ring" :class="{ active: circuit.upperRelay }" />
          <circle :cx="LAYOUT.bus.relayX + 40" :cy="LAYOUT.bus.upperY" r="3" class="terminal-dot" />
          <line
            :x1="LAYOUT.bus.relayX"
            :y1="LAYOUT.bus.upperY"
            :x2="circuit.upperRelay ? LAYOUT.bus.relayX + 40 : LAYOUT.bus.relayX + 34"
            :y2="circuit.upperRelay ? LAYOUT.bus.upperY : LAYOUT.bus.upperY - 15"
            class="relay-blade"
            :class="{ active: circuit.upperRelay }"
          />
          <circle
            :cx="circuit.upperRelay ? LAYOUT.bus.relayX + 40 : LAYOUT.bus.relayX + 34"
            :cy="circuit.upperRelay ? LAYOUT.bus.upperY : LAYOUT.bus.upperY - 15"
            r="3.2"
            class="relay-tip"
            :class="{ active: circuit.upperRelay }"
          />
          <rect :x="LAYOUT.bus.relayX - 10" :y="LAYOUT.bus.upperY - 25" width="60" height="40" class="hit-area" />
        </g>

        <!-- 6. 品红 DUT 矩阵母线条与端口插孔 -->
        <rect :x="LAYOUT.bus.rubyBarX" y="75" width="8" height="255" rx="2" class="matrix-bus-bar" />
        <line :x1="LAYOUT.bus.relayX + 40" :y1="LAYOUT.bus.upperY" :x2="LAYOUT.bus.rubyBarX - 16" :y2="LAYOUT.bus.upperY" class="wire-line" />
        <g class="interactive-socket nodrag" @click.stop="emit('cycleNextPin')">
          <title>DUT 引脚插孔 (点击切换连接引脚)</title>
          <polygon
            :points="`
              ${LAYOUT.bus.rubyBarX - 16},${LAYOUT.bus.upperY}
              ${LAYOUT.bus.rubyBarX - 8},${LAYOUT.bus.upperY - 7}
              ${LAYOUT.bus.rubyBarX + 16},${LAYOUT.bus.upperY - 7}
              ${LAYOUT.bus.rubyBarX + 16},${LAYOUT.bus.upperY + 7}
              ${LAYOUT.bus.rubyBarX - 8},${LAYOUT.bus.upperY + 7}
            `"
            class="socket-shape"
          />
        </g>
        <polygon
          :points="`
            ${LAYOUT.bus.rubyBarX - 16},${LAYOUT.bus.lowerY}
            ${LAYOUT.bus.rubyBarX - 8},${LAYOUT.bus.lowerY - 7}
            ${LAYOUT.bus.rubyBarX + 16},${LAYOUT.bus.lowerY - 7}
            ${LAYOUT.bus.rubyBarX + 16},${LAYOUT.bus.lowerY + 7}
            ${LAYOUT.bus.rubyBarX - 8},${LAYOUT.bus.lowerY + 7}
          `"
          class="socket-shape"
        />
      </svg>

      <!-- 3. 原理图上层交互表单控件 -->
      <div class="sch-widget mode-widget nodrag" :style="{ left: `${LAYOUT.mode.left}px`, top: `${LAYOUT.mode.top}px` }">
        <div class="sch-label">
          Mode:
        </div>
        <div class="sch-display-box mode-select-el">
          {{ circuit.mode }}
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.voltage.left}px`, top: `${LAYOUT.voltage.top}px` }">
        <div class="sch-label">
          Voltage:
        </div>
        <div class="sch-input-row">
          <div class="sch-display-box text-right" style="width: 95px;">
            {{ circuit.voltage || '0.000' }}
          </div>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.current.left}px`, top: `${LAYOUT.current.top}px` }">
        <div class="sch-label">
          Current:
        </div>
        <div class="sch-input-row">
          <div class="sch-display-box text-right" style="width: 95px;">
            {{ circuit.current }}
          </div>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.forceRange.left}px`, top: `${LAYOUT.forceRange.top}px` }">
        <div class="sch-label">
          Force Current Range:
        </div>
        <div class="sch-input-row">
          <div class="sch-display-box text-right" style="width: 95px;">
            {{ circuit.forceCurrentRange }}
          </div>
          <span class="sch-unit">A</span>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.measureRange.left}px`, top: `${LAYOUT.measureRange.top}px` }">
        <div class="sch-label">
          Measure Current Range:
        </div>
        <div class="sch-input-row">
          <div class="sch-display-box text-right" style="width: 110px;">
            {{ circuit.measureCurrentRange }}
          </div>
          <span class="sch-unit">A</span>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.measuredResult.left}px`, top: `${LAYOUT.measuredResult.top}px` }">
        <div class="sch-label">
          Measured Result:
        </div>
        <div class="sch-input-row">
          <div class="sch-display-box highlight-result text-right" style="width: 95px;">
            {{ circuit.measuredResult }}
          </div>
          <span class="sch-unit">V</span>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.readBtn.left}px`, top: `${LAYOUT.readBtn.top}px` }">
        <NButton
          type="success"
          size="small"
          class="read-widget-btn"
          :loading="circuit.isReading"
          title="触发实时采样测读"
          @click.stop="emit('handleRead')"
        >
          Read
        </NButton>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.clampVHi.left}px`, top: `${LAYOUT.clampVHi.top}px` }" @mousedown.stop>
        <div class="sch-label">
          Clamps VHi:
        </div>
        <div class="sch-input-row">
          <NInput v-model:value="circuit.clampVHi" size="small" style="width: 85px;" class="text-right font-mono" />
          <span class="sch-unit">V</span>
        </div>
      </div>

      <div class="sch-widget nodrag" :style="{ left: `${LAYOUT.clampVLo.left}px`, top: `${LAYOUT.clampVLo.top}px` }" @mousedown.stop>
        <div class="sch-label">
          Clamps VLo:
        </div>
        <div class="sch-input-row">
          <NInput v-model:value="circuit.clampVLo" size="small" style="width: 85px;" class="text-right font-mono" />
          <span class="sch-unit">V</span>
        </div>
      </div>

      <div class="sch-widget pin-widget nodrag" :style="{ left: `${LAYOUT.pin.left}px`, top: `${LAYOUT.pin.top}px` }" @mousedown.stop>
        <div class="sch-label">
          Pin:
        </div>
        <NSelect
          :value="circuit.pin"
          size="small"
          filterable
          :options="pinSelectOptions"
          class="pin-select-el"
          @update:value="(val: string) => emit('pinChange', val)"
        />
        <NInput v-model:value="circuit.pinChannel" size="small" class="pin-channel-input font-mono" />
      </div>

      <div class="sch-widget dgs-widget nodrag" :style="{ left: `${LAYOUT.dgs.left}px`, top: `${LAYOUT.dgs.top}px` }">
        <div class="sch-display-box dgs-input-el text-center">
          {{ circuit.dgs }}
        </div>
      </div>

      <!-- 4. 底部 Test Limits 判定门限框 -->
      <div
        class="sch-limits-panel nodrag"
        :style="{
          left: `${LAYOUT.limits.left}px`,
          top: `${LAYOUT.limits.top}px`,
          width: `${LAYOUT.limits.width}px`,
          height: `${LAYOUT.limits.height}px`,
        }"
        @mousedown.stop
      >
        <span class="limits-caption">Test Limits</span>
        <div class="limits-content">
          <div class="limit-cell">
            <span class="sch-label">IHi:</span>
            <NInput v-model:value="circuit.iHi" size="small" style="width: 80px;" placeholder="" />
            <span class="sch-unit">A</span>
          </div>
          <div class="limit-cell">
            <span class="sch-label">ILo:</span>
            <NInput v-model:value="circuit.iLo" size="small" style="width: 80px;" placeholder="" />
            <span class="sch-unit">A</span>
          </div>
          <div class="limit-cell">
            <span class="sch-label">VHi:</span>
            <NInput v-model:value="circuit.vHi" size="small" style="width: 95px;" />
          </div>
          <div class="limit-cell">
            <span class="sch-label">VLo:</span>
            <NInput v-model:value="circuit.vLo" size="small" style="width: 95px;" />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.circuit-content-row {
  display: flex;
  align-items: flex-start;
  gap: 25px;
  width: 1210px;
  height: 460px;
  font-family: Consolas, 'Courier New', monospace;
  color: #cccccc;
  user-select: none;
}

.force-panel-card {
  width: 235px;
  background-color: #252526;
  border: 1px solid #3c3c3c;
  border-radius: 3px;
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.45);
  flex-shrink: 0;
  position: relative;
  z-index: 50;
  cursor: default;
}

.ppmu-tabs :deep(.n-tabs-nav) {
  padding: 0 12px;
  border-bottom: 1px solid #333333;
}

.panel-form-body {
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.form-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.form-label {
  font-size: 11px;
  color: #cccccc;
  font-weight: 500;
}

.form-actions {
  display: flex;
  gap: 10px;
  margin-top: 4px;
  padding-top: 8px;
  border-top: 1px solid #333333;
}

.w-half {
  flex: 1;
}

.schematic-board {
  position: relative;
  width: 940px;
  height: 440px;
  flex-shrink: 0;
  cursor: default;
}

.schematic-svg {
  position: absolute;
  left: 0;
  top: 0;
  pointer-events: none;
}

.schematic-svg * {
  pointer-events: none;
}

.wire-line {
  stroke: #d4d4d4;
  stroke-width: 1.5;
  stroke-linecap: square;
  transition: stroke 0.2s ease, stroke-width 0.2s ease, filter 0.2s ease;
}

.main-bus {
  stroke-width: 1.8;
}

.wire-line.wire-active {
  stroke: #409eff;
  stroke-width: 2.2;
  filter: drop-shadow(0 0 4px rgba(64, 158, 255, 0.7));
}

.wire-hit {
  stroke: transparent;
  stroke-width: 16;
  cursor: pointer;
  pointer-events: stroke !important;
}

.wire-text {
  fill: #d4d4d4;
  font-size: 13px;
  font-family: inherit;
  font-weight: 600;
  transition: fill 0.2s ease;
  user-select: none;
}

.wire-text.text-active {
  fill: #409eff;
  font-weight: bold;
}

.sch-sub-text {
  fill: #9cdcfe;
  font-size: 11px;
  font-family: inherit;
  user-select: none;
}

.interactive-wire {
  cursor: pointer;
  pointer-events: all !important;
}

.interactive-wire:hover .wire-line {
  stroke: #409eff;
  filter: drop-shadow(0 0 4px rgba(64, 158, 255, 0.7));
}

.interactive-wire:hover .wire-text {
  fill: #409eff;
}

.mux-polygon {
  fill: rgba(168, 85, 247, 0.35);
  stroke: #c084fc;
  stroke-width: 1.5;
  transition: all 0.2s ease;
}

.interactive-point {
  cursor: pointer;
  pointer-events: all !important;
}

.terminal-dot {
  fill: #d4d4d4;
  transition: all 0.2s ease;
}

.junction-dot {
  fill: #d4d4d4;
}

.terminal-ring {
  fill: none;
  stroke: transparent;
  stroke-width: 1.5;
  transition: all 0.2s ease;
}

.terminal-ring.active {
  stroke: #409eff;
}

.hit-area {
  fill: transparent;
  stroke: transparent;
  cursor: pointer;
  pointer-events: all !important;
}

.interactive-point:hover .terminal-dot {
  fill: #ffffff;
}

.interactive-point:hover .terminal-ring {
  stroke: #409eff;
}

.interactive-point.active .terminal-dot {
  fill: #409eff;
  filter: drop-shadow(0 0 6px rgba(64, 158, 255, 0.9));
}

.interactive-point.active .terminal-ring {
  stroke: #409eff;
  stroke-width: 1.5;
}

.common-dot {
  fill: #ce9178;
}

.interactive-blade {
  cursor: pointer;
  pointer-events: all !important;
}

.switch-blade-active {
  stroke: #409eff;
  stroke-width: 2.2;
  stroke-linecap: round;
  transition: x2 0.22s cubic-bezier(0.4, 0, 0.2, 1),
              y2 0.22s cubic-bezier(0.4, 0, 0.2, 1),
              stroke 0.2s ease;
  filter: drop-shadow(0 0 4px rgba(64, 158, 255, 0.6));
}

.switch-blade-active.connect-none {
  stroke: #777777;
  filter: none;
}

.blade-tip {
  fill: #409eff;
  transition: cx 0.22s cubic-bezier(0.4, 0, 0.2, 1),
              cy 0.22s cubic-bezier(0.4, 0, 0.2, 1),
              fill 0.2s ease;
}

.blade-tip.connect-none {
  fill: #777777;
}

.amp-polygon {
  fill: rgba(250, 204, 21, 0.85);
  stroke: #ca8a04;
  stroke-width: 1.5;
}

.diode-shape {
  fill: #1e1e1e;
  stroke: #d4d4d4;
  stroke-width: 1.5;
}

.diode-bar {
  stroke: #d4d4d4;
  stroke-width: 1.8;
}

.interactive-relay {
  cursor: pointer;
  pointer-events: all !important;
}

.relay-blade {
  stroke: #858585;
  stroke-width: 2;
  stroke-linecap: round;
  transition: x2 0.2s cubic-bezier(0.4, 0, 0.2, 1),
              y2 0.2s cubic-bezier(0.4, 0, 0.2, 1),
              stroke 0.2s ease;
}

.relay-blade.active {
  stroke: #409eff;
  filter: drop-shadow(0 0 4px rgba(64, 158, 255, 0.6));
}

.relay-tip {
  fill: #858585;
  transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
}

.relay-tip.active {
  fill: #409eff;
}

.interactive-relay:hover .terminal-dot {
  fill: #ffffff;
}

.interactive-relay:hover .terminal-ring {
  stroke: #409eff;
}

.interactive-socket {
  cursor: pointer;
  pointer-events: all !important;
}

.socket-shape {
  fill: #f8fafc;
  stroke: #1e1e1e;
  stroke-width: 1.6;
  transition: fill 0.15s ease, stroke 0.15s ease, filter 0.15s ease;
}

.interactive-socket:hover .socket-shape {
  fill: #569cd6;
  stroke: #007acc;
  filter: drop-shadow(0 0 6px rgba(0, 122, 204, 0.7));
}

.matrix-bus-bar {
  fill: #e11d48;
  filter: drop-shadow(0 0 6px rgba(225, 29, 72, 0.7));
}

.sch-widget {
  position: absolute;
  display: flex;
  flex-direction: column;
  z-index: 20;
  pointer-events: auto !important;
  user-select: auto;
}

.sch-widget.pin-widget {
  z-index: 35;
}

.sch-widget.mode-widget {
  z-index: 30;
}

.sch-widget.dgs-widget {
  z-index: 20;
}

.sch-widget:focus-within,
.sch-widget:hover {
  z-index: 100 !important;
}

.sch-label {
  font-size: 12px;
  color: #cccccc;
  margin-bottom: 2px;
  white-space: nowrap;
}

.sch-input-row {
  display: flex;
  align-items: center;
  gap: 5px;
}

.sch-unit {
  font-size: 12px;
  color: #d4d4d4;
}

.sch-display-box {
  height: 24px;
  min-height: 24px;
  background-color: #252526;
  border: 1px solid #3c3c3c;
  box-sizing: border-box;
  border-radius: 2px;
  padding: 0 7px;
  display: flex;
  align-items: center;
  color: #d4d4d4;
  font-family: Consolas, 'Courier New', monospace;
  font-size: 12px;
  line-height: 22px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  cursor: default;
  user-select: text;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.sch-display-box:hover {
  border-color: #555555;
  background-color: #282829;
}

.sch-display-box.text-right {
  justify-content: flex-end;
  text-align: right;
}

.sch-display-box.text-center {
  justify-content: center;
  text-align: center;
}

.sch-display-box.highlight-result {
  color: #4ec9b0;
  font-weight: bold;
}

.mode-select-el {
  width: 140px;
}

.pin-select-el {
  width: 145px;
}

.pin-channel-input {
  width: 145px;
  margin-top: 3px;
}

.dgs-input-el {
  width: 65px;
}

.read-widget-btn {
  background-color: #388a34 !important;
  border-color: #45a03e !important;
  color: #ffffff !important;
  font-weight: bold;
  height: 25px;
}

.read-widget-btn:hover {
  background-color: #45a03e !important;
}

.sch-limits-panel {
  position: absolute;
  border: 1px solid #454545;
  box-sizing: border-box;
  padding: 12px 16px;
  display: flex;
  align-items: center;
  background-color: rgba(37, 37, 38, 0.6);
  z-index: 10;
}

.limits-caption {
  position: absolute;
  left: 10px;
  top: -8px;
  background-color: #1e1e1e;
  padding: 0 6px;
  font-size: 12px;
  color: #4ec9b0;
  font-weight: bold;
}

.limits-content {
  display: flex;
  align-items: center;
  gap: 28px;
  width: 100%;
}

.limit-cell {
  display: flex;
  align-items: center;
  gap: 6px;
}
</style>
