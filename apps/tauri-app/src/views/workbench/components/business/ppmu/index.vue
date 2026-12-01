<script setup lang="ts">
import type { Node } from '@vue-flow/core'
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { PpmuCircuitState, PpmuForceSetup, PpmuMode } from './ppmu.types'
import { Background } from '@vue-flow/background'
import { Controls } from '@vue-flow/controls'
import { VueFlow } from '@vue-flow/core'
import { computed, reactive, watch } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { readPpmuPinOptions } from './ppmu-model'
import PpmuCircuitNode from './PpmuCircuitNode.vue'
import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'
import '@vue-flow/controls/dist/style.css'

defineOptions({ name: 'PpmuCircuitView' })

const props = defineProps<{
  runtime?: BusinessRuntimeContext
  revision?: number
  data?: Record<string, unknown>
}>()

const tpStore = useTpStore()

const pinOptions = computed(() => {
  void props.revision
  void tpStore.dataRevision
  return readPpmuPinOptions(tpStore.rawJson)
})

const circuit = reactive<PpmuCircuitState>({
  mode: 'ForceIMeasureV',
  voltage: '',
  current: '0',
  forceCurrentRange: '20.000 µ',
  measureCurrentRange: '',
  measuredResult: '0',
  isReading: false,
  clampVHi: '6.500',
  clampVLo: '-1.600',
  upperRelay: false,
  pin: pinOptions.value[0]?.pin ?? 'dir',
  pinChannel: pinOptions.value[0]?.channel ?? '16.ab422 (16.ch10)',
  dgs: 'DGS',
  iHi: '',
  iLo: '',
  vHi: 'No Limit',
  vLo: 'No Limit',
  evalStatus: 'PASS',
})

const forceSetup = reactive<PpmuForceSetup>({
  activeTab: 'ForceI',
  forceI: {
    current: '0',
    range: '20.000 µ',
    vHi: '6.500',
    vLo: '-1.600',
  },
  forceV: {
    voltage: '0.000',
    range: '20.000',
    iHi: '20.000 µ',
    iLo: '-20.000 µ',
  },
})

watch(
  () => forceSetup.forceI,
  (val) => {
    if (circuit.mode === 'ForceIMeasureV') {
      circuit.current = val.current
      circuit.forceCurrentRange = val.range
      circuit.clampVHi = val.vHi
      circuit.clampVLo = val.vLo
    }
  },
  { deep: true },
)

watch(
  () => forceSetup.forceV,
  (val) => {
    if (circuit.mode === 'ForceVMeasureI')
      circuit.voltage = val.voltage
  },
  { deep: true },
)

const flowNodes = computed<Node[]>(() => [
  {
    id: 'ppmu-schematic',
    type: 'ppmu-schematic',
    position: { x: 20, y: 20 },
    draggable: false,
    selectable: false,
    data: {
      circuit,
      forceSetup,
      pinOptions: pinOptions.value,
    },
  },
])

function setMode(mode: PpmuMode, notify = true) {
  if (circuit.mode === mode)
    return
  circuit.mode = mode
  if (mode === 'ForceVMeasureI') {
    forceSetup.activeTab = 'ForceV'
    circuit.voltage = forceSetup.forceV.voltage
  }
  else if (mode === 'ForceIMeasureV') {
    forceSetup.activeTab = 'ForceI'
    circuit.current = forceSetup.forceI.current
    circuit.forceCurrentRange = forceSetup.forceI.range
    circuit.clampVHi = forceSetup.forceI.vHi
    circuit.clampVLo = forceSetup.forceI.vLo
  }
  if (notify) {
    const tips: Record<PpmuMode, string> = {
      ForceVMeasureI: '⚡ 刀闸已连接至【Voltage 电压触点】(ForceVMeasureI)',
      ForceIMeasureV: '⚡ 刀闸已连接至【Current 电流触点】(ForceIMeasureV)',
      HighImpedance: '⚡ 刀闸已断开至【高阻悬空 (High-Z)】',
    }
    window.$message?.success(tips[mode])
  }
}

function onForceTabChange(tab: string) {
  setMode(tab === 'ForceI' ? 'ForceIMeasureV' : 'ForceVMeasureI', true)
}

function toggleMuxBlade() {
  setMode(circuit.mode === 'ForceVMeasureI' ? 'ForceIMeasureV' : 'ForceVMeasureI')
}

function toggleUpperRelay() {
  circuit.upperRelay = !circuit.upperRelay
  window.$message?.info(
    circuit.upperRelay
      ? '🔌 继电器 K1 已闭合：高边母线已导通至 DUT 端口'
      : '⭕ 继电器 K1 已断开：输出回路开路',
  )
}

function onPinSelectChange(newPin: string) {
  circuit.pin = newPin
  const match = pinOptions.value.find(p => p.pin === newPin)
  if (match)
    circuit.pinChannel = match.channel
  window.$message?.success(`DUT 引脚已选择：${circuit.pin} (${circuit.pinChannel})`)
}

function cycleNextPin() {
  if (!pinOptions.value.length)
    return
  const currentIndex = pinOptions.value.findIndex(p => p.pin === circuit.pin)
  const next = pinOptions.value[(currentIndex + 1) % pinOptions.value.length]
  circuit.pin = next.pin
  circuit.pinChannel = next.channel
  window.$message?.success(`DUT 引脚已切换至：${circuit.pin} (${circuit.pinChannel})`)
}

function handleRead() {
  circuit.isReading = true
  setTimeout(() => {
    circuit.isReading = false
    if (!circuit.upperRelay) {
      circuit.measuredResult = '0'
      circuit.evalStatus = 'FAIL'
      window.$message?.warning('上路继电器断开，回路开路，测读值为 0 V')
      return
    }
    const base = Number.parseFloat(circuit.voltage) || Number.parseFloat(circuit.current) * 8 || 0.05
    const jitter = (Math.random() - 0.5) * 0.01
    const val = (base + jitter).toFixed(3)
    circuit.measuredResult = val

    const num = Number.parseFloat(val)
    const vHi = Number.parseFloat(circuit.vHi)
    const vLo = Number.parseFloat(circuit.vLo)
    circuit.evalStatus = (!Number.isNaN(vHi) && num > vHi) || (!Number.isNaN(vLo) && num < vLo) ? 'FAIL' : 'PASS'
    window.$message?.success(`测读成功: ${val} V (${circuit.evalStatus})`)
  }, 220)
}

function handleApply() {
  if (forceSetup.activeTab === 'ForceI')
    window.$message?.success(`✅ 已应用【ForceI】参数: Current = ${forceSetup.forceI.current || '0'} A`)
  else
    window.$message?.success(`✅ 已应用【ForceV】参数: Voltage = ${forceSetup.forceV.voltage || '0'} V`)
}

function handleClear() {
  if (forceSetup.activeTab === 'ForceI') {
    Object.assign(forceSetup.forceI, { current: '', vHi: '', vLo: '' })
    circuit.current = ''
  }
  else {
    Object.assign(forceSetup.forceV, { voltage: '', iHi: '', iLo: '' })
    circuit.voltage = ''
  }
  window.$message?.info('已清空当前面板参数')
}
</script>

<template>
  <section class="ppmu-circuit-view h-full min-h-0 min-w-0 flex flex-col select-none text-base-text" aria-label="PPMU Circuit">
    <VueFlow
      :nodes="flowNodes"
      :edges="[]"
      :nodes-draggable="false"
      :nodes-connectable="false"
      :fit-view-on-init="true"
      :min-zoom="0.25"
      :max-zoom="3"
      class="h-full w-full"
    >
      <Background :gap="18" :size="1.2" pattern-color="rgba(148, 163, 184, 0.25)" />
      <Controls position="bottom-left" />
      <template #node-ppmu-schematic="nodeProps">
        <PpmuCircuitNode
          :data="nodeProps.data"
          @set-mode="setMode"
          @on-force-tab-change="onForceTabChange"
          @toggle-mux-blade="toggleMuxBlade"
          @toggle-upper-relay="toggleUpperRelay"
          @handle-read="handleRead"
          @handle-apply="handleApply"
          @handle-clear="handleClear"
          @pin-change="onPinSelectChange"
          @cycle-next-pin="cycleNextPin"
        />
      </template>
    </VueFlow>
  </section>
</template>

<style scoped>
:deep(.vue-flow__controls) {
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: var(--container-color, var(--n-color));
  box-shadow: none;
}

:deep(.vue-flow__controls-button) {
  border-bottom-color: var(--border-color);
  background: transparent;
  color: var(--base-text-color);
  fill: currentColor;
}

:deep(.vue-flow__controls-button:hover) {
  background: var(--hover-color);
}
</style>
