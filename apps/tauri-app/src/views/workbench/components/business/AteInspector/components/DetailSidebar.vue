<script setup lang="ts">
import type { AssemblyInspectorModel, InstrumentCard } from '../model'
import { NButton, NTag } from 'naive-ui'
import { computed, ref } from 'vue'

const props = defineProps<{
  assembly: AssemblyInspectorModel
  selected: InstrumentCard | undefined
  placementLabel?: string
  expansion: number
  cardErrors?: ReadonlyMap<string, readonly string[]>
  assemblyErrors?: readonly string[]
}>()

const emit = defineEmits<{
  clearSelection: []
  stepCard: [delta: -1 | 1]
  selectCard: [id: string]
}>()

const copiedValue = ref<string | null>(null)

const selectedErrors = computed<readonly string[]>(() => {
  if (!props.selected)
    return []
  return props.cardErrors?.get(props.selected.id) ?? []
})

const errorCardEntries = computed(() => {
  if (!props.cardErrors?.size)
    return []
  return props.assembly.cards
    .map(card => ({ card, messages: props.cardErrors?.get(card.id) ?? [] }))
    .filter(entry => entry.messages.length > 0)
})

const resourceMetrics = computed(() => {
  const card = props.selected
  if (!card)
    return []
  const items: { label: string, value: string }[] = []
  if (card.dps !== null && card.dps !== undefined)
    items.push({ label: 'DPS', value: String(card.dps) })
  if (card.hv !== null && card.hv !== undefined)
    items.push({ label: 'HV', value: String(card.hv) })
  if (card.pmu !== null && card.pmu !== undefined)
    items.push({ label: 'PMU', value: String(card.pmu) })
  if (card.boards !== null && card.boards !== undefined)
    items.push({ label: 'Boards', value: String(card.boards) })
  if (card.isDemo && card.channels !== undefined)
    items.push({ label: '通道', value: card.channels ? String(card.channels) : '—' })
  return items
})

async function copyText(value: string) {
  if (!value || value === '—')
    return
  try {
    await navigator.clipboard.writeText(value)
    copiedValue.value = value
    setTimeout(() => {
      if (copiedValue.value === value)
        copiedValue.value = null
    }, 1600)
  }
  catch {
    window.$message?.info(`IDPROM: ${value}`)
  }
}
</script>

<template>
  <aside class="detail-sidebar" aria-label="模块详情" aria-live="polite">
    <div class="eyebrow">
      {{ selected ? 'INSTRUMENT DETAIL' : 'SYSTEM OVERVIEW' }}
    </div>

    <template v-if="selected">
      <div
        class="detail-icon"
        :class="{ 'is-filler': selected.isFiller }"
        :style="{ borderColor: selected.color }"
        aria-hidden="true"
      >
        <i /><i /><i />
      </div>

      <div class="detail-tags">
        <NTag size="small" :bordered="false">
          SUBSLOT {{ String(selected.subSlot).padStart(2, '0') }}
        </NTag>
        <NTag size="small" :type="selected.isFiller ? 'default' : 'primary'" :bordered="false">
          {{ selected.isFiller ? '空槽盲板' : '已抽出' }}
        </NTag>
        <NTag v-if="selectedErrors.length" size="small" type="error" :bordered="false">
          异常 {{ selectedErrors.length }}
        </NTag>
      </div>

      <h2>{{ selected.moduleType }}</h2>
      <p class="part-subtitle">
        {{ selected.name }}
      </p>
      <p class="detail-copy">
        {{ selected.description }}
      </p>

      <div v-if="selectedErrors.length" class="error-panel" role="alert">
        <div class="error-panel-title">
          <span>板卡异常诊断</span>
          <span class="error-count-pill">{{ selectedErrors.length }}</span>
        </div>
        <ul class="error-message-list">
          <li v-for="(msg, idx) in selectedErrors" :key="idx">
            {{ msg }}
          </li>
        </ul>
      </div>

      <div v-if="resourceMetrics.length" class="resource-grid">
        <div v-for="metric in resourceMetrics" :key="metric.label" class="resource-chip">
          <span>{{ metric.label }}</span>
          <strong>{{ metric.value }}</strong>
        </div>
      </div>

      <dl>
        <div v-if="placementLabel">
          <dt>装配位置</dt>
          <dd>{{ placementLabel }}</dd>
        </div>
        <div>
          <dt>模块分类</dt>
          <dd>{{ selected.kind }}</dd>
        </div>
        <div v-if="selected.version">
          <dt>硬件版本</dt>
          <dd class="mono">
            {{ selected.version }}
          </dd>
        </div>
        <div v-if="selected.idprom">
          <dt>IDPROM</dt>
          <dd>
            <button
              type="button"
              class="copy-btn mono"
              :title="copiedValue === selected.idprom ? '已复制' : '点击复制 IDPROM'"
              @click="copyText(selected.idprom!)"
            >
              {{ copiedValue === selected.idprom ? '已复制 ✓' : selected.idprom }}
            </button>
          </dd>
        </div>
        <div>
          <dt>信号功能</dt>
          <dd>{{ selected.signal }}</dd>
        </div>
      </dl>

      <div class="detail-actions">
        <NButton size="small" secondary title="上一槽位 (↑)" @click="emit('stepCard', -1)">
          上一槽
        </NButton>
        <NButton size="small" type="primary" ghost @click="emit('clearSelection')">
          放回板卡
        </NButton>
        <NButton size="small" secondary title="下一槽位 (↓)" @click="emit('stepCard', 1)">
          下一槽
        </NButton>
      </div>
    </template>

    <template v-else>
      <div class="overview-emblem" aria-hidden="true">
        <strong>{{ assembly.tester }}</strong>
        <span>{{ assembly.title }}</span>
      </div>

      <h2>{{ assembly.title }}</h2>
      <p class="part-subtitle">
        {{ assembly.isDemo ? '模块化测试头概念模型' : 'SiteAssembly 硬件总成视图' }}
      </p>
      <p class="detail-copy">
        点击测试头外壳展开内部结构，或直接从左侧选择任意子槽位抽出板卡查看硬件参数。
      </p>

      <div v-if="assemblyErrors?.length || errorCardEntries.length" class="error-panel" role="alert">
        <div class="error-panel-title">
          <span>异常板卡定位</span>
          <span class="error-count-pill">
            {{ (assemblyErrors?.length ?? 0) + errorCardEntries.reduce((sum, item) => sum + item.messages.length, 0) }}
          </span>
        </div>
        <ul v-if="assemblyErrors?.length" class="error-message-list">
          <li v-for="(msg, idx) in assemblyErrors" :key="`asm-${idx}`">
            {{ msg }}
          </li>
        </ul>
        <div v-if="errorCardEntries.length" class="error-card-links">
          <button
            v-for="entry in errorCardEntries"
            :key="entry.card.id"
            type="button"
            class="error-card-link"
            @click="emit('selectCard', entry.card.id)"
          >
            <span class="error-card-link-head">
              <strong>SUBSLOT {{ String(entry.card.subSlot).padStart(2, '0') }} · {{ entry.card.moduleType }}</strong>
              <span class="error-count-pill">{{ entry.messages.length }}</span>
            </span>
            <small>{{ entry.messages[0] }}</small>
          </button>
        </div>
      </div>

      <dl>
        <div>
          <dt>测试平台</dt>
          <dd class="mono">
            {{ assembly.tester }}
          </dd>
        </div>
        <div v-if="assembly.slot !== null">
          <dt>主槽位号</dt>
          <dd class="mono">
            Slot {{ assembly.slot }}
          </dd>
        </div>
        <div>
          <dt>子槽位装配</dt>
          <dd class="mono">
            {{ assembly.populatedCount }} / {{ assembly.subslotCount }}
          </dd>
        </div>
        <div v-if="assembly.idprom !== '—'">
          <dt>IDPROM</dt>
          <dd>
            <button
              type="button"
              class="copy-btn mono"
              :title="copiedValue === assembly.idprom ? '已复制' : '点击复制 IDPROM'"
              @click="copyText(assembly.idprom)"
            >
              {{ copiedValue === assembly.idprom ? '已复制 ✓' : assembly.idprom }}
            </button>
          </dd>
        </div>
        <div>
          <dt>模型状态</dt>
          <dd>{{ expansion ? `已分解 (${expansion}%)` : '已装配' }}</dd>
        </div>
      </dl>

      <div v-if="assembly.dimm" class="dimm-card">
        <div class="dimm-title">
          <span>DIMM 存储配置</span>
          <span v-if="assembly.dimm.notes" class="dimm-note">{{ assembly.dimm.notes }}</span>
        </div>
        <div class="dimm-rows">
          <div>
            <span>DIMM 1</span>
            <strong class="mono">
              {{ assembly.dimm.dimm1Type ? `${assembly.dimm.dimm1Type} × ${assembly.dimm.dimm1Count ?? 0}` : '未装配' }}
            </strong>
          </div>
          <div>
            <span>DIMM 2</span>
            <strong class="mono">
              {{ assembly.dimm.dimm2Type ? `${assembly.dimm.dimm2Type} × ${assembly.dimm.dimm2Count ?? 0}` : '未装配' }}
            </strong>
          </div>
        </div>
      </div>

      <div class="shortcut-list">
        <div class="shortcut-title">
          快捷操作
        </div>
        <div class="shortcut-grid">
          <span><kbd>Space</kbd> 展开/收起</span>
          <span><kbd>X</kbd> 透视外壳</span>
          <span><kbd>1-4</kbd> 切换视角</span>
          <span><kbd>↑↓</kbd> 切换板卡</span>
          <span><kbd>R</kbd> 全部复原</span>
          <span><kbd>Esc</kbd> 放回板卡</span>
        </div>
      </div>
    </template>

    <div class="model-disclaimer">
      三维几何为工业结构示意；槽位、模块与 IDPROM 数据同步自当前工程配置。
    </div>
  </aside>
</template>

<style scoped>
.detail-sidebar {
  display: flex;
  flex-direction: column;
  padding: 16px 16px;
  overflow: auto;
  min-height: 0;
  border-left: 1px solid var(--border-color);
  background: rgb(var(--container-bg-color));
}

.eyebrow {
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  letter-spacing: 0.13em;
  color: var(--text-muted);
  font-weight: 600;
}

.detail-tags {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

h2 {
  margin: 10px 0 2px;
  font-size: max(14px, calc(var(--app-font-size, 14px) * 18 / 14));
  font-weight: 600;
}

.part-subtitle {
  margin: 0;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  color: var(--text-muted);
}

.detail-copy {
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  line-height: 1.75;
  color: var(--text-muted);
  margin: 12px 0;
}

.resource-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin-bottom: 12px;
}

.resource-chip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 8px;
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: rgb(var(--layout-bg-color));
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
}

.resource-chip span {
  color: var(--text-muted);
}

.resource-chip strong {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: rgb(var(--primary-color));
}

dl {
  padding: 8px 0;
  margin: 0 0 14px;
  border-top: 1px solid var(--border-color);
  border-bottom: 1px solid var(--border-color);
}

dl > div {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 8px;
  padding: 6px 0;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
}

dt {
  color: var(--text-muted);
  flex-shrink: 0;
}

dd {
  margin: 0;
  text-align: right;
  overflow-wrap: anywhere;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-variant-numeric: tabular-nums;
}

.copy-btn {
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  text-align: right;
  cursor: pointer;
  text-decoration: underline dotted var(--border-color);
  text-underline-offset: 3px;
}

.copy-btn:hover {
  color: rgb(var(--primary-color));
}

.detail-actions {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  gap: 6px;
}

.overview-emblem {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 76px;
  margin-top: 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: rgb(var(--layout-bg-color));
}

.overview-emblem strong {
  color: rgb(var(--primary-color));
  font-size: max(16px, calc(var(--app-font-size, 14px) * 20 / 14));
  letter-spacing: 0.08em;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.overview-emblem span {
  font-size: 10px;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text-muted);
  letter-spacing: 0.08em;
}

.detail-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 72px;
  height: 92px;
  margin: 14px auto;
  border: 2px solid;
  border-radius: 3px;
  background: rgb(var(--layout-bg-color));
  transform: skewY(-6deg);
}

.detail-icon.is-filler {
  border-style: dashed;
  opacity: 0.7;
}

.detail-icon i {
  width: 10px;
  height: 44px;
  border: 1px solid var(--border-color);
  background: var(--hover-color);
}

.dimm-card {
  padding: 10px;
  margin-bottom: 12px;
  border: 1px solid var(--border-color);
  border-radius: var(--theme-radius);
  background: rgb(var(--layout-bg-color));
}

.dimm-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin-bottom: 8px;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
  font-weight: 600;
}

.dimm-note {
  padding: 1px 6px;
  border-radius: var(--theme-radius);
  background: var(--active-color);
  color: rgb(var(--primary-color));
  font-size: 10px;
}

.dimm-rows {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
}

.dimm-rows > div {
  display: flex;
  justify-content: space-between;
  color: var(--text-muted);
}

.dimm-rows strong {
  color: rgb(var(--base-text-color));
  font-weight: 500;
}

.shortcut-list {
  margin-top: 2px;
}

.shortcut-title {
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
  color: var(--text-muted);
  margin-bottom: 6px;
}

.shortcut-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color: var(--text-muted);
}

kbd {
  display: inline-block;
  padding: 1px 4px;
  margin-right: 3px;
  border: 1px solid var(--border-color);
  border-radius: 3px;
  background: rgb(var(--layout-bg-color));
  color: rgb(var(--base-text-color));
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10px;
}

.model-disclaimer {
  margin-top: auto;
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
  font-size: max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  line-height: 1.6;
  color: var(--text-muted);
}

.error-panel {
  margin-bottom: 14px;
  padding: 10px 12px;
  border-radius: var(--theme-radius);
  border: 1px solid rgba(239, 68, 68, 0.35);
  background: rgba(239, 68, 68, 0.08);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.error-panel-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  font-weight: 600;
  color: #ef4444;
}

.error-count-pill {
  min-width: 18px;
  height: 18px;
  padding: 0 6px;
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
}

.error-message-list {
  margin: 0;
  padding-left: 16px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  line-height: 1.5;
  color: rgb(var(--base-text-color));
}

.error-card-links {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.error-card-link {
  width: 100%;
  padding: 7px 9px;
  border-radius: var(--theme-radius);
  border: 1px solid rgba(239, 68, 68, 0.25);
  background: rgb(var(--container-bg-color));
  color: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 3px;
  transition: border-color 140ms ease, background-color 140ms ease;
}

.error-card-link:hover {
  border-color: rgba(239, 68, 68, 0.55);
  background: rgba(239, 68, 68, 0.06);
}

.error-card-link-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
}

.error-card-link small {
  color: var(--text-muted);
  font-size: max(10px, calc(var(--app-font-size, 14px) * 11 / 14));
  line-height: 1.4;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
</style>
