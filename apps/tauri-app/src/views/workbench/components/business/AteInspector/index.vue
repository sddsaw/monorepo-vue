<script setup lang="ts">
import type { CameraView, HardwareNodeData } from './model'
import { SvgIcon } from '@sa/components'
import { NButton, NTag } from 'naive-ui'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getActiveTreeIssues } from '@/core/tree-errors'
import { useThemeStore } from '@/store/modules/theme'
import { useTpStore } from '@/store/modules/tp'
import DetailSidebar from './components/DetailSidebar.vue'
import FlipControls from './components/FlipControls.vue'
import ModuleSidebar from './components/ModuleSidebar.vue'
import { resolveCardLayout } from './layout'
import { resolveAssemblyErrors, resolveAssemblyModel } from './model'
import { createAteScene } from './scene'

defineOptions({ name: 'AteInspector' })

const props = defineProps<{
  revision?: number
  data?: HardwareNodeData
  dataPath?: (string | number)[]
}>()

const themeStore = useThemeStore()
const tpStore = useTpStore()

const viewport = ref<HTMLElement>()
const expansion = ref(0)
const flipAngle = ref(0)
const selectedId = ref<string | null>(null)
const hoveredId = ref<string | null>(null)
const rotate = ref(false)
const xray = ref(false)
const error = ref(false)
const view = ref<CameraView>('iso')
const showLeftPanel = ref(true)
const showRightPanel = ref(true)

const assembly = computed(() => {
  void props.revision
  return resolveAssemblyModel(props.data, tpStore.getItemData(['configuration']))
})

const activeTreeIssues = computed(() => getActiveTreeIssues(
  tpStore.treeData,
  tpStore.activeAdapter?.id,
  tpStore.validationResult.issues,
))

const assemblyErrorState = computed(() => resolveAssemblyErrors(
  tpStore.treeData,
  activeTreeIssues.value,
  assembly.value.slot,
  assembly.value.cards,
  props.dataPath,
))

const cardErrors = computed(() => assemblyErrorState.value.cardErrors)
const assemblyErrors = computed(() => assemblyErrorState.value.assemblyErrors)
const errorCardIds = computed(() => [...cardErrors.value.keys()])

const selected = computed(() =>
  assembly.value.cards.find(card => card.id === selectedId.value),
)

const placements = computed(() => resolveCardLayout(assembly.value.cards))
const selectedPlacement = computed(() => placements.value.find(item => item.card.id === selectedId.value))
const hoveredPlacement = computed(() => placements.value.find(item => item.card.id === hoveredId.value))

const hoveredCard = computed(() =>
  assembly.value.cards.find(card => card.id === hoveredId.value),
)

const sceneSignature = computed(() =>
  `${assembly.value.title}|${assembly.value.cards.map(c => `${c.id}:${c.subSlot}:${c.moduleType}:${c.color}:${c.isFiller ? 0 : 1}`).join(',')}`,
)

const viewOptions: { key: CameraView, label: string, shortcut: string }[] = [
  { key: 'iso', label: '等轴', shortcut: '1' },
  { key: 'front', label: '正面', shortcut: '2' },
  { key: 'top', label: '俯视', shortcut: '3' },
  { key: 'side', label: '侧面', shortcut: '4' },
]

let scene: ReturnType<typeof createAteScene> | undefined

function syncScene() {
  scene?.update({
    expansion: expansion.value / 100,
    flip: flipAngle.value / 180,
    selected: selectedId.value,
    hovered: hoveredId.value,
    rotate: rotate.value,
    xray: xray.value,
    dark: themeStore.darkMode,
    errorIds: errorCardIds.value,
  })
}

function focusFirstErrorCard() {
  const firstErrorCardId = errorCardIds.value[0]
  if (!firstErrorCardId)
    return
  selectedId.value = firstErrorCardId
  if (expansion.value < 60)
    expansion.value = 100
}

function selectCard(id: string) {
  if (selectedId.value === id) {
    selectedId.value = null
    return
  }
  selectedId.value = id
  if (expansion.value < 60)
    expansion.value = 100
}

function stepCard(delta: -1 | 1) {
  const cards = assembly.value.cards
  if (!cards.length)
    return
  const currentIndex = cards.findIndex(card => card.id === selectedId.value)
  const nextIndex = currentIndex === -1
    ? (delta > 0 ? 0 : cards.length - 1)
    : (currentIndex + delta + cards.length) % cards.length
  selectedId.value = cards[nextIndex]!.id
  if (expansion.value < 60)
    expansion.value = 100
}

function setView(value: CameraView) {
  view.value = value
  scene?.setView(value)
}

function toggleExpand() {
  expansion.value = expansion.value > 0 ? 0 : 100
  if (expansion.value === 0)
    selectedId.value = null
}

function reset() {
  expansion.value = 0
  flipAngle.value = 0
  selectedId.value = null
  hoveredId.value = null
  rotate.value = false
  xray.value = false
  syncScene()
  setView('iso')
}

function handleKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement | null
  if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
    return

  // Space/Enter 由聚焦按钮自身处理，避免同时触发全局分解快捷键。
  if (target?.closest('select, [role="slider"]') || (target?.closest('button') && [' ', 'Enter'].includes(event.key)))
    return

  switch (event.key) {
    case ' ':
      event.preventDefault()
      toggleExpand()
      break
    case 'x':
    case 'X':
      xray.value = !xray.value
      break
    case 'r':
    case 'R':
      reset()
      break
    case '1':
      setView('iso')
      break
    case '2':
      setView('front')
      break
    case '3':
      setView('top')
      break
    case '4':
      setView('side')
      break
    case 'ArrowDown':
    case 'ArrowRight':
      event.preventDefault()
      stepCard(1)
      break
    case 'ArrowUp':
    case 'ArrowLeft':
      event.preventDefault()
      stepCard(-1)
      break
    case 'Escape':
      if (selectedId.value)
        selectedId.value = null
      break
  }
}

function init() {
  if (!viewport.value)
    return
  scene?.dispose()
  scene = undefined
  error.value = false
  try {
    scene = createAteScene(viewport.value, {
      cards: assembly.value.cards,
      title: assembly.value.title,
      onPick: (id) => {
        if (id === 'shell')
          toggleExpand()
        else
          selectCard(id)
      },
      onHover: (id) => {
        hoveredId.value = id
      },
      onError: () => {
        error.value = true
      },
    })
    syncScene()
    setView(view.value)
  }
  catch {
    error.value = true
  }
}

watch([expansion, flipAngle, selectedId, hoveredId, rotate, xray, () => themeStore.darkMode, errorCardIds], syncScene)

watch(expansion, (value) => {
  if (value === 0)
    selectedId.value = null
})

watch(sceneSignature, () => {
  selectedId.value = null
  hoveredId.value = null
  if (viewport.value)
    init()
})

onMounted(init)
onBeforeUnmount(() => scene?.dispose())
</script>

<template>
  <section
    class="ate-inspector"
    tabindex="0"
    aria-labelledby="ate-inspector-title"
    @keydown="handleKeydown"
  >
    <header class="inspector-header">
      <div class="header-identity">
        <span class="identity-mark" aria-hidden="true">
          <SvgIcon icon="ate:site-assembly" class="text-18px" />
        </span>
        <div class="identity-text">
          <div class="title-row">
            <h1 id="ate-inspector-title">
              {{ assembly.title }}
            </h1>
            <NTag size="small" :bordered="false" type="primary">
              {{ assembly.tester }}
            </NTag>
            <NTag size="small" :bordered="false">
              {{ assembly.isDemo ? '示意模型' : `已装配 ${assembly.populatedCount}/${assembly.subslotCount}` }}
            </NTag>
            <NTag
              v-if="assemblyErrorState.totalCount > 0"
              size="small"
              type="error"
              :bordered="false"
              class="cursor-pointer"
              title="点击定位到异常板卡"
              @click="focusFirstErrorCard"
            >
              {{ assemblyErrorState.totalCount }} 项异常
            </NTag>
          </div>
          <div v-if="assembly.idprom !== '—'" class="header-meta">
            IDPROM: {{ assembly.idprom }}
          </div>
        </div>
      </div>

      <div class="header-actions">
        <NButton
          size="tiny"
          quaternary
          :type="showLeftPanel ? 'primary' : 'default'"
          @click="showLeftPanel = !showLeftPanel"
        >
          槽位列表
        </NButton>
        <NButton
          size="tiny"
          quaternary
          :type="showRightPanel ? 'primary' : 'default'"
          @click="showRightPanel = !showRightPanel"
        >
          硬件详情
        </NButton>
      </div>
    </header>

    <div
      class="explorer-body"
      :class="{
        'hide-left': !showLeftPanel,
        'hide-right': !showRightPanel,
      }"
    >
      <ModuleSidebar
        v-if="showLeftPanel"
        :assembly="assembly"
        :placements="placements"
        :expansion="expansion"
        :selected-id="selectedId"
        :hovered-id="hoveredId"
        :card-errors="cardErrors"
        @toggle-expand="toggleExpand"
        @select-card="selectCard"
        @hover-card="hoveredId = $event"
      />

      <main class="scene-column">
        <div class="scene-toolbar">
          <div class="view-controls" role="group" aria-label="模型视角">
            <NButton
              v-for="item in viewOptions"
              :key="item.key"
              size="tiny"
              :type="view === item.key ? 'primary' : 'default'"
              :secondary="view !== item.key"
              :title="`${item.label}视角 (${item.shortcut})`"
              @click="setView(item.key)"
            >
              {{ item.label }}
            </NButton>
          </div>

          <div class="mode-controls">
            <NButton
              size="tiny"
              :type="xray ? 'primary' : 'default'"
              :secondary="!xray"
              :aria-pressed="xray"
              title="切换半透明外壳 (X)"
              @click="xray = !xray"
            >
              {{ xray ? '实心外壳' : '透视外壳' }}
            </NButton>
            <NButton
              size="tiny"
              :type="rotate ? 'primary' : 'default'"
              :secondary="!rotate"
              :aria-pressed="rotate"
              @click="rotate = !rotate"
            >
              {{ rotate ? '停止环绕' : '视角环绕' }}
            </NButton>
            <NButton size="tiny" quaternary title="重置视角与状态 (R)" @click="reset">
              复原
            </NButton>
          </div>
        </div>

        <FlipControls v-model:angle="flipAngle" :disabled="error" />

        <div class="scene-stage" :data-expanded="expansion > 0" :data-selected="selectedId || ''" :data-flip-angle="flipAngle">
          <div ref="viewport" class="scene-viewport" />

          <div v-if="error" class="scene-error" role="alert">
            <strong>三维视图暂时无法显示</strong>
            <p>请确认浏览器或 WebView 支持 WebGL 2。仍可通过两侧面板查看槽位与硬件参数。</p>
            <NButton size="small" @click="init">
              重试三维视图
            </NButton>
          </div>

          <template v-else>
            <div class="scene-caption">
              <span class="scene-indicator" />
              <span>
                {{ selected ? `已抽出 ${selectedPlacement?.label} · SUBSLOT ${String(selected.subSlot).padStart(2, '0')} · ${selected.moduleType}` : expansion ? 'EXPLODED VIEW / 分解视图' : 'ASSEMBLED VIEW / 装配视图' }}
                <template v-if="selected && cardErrors.get(selected.id)?.length">
                  · {{ cardErrors.get(selected.id)!.length }} 项异常
                </template>
              </span>
            </div>

            <div v-if="hoveredId" class="hover-badge">
              <template v-if="hoveredCard">
                <span class="hover-dot" :style="{ background: hoveredCard.color }" />
                <span>
                  {{ hoveredPlacement?.label }} · SUBSLOT {{ String(hoveredCard.subSlot).padStart(2, '0') }} · {{ hoveredCard.moduleType }}
                  <template v-if="cardErrors.get(hoveredCard.id)?.length">
                    · {{ cardErrors.get(hoveredCard.id)!.length }} 项异常
                  </template>
                </span>
              </template>
              <template v-else-if="hoveredId === 'shell'">
                <span>测试头外壳 · 点击{{ expansion > 0 ? '收起' : '展开' }}</span>
              </template>
            </div>

            <div class="axis-legend" aria-hidden="true">
              <span>X</span><span>Y</span><span>Z</span>
            </div>

            <div class="scene-hint">
              拖动环绕 · 滚轮缩放 · 点击外壳分解 · 点击板卡沿插槽抽出
            </div>
          </template>
        </div>

        <footer class="explosion-controls">
          <div class="explosion-slider-wrap">
            <label for="ate-explosion">分解</label>
            <input
              id="ate-explosion"
              v-model.number="expansion"
              type="range"
              min="0"
              max="100"
              step="1"
              aria-label="分解程度"
            >
            <output for="ate-explosion">{{ expansion }}%</output>
          </div>

          <div class="explosion-actions">
            <div class="preset-pills" role="group" aria-label="分解预设">
              <button type="button" :class="{ active: expansion === 0 }" @click="expansion = 0">
                装配
              </button>
              <button type="button" :class="{ active: expansion === 50 }" @click="expansion = 50">
                半分解
              </button>
              <button type="button" :class="{ active: expansion === 100 }" @click="expansion = 100">
                全分解
              </button>
            </div>
            <NButton size="small" :disabled="error" @click="toggleExpand">
              {{ expansion ? '收起外壳' : '展开外壳' }}
            </NButton>
          </div>
        </footer>
      </main>

      <DetailSidebar
        v-if="showRightPanel"
        :assembly="assembly"
        :selected="selected"
        :placement-label="selectedPlacement?.label"
        :expansion="expansion"
        :card-errors="cardErrors"
        :assembly-errors="assemblyErrors"
        @clear-selection="selectedId = null"
        @step-card="stepCard"
        @select-card="selectCard"
      />
    </div>
  </section>
</template>

<style scoped>
.ate-inspector {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  container: ate-inspector / inline-size;
  min-height: 540px;
  overflow: hidden;
  outline: none;
  color: rgb(var(--base-text-color));
  background: rgb(var(--container-bg-color));
  font-size: var(--app-font-size);
}

.inspector-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border-color);
  flex-shrink: 0;
}

.header-identity {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.identity-mark {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  color: rgb(var(--primary-color));
  background: var(--active-color);
  border: 1px solid rgb(var(--primary-color) / 0.3);
  border-radius: var(--theme-radius);
  flex-shrink: 0;
}

.identity-text {
  min-width: 0;
}

.title-row {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

h1 {
  margin: 0;
  font-size: max(13px, calc(var(--app-font-size, 14px) * 15 / 14));
  font-weight: 600;
  line-height: 1.2;
}

.header-meta {
  margin-top: 2px;
  font-size: 11px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.header-actions {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.explorer-body {
  display: grid;
  grid-template-columns: 224px minmax(0, 1fr) 256px;
  flex: 1;
  min-height: 0;
}

.explorer-body.hide-left {
  grid-template-columns: minmax(0, 1fr) 256px;
}

.explorer-body.hide-right {
  grid-template-columns: 224px minmax(0, 1fr);
}

.explorer-body.hide-left.hide-right {
  grid-template-columns: minmax(0, 1fr);
}

.scene-column {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  background: rgb(var(--layout-bg-color));
}

.scene-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  padding: 8px 12px;
  border-bottom: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
}

.view-controls,
.mode-controls {
  display: flex;
  align-items: center;
  gap: 6px;
}

.scene-stage {
  position: relative;
  flex: 1;
  min-height: 240px;
  overflow: hidden;
}

.scene-viewport {
  position: absolute;
  inset: 0;
}

.scene-viewport :deep(canvas) {
  display: block;
  width: 100%;
  height: 100%;
}

.scene-caption {
  position: absolute;
  left: 14px;
  top: 12px;
  display: flex;
  align-items: center;
  gap: 7px;
  max-width: calc(100% - 28px);
  padding: 4px 9px;
  border-radius: var(--theme-radius);
  background: rgb(var(--container-bg-color) / 0.78);
  border: 1px solid var(--border-color);
  backdrop-filter: blur(6px);
  font: 11px ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgb(var(--base-text-color));
  letter-spacing: 0.03em;
  pointer-events: none;
}

.scene-caption > span:last-child,
.hover-badge > span:last-child {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.scene-indicator {
  width: 6px;
  height: 6px;
  background: rgb(var(--primary-color));
  border-radius: 50%;
}

.hover-badge {
  position: absolute;
  right: 14px;
  top: 46px;
  max-width: calc(100% - 28px);
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--theme-radius);
  background: rgb(var(--container-bg-color) / 0.86);
  border: 1px solid rgb(var(--primary-color) / 0.45);
  backdrop-filter: blur(6px);
  font: 11px ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgb(var(--base-text-color));
  pointer-events: none;
}

.hover-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
}

.scene-hint {
  position: absolute;
  bottom: 10px;
  left: 14px;
  right: 14px;
  text-align: center;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
  color: var(--text-muted);
  pointer-events: none;
}

.axis-legend {
  position: absolute;
  right: 16px;
  bottom: 34px;
  display: flex;
  gap: 8px;
  font: 10px ui-monospace, SFMono-Regular, Menlo, monospace;
  opacity: 0.75;
  pointer-events: none;
}

.axis-legend span:nth-child(1) {
  color: #df8b80;
}

.axis-legend span:nth-child(2) {
  color: #90cba4;
}

.axis-legend span:nth-child(3) {
  color: #8bb3dc;
}

.scene-error {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  text-align: center;
  padding: 24px;
  background: rgb(var(--layout-bg-color));
}

.scene-error p {
  max-width: 340px;
  margin: 0 0 6px;
  color: var(--text-muted);
}

.explosion-controls {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 10px 14px;
  border-top: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
}

.explosion-slider-wrap {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
  min-width: 180px;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
}

.explosion-slider-wrap label {
  color: var(--text-muted);
  flex-shrink: 0;
}

.explosion-slider-wrap output {
  width: 38px;
  text-align: right;
  color: rgb(var(--primary-color));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

input[type='range'] {
  flex: 1;
  accent-color: rgb(var(--primary-color));
  cursor: pointer;
}

.explosion-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.preset-pills {
  display: inline-flex;
  padding: 2px;
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: rgb(var(--layout-bg-color));
}

.preset-pills button {
  padding: 3px 8px;
  border: 0;
  border-radius: calc(var(--theme-radius) - 1px);
  background: transparent;
  color: var(--text-muted);
  font-size: 11px;
  cursor: pointer;
  transition: background-color 140ms ease, color 140ms ease;
}

.preset-pills button:hover {
  color: rgb(var(--base-text-color));
}

.preset-pills button.active {
  background: var(--active-color);
  color: rgb(var(--primary-color));
  font-weight: 600;
}

@container ate-inspector (max-width: 1100px) {
  .explorer-body {
    grid-template-columns: 190px minmax(0, 1fr) 216px;
  }

  .explorer-body.hide-left {
    grid-template-columns: minmax(0, 1fr) 216px;
  }

  .explorer-body.hide-right {
    grid-template-columns: 190px minmax(0, 1fr);
  }
}

@container ate-inspector (max-width: 760px) {
  .explorer-body,
  .explorer-body.hide-left,
  .explorer-body.hide-right {
    grid-template-columns: minmax(0, 1fr);
    overflow: auto;
  }

  .scene-column {
    grid-row: 1;
    min-height: 480px;
  }

  .inspector-header {
    flex-wrap: wrap;
  }

  .header-actions {
    margin-left: auto;
  }

  :deep(.module-sidebar),
  :deep(.detail-sidebar) {
    max-height: 320px;
    border-top: 1px solid var(--border-color);
  }

  .header-meta,
  .preset-pills {
    display: none;
  }
}
</style>
