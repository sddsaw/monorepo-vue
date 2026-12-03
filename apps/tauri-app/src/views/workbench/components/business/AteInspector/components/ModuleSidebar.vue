<script setup lang="ts">
import type { CardPlacement } from '../layout'
import type { AssemblyInspectorModel, InstrumentCard } from '../model'
import { computed } from 'vue'
import { getLayoutRows } from '../layout'

const props = defineProps<{
  assembly: AssemblyInspectorModel
  placements: CardPlacement[]
  expansion: number
  selectedId: string | null
  hoveredId: string | null
  cardErrors?: ReadonlyMap<string, readonly string[]>
}>()

const emit = defineEmits<{
  toggleExpand: []
  selectCard: [id: string]
  hoverCard: [id: string | null]
}>()

const rows = computed(() => getLayoutRows(props.placements).map(row => ({
  ...row,
  cards: row.placements.map(item => ({ ...item.card, placement: item.label })),
})))

function formatSubslot(card: InstrumentCard): string {
  return String(card.subSlot).padStart(2, '0')
}

function getCardErrorCount(cardId: string): number {
  return props.cardErrors?.get(cardId)?.length ?? 0
}
</script>

<template>
  <aside class="module-sidebar" aria-label="设备模块列表">
    <div class="sidebar-heading">
      <span class="eyebrow">ASSEMBLY</span>
      <span class="module-count">
        {{ assembly.slot !== null ? `SLOT ${String(assembly.slot).padStart(2, '0')}` : 'TEST HEAD' }}
      </span>
    </div>

    <button
      type="button"
      class="assembly-button"
      :class="{ 'is-expanded': expansion > 0 }"
      :aria-expanded="expansion > 0"
      @click="emit('toggleExpand')"
      @pointerenter="emit('hoverCard', 'shell')"
      @pointerleave="emit('hoverCard', null)"
    >
      <span class="assembly-symbol" aria-hidden="true">◇</span>
      <span class="assembly-copy">
        <strong>测试头总成</strong>
        <small>{{ expansion > 0 ? `已分解 ${expansion}%` : '外壳 · 接口板 · 仪器背板' }}</small>
      </span>
      <span class="expand-pill" aria-hidden="true">{{ expansion > 0 ? '收起' : '展开' }}</span>
    </button>

    <div class="cards-heading">
      <span>仪器板卡</span>
      <span>{{ assembly.populatedCount }} / {{ assembly.subslotCount }} SLOTS</span>
    </div>

    <div class="cards-list">
      <section v-for="row in rows" :key="row.key" class="card-row" :aria-label="row.title">
        <h3 class="row-heading text-ui-12">
          <span>{{ row.title }}</span><small class="text-ui-10">{{ row.pattern }}</small>
        </h3>
        <button
          v-for="card in row.cards"
          :key="card.id"
          type="button"
          class="module-button"
          :class="{
            'is-selected': selectedId === card.id,
            'is-hovered': hoveredId === card.id && selectedId !== card.id,
            'is-filler': card.isFiller,
            'is-error': getCardErrorCount(card.id) > 0,
          }"
          :aria-pressed="selectedId === card.id"
          :aria-label="`选择 ${card.moduleType} (${card.name})，${card.placement}，SUBSLOT ${card.subSlot}${getCardErrorCount(card.id) > 0 ? `，${getCardErrorCount(card.id)} 项异常` : ''}`"
          @click="emit('selectCard', card.id)"
          @pointerenter="emit('hoverCard', card.id)"
          @pointerleave="emit('hoverCard', null)"
        >
          <span class="slot-index">{{ formatSubslot(card) }}</span>
          <span
            class="card-marker"
            :class="{ 'is-filler': card.isFiller }"
            :style="card.isFiller ? undefined : { background: card.color }"
            aria-hidden="true"
          />
          <span class="card-description">
            <span class="card-title-row">
              <strong>{{ card.moduleType }}</strong>
              <span v-if="card.version" class="card-version">{{ card.version }}</span>
            </span>
            <small :title="`${card.name} · ${card.placement}`">{{ card.placement }}</small>
          </span>
          <span
            v-if="getCardErrorCount(card.id) > 0"
            class="card-error-badge"
            :title="`${getCardErrorCount(card.id)} 项异常`"
          >
            {{ getCardErrorCount(card.id) }}
          </span>
          <span v-if="selectedId === card.id" class="selected-dot" aria-hidden="true" />
        </button>
      </section>
    </div>

    <p class="sidebar-note">
      {{ assembly.isDemo ? '当前为演示数据，未关联真实工程配置。' : `配置来源：${assembly.source}` }}
    </p>
  </aside>
</template>

<style scoped>
.module-sidebar {
  display: flex;
  flex-direction: column;
  padding: 16px 12px;
  overflow: auto;
  min-height: 0;
  border-right: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
}

.sidebar-heading,
.cards-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.eyebrow {
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  letter-spacing: 0.13em;
  color: var(--text-muted);
  font-weight: 600;
}

.module-count {
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.assembly-button {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 10px;
  margin: 10px 0 16px;
  text-align: left;
  color: inherit;
  cursor: pointer;
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: rgb(var(--layout-bg-color));
  transition: border-color 150ms ease, background-color 150ms ease;
}

.assembly-button:hover,
.assembly-button.is-expanded {
  border-color: rgb(var(--primary-color) / 0.45);
}

.assembly-copy {
  flex: 1;
  min-width: 0;
}

.assembly-copy strong,
.card-description strong {
  display: block;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assembly-copy small,
.card-description small {
  display: block;
  margin-top: 2px;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color: var(--text-muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.assembly-symbol {
  color: rgb(var(--primary-color));
  font-size: max(14px, calc(var(--app-font-size, 14px) * 20 / 14));
  line-height: 1;
}

.expand-pill {
  padding: 2px 6px;
  border-radius: var(--theme-radius);
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color: rgb(var(--primary-color));
  background: var(--active-color);
  flex-shrink: 0;
}

.cards-heading {
  font-size: max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  color: var(--text-muted);
  margin-bottom: 8px;
}

.cards-heading span:last-child {
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  letter-spacing: 0.06em;
  font-variant-numeric: tabular-nums;
}

.cards-list {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.row-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin: 10px 4px 4px;
  font-weight: 600;
}

.row-heading small {
  color: var(--text-muted);
  font-weight: 400;
}

.module-button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 48px;
  padding: 7px 8px;
  text-align: left;
  color: inherit;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: var(--theme-radius);
  background: transparent;
  transition: background-color 140ms ease, border-color 140ms ease;
}

.module-button:hover,
.module-button.is-hovered {
  background: var(--hover-color);
  border-color: var(--border-color);
}

.module-button.is-selected {
  border-color: rgb(var(--primary-color) / 0.55);
  background: var(--active-color);
}

.module-button.is-filler {
  opacity: 0.72;
}

.module-button.is-filler:hover,
.module-button.is-filler.is-selected {
  opacity: 1;
}

.slot-index {
  width: 18px;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color: var(--text-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
  flex-shrink: 0;
}

.card-marker {
  width: 3px;
  height: 24px;
  border-radius: 2px;
  flex-shrink: 0;
}

.card-marker.is-filler {
  border: 1px dashed var(--text-muted);
  background: transparent;
}

.card-description {
  flex: 1;
  min-width: 0;
}

.card-title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.card-version {
  padding: 0 4px;
  border-radius: 3px;
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  background: rgb(var(--layout-bg-color));
  border: 1px solid var(--border-color);
}

.module-button.is-error {
  border-color: rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.06);
}

.module-button.is-error.is-selected {
  border-color: rgba(239, 68, 68, 0.7);
  background: rgba(239, 68, 68, 0.12);
}

.card-error-badge {
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  font-weight: 700;
  line-height: 1;
  font-variant-numeric: tabular-nums;
  color: #fff;
  background: #dc2626;
  flex-shrink: 0;
}

.selected-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: rgb(var(--primary-color));
  flex-shrink: 0;
}

.sidebar-note {
  margin: auto 0 0;
  padding: 14px 4px 0;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
  line-height: 1.6;
  color: var(--text-muted);
  word-break: break-all;
}

button:focus-visible {
  outline: 2px solid rgb(var(--primary-color));
  outline-offset: 1px;
}
</style>
