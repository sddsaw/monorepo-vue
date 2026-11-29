<script setup lang="ts">
import type { CameraView } from './model'
import { NButton, NTag } from 'naive-ui'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useThemeStore } from '@/store/modules/theme'
import { instrumentCards } from './model'
import { createAteScene } from './scene'

const emit = defineEmits<{ close: [] }>()
const themeStore = useThemeStore()
const viewport = ref<HTMLElement>()
const expansion = ref(0)
const selectedId = ref<string | null>(null)
const rotate = ref(false)
const error = ref(false)
const view = ref<CameraView>('iso')
const selected = computed(() => instrumentCards.find(card => card.id === selectedId.value))
let scene: ReturnType<typeof createAteScene> | undefined

function syncScene() {
  scene?.update({ expansion: expansion.value / 100, selected: selectedId.value, rotate: rotate.value, dark: themeStore.darkMode })
}
function selectCard(id: string) {
  selectedId.value = selectedId.value === id ? null : id
  expansion.value = 100
}
function setView(value: CameraView) {
  view.value = value
  scene?.setView(value)
}
function reset() {
  expansion.value = 0
  selectedId.value = null
  rotate.value = false
  syncScene()
  setView('iso')
}
function toggleExpand() {
  expansion.value = expansion.value > 0 ? 0 : 100
  selectedId.value = null
}
function init() {
  if (!viewport.value)
    return
  scene?.dispose()
  scene = undefined
  error.value = false
  try {
    scene = createAteScene(viewport.value, (id) => {
      if (id === 'shell')
        toggleExpand()
      else selectCard(id)
    }, () => { error.value = true })
    syncScene()
    setView(view.value)
  }
  catch {
    error.value = true
  }
}
watch([expansion, selectedId, rotate, () => themeStore.darkMode], syncScene)
watch(expansion, (value) => {
  if (!value)
    selectedId.value = null
})
onMounted(init)
onBeforeUnmount(() => scene?.dispose())
</script>

<template>
  <section class="ate-inspector" role="dialog" aria-modal="true" aria-labelledby="ate-inspector-title">
    <header class="inspector-header">
      <div class="header-identity">
        <span class="identity-mark" aria-hidden="true">P</span>
        <div>
          <div class="eyebrow">
            PROXIMA / HARDWARE EXPLORER
          </div>
          <h1 id="ate-inspector-title">
            ATE 设备 3D
          </h1>
        </div>
        <NTag size="small" :bordered="false">
          示意模型
        </NTag>
      </div>
      <NButton aria-label="关闭设备三维浏览器" @click="emit('close')">
        关闭
      </NButton>
    </header>

    <div class="explorer-body">
      <aside class="module-sidebar" aria-label="设备模块">
        <div class="sidebar-heading">
          <span class="eyebrow">ASSEMBLY</span>
          <span class="module-count">01 / TEST HEAD</span>
        </div>
        <button type="button" class="assembly-button" :aria-expanded="expansion > 0" @click="toggleExpand">
          <span class="assembly-symbol" aria-hidden="true">◇</span>
          <span><strong>测试头总成</strong><small>外壳 · 接口板 · 仪器背板</small></span>
          <span class="expand-symbol" aria-hidden="true">{{ expansion ? '−' : '+' }}</span>
        </button>
        <div class="cards-heading">
          <span>仪器板卡</span><span>8 SLOTS</span>
        </div>
        <button
          v-for="(card, index) in instrumentCards"
          :key="card.id"
          type="button"
          class="module-button"
          :class="{ 'is-selected': selectedId === card.id }"
          :aria-pressed="selectedId === card.id"
          :aria-label="`选择 ${card.name}`"
          @click="selectCard(card.id)"
        >
          <span class="slot-index">{{ String(index + 1).padStart(2, '0') }}</span>
          <span class="card-marker" :style="{ background: card.color }" aria-hidden="true" />
          <span class="card-description"><strong>{{ card.name }}</strong><small>{{ card.id }} / {{ card.kind }}</small></span>
          <span v-if="selectedId === card.id" class="selected-dot" aria-hidden="true" />
        </button>
        <p class="sidebar-note">
          所有模块与参数均为演示数据，未连接真实测试设备。
        </p>
      </aside>

      <main class="scene-column">
        <div class="scene-toolbar">
          <div class="view-controls" aria-label="模型视角">
            <NButton size="small" :type="view === 'iso' ? 'primary' : 'default'" @click="setView('iso')">
              等轴
            </NButton>
            <NButton size="small" :type="view === 'front' ? 'primary' : 'default'" @click="setView('front')">
              正面
            </NButton>
            <NButton size="small" :type="view === 'top' ? 'primary' : 'default'" @click="setView('top')">
              俯视
            </NButton>
          </div>
          <NButton size="small" :aria-pressed="rotate" @click="rotate = !rotate">
            {{ rotate ? '停止旋转' : '自动旋转' }}
          </NButton>
        </div>
        <div class="scene-stage" :data-expanded="expansion > 0" :data-selected="selectedId || ''">
          <div ref="viewport" class="scene-viewport" />
          <div v-if="error" class="scene-error" role="alert">
            <strong>三维视图暂时无法显示</strong>
            <p>请确认浏览器或 WebView 支持 WebGL 2。仍可通过左侧列表查看模块说明。</p>
            <NButton @click="init">
              重试三维视图
            </NButton>
          </div>
          <template v-else>
            <div class="scene-caption">
              <span class="scene-indicator" />{{ selected ? `已抽出 ${selected.id}` : expansion ? 'EXPLODED VIEW / 分解视图' : 'ASSEMBLED VIEW / 装配视图' }}
            </div>
            <div class="axis-legend" aria-hidden="true">
              <span>X</span><span>Y</span><span>Z</span>
            </div>
            <div class="scene-hint">
              拖动旋转 · 滚轮缩放 · 点击箱体展开 · 点击板卡抽出
            </div>
          </template>
        </div>
        <footer class="explosion-controls">
          <div class="explosion-label">
            <label for="ate-explosion">分解程度</label><output for="ate-explosion">{{ expansion }}%</output>
          </div>
          <input
            id="ate-explosion"
            v-model.number="expansion"
            type="range"
            min="0"
            max="100"
            step="1"
            aria-label="分解程度"
          >
          <div class="explosion-actions">
            <span>{{ expansion === 0 ? '点击箱体，探索内部结构' : selected ? '再次点击板卡可放回卡槽' : '选择任一板卡，查看模块详情' }}</span>
            <NButton :disabled="error" @click="toggleExpand">
              {{ expansion ? '收起外壳' : '展开外壳' }}
            </NButton>
            <NButton quaternary @click="reset">
              全部复原
            </NButton>
          </div>
        </footer>
      </main>

      <aside class="detail-sidebar" aria-label="模块详情" aria-live="polite">
        <div class="eyebrow">
          {{ selected ? 'INSTRUMENT DETAIL' : 'SYSTEM OVERVIEW' }}
        </div>
        <template v-if="selected">
          <div class="detail-icon" :style="{ borderColor: selected.color }" aria-hidden="true">
            <i /><i /><i />
          </div>
          <NTag size="small" :bordered="false">
            SLOT {{ String(instrumentCards.indexOf(selected) + 1).padStart(2, '0') }}
          </NTag>
          <h2>{{ selected.name }}</h2>
          <p class="part-number">
            {{ selected.id }}
          </p>
          <p class="detail-copy">
            {{ selected.description }}
          </p>
          <dl>
            <div><dt>模块类型</dt><dd>{{ selected.kind }}</dd></div>
            <div><dt>示例通道数</dt><dd>{{ selected.channels || '—' }}</dd></div>
            <div><dt>状态</dt><dd>演示 · 已抽出</dd></div>
            <div><dt>信号功能</dt><dd>{{ selected.signal }}</dd></div>
          </dl>
          <NButton block @click="selectedId = null">
            放回板卡
          </NButton>
        </template>
        <template v-else>
          <div class="overview-emblem" aria-hidden="true">
            P<span>ATE</span>
          </div>
          <h2>模块化测试系统</h2>
          <p class="part-number">
            PROXIMA / CONCEPT 01
          </p>
          <p class="detail-copy">
            从整机到板卡，逐层探索测试头的结构与仪器模块。
          </p>
          <dl>
            <div><dt>仪器槽位</dt><dd>8</dd></div>
            <div><dt>模型状态</dt><dd>{{ expansion ? '已分解' : '已装配' }}</dd></div>
            <div><dt>交互方式</dt><dd>旋转 / 分解 / 抽卡</dd></div>
          </dl>
          <ol class="workflow">
            <li>点击测试头，展开外壳</li><li>选择板卡，抽出查看</li><li>调整视角，观察细节</li>
          </ol>
        </template>
        <div class="model-disclaimer">
          概念结构，非厂商工程图。通道数与模块布局不代表真实硬件规格。
        </div>
      </aside>
    </div>
  </section>
</template>

<style scoped>
.ate-inspector  {
  display:flex;
  flex-direction:column;
  width:min(1500px, 96vw);
  height:min(940px, 92dvh);
  overflow:hidden;
  color:rgb(var(--base-text-color));
  background:rgb(var(--container-bg-color));
  border:1px solid var(--border-color);
  border-radius:var(--theme-radius);
  font-size:var(--app-font-size);
}

.inspector-header  {
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:16px;
  padding:18px 24px;
  border-bottom:1px solid var(--border-color);
}

.header-identity  {
  display:flex;
  align-items:center;
  gap:14px;
}

.identity-mark  {
  display:grid;
  place-items:center;
  width:40px;
  height:40px;
  color:rgb(var(--primary-color));
  background:var(--active-color);
  border:1px solid rgb(var(--primary-color) / .3);
  border-radius:8px;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 24 / 14));
  font-weight:700;
}

.eyebrow  {
  font-size:max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  letter-spacing:.13em;
  color:var(--text-muted);
  font-weight:600;
}

h1  {
  margin:3px 0 0;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 18 / 14));
  font-weight:600;
}

h2  {
  margin:14px 0 4px;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 20 / 14));
  font-weight:600;
}

.explorer-body  {
  display:grid;
  grid-template-columns:235px minmax(0, 1fr) 245px;
  flex:1;
  min-height:0;
}

.module-sidebar,.detail-sidebar  {
  padding:24px 16px;
  overflow:auto;
  min-height:0;
}

.module-sidebar  {
  border-right:1px solid var(--border-color);
}

.detail-sidebar  {
  border-left:1px solid var(--border-color);
  padding:24px 20px;
}

.sidebar-heading,.cards-heading  {
  display:flex;
  align-items:center;
  justify-content:space-between;
}

.module-count  {
  font-size:max(9px, calc(var(--app-font-size, 14px) * 9 / 14));
  color:var(--text-muted);
}

.assembly-button  {
  display:flex;
  align-items:center;
  gap:10px;
  width:100%;
  padding:14px 10px;
  margin:16px 0 24px;
  text-align:left;
  border:1px solid var(--border-color);
  border-radius:var(--theme-radius);
  background:rgb(var(--layout-bg-color));
}

.assembly-button strong,.card-description strong  {
  display:block;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  font-weight:600;
}

.assembly-button small,.card-description small  {
  display:block;
  margin-top:4px;
  font-size:max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color:var(--text-muted);
}

.assembly-symbol  {
  color:rgb(var(--primary-color));
  font-size:max(11px, calc(var(--app-font-size, 14px) * 24 / 14));
}

.expand-symbol  {
  margin-left:auto;
  color:var(--text-muted);
}

.cards-heading  {
  font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  color:var(--text-muted);
  margin-bottom:10px;
}

.cards-heading span:last-child  {
  font-size:max(9px, calc(var(--app-font-size, 14px) * 9 / 14));
  letter-spacing:.1em;
}

.module-button  {
  display:flex;
  align-items:center;
  gap:8px;
  width:100%;
  min-height:58px;
  padding:9px 8px;
  text-align:left;
  border:1px solid transparent;
  border-radius:var(--theme-radius);
  background:transparent;
  margin:3px 0;
}

.module-button:hover  {
  background:var(--hover-color);
}

.module-button.is-selected  {
  border-color:rgb(var(--primary-color) / .5);
  background:var(--active-color);
}

.slot-index  {
  font-size:max(10px, calc(var(--app-font-size, 14px) * 10 / 14));
  color:var(--text-muted);
  font-variant-numeric:tabular-nums;
}

.card-marker  {
  width:3px;
  height:26px;
  border-radius:2px;
}

.card-description  {
  flex:1;
}

.selected-dot  {
  width:5px;
  height:5px;
  border-radius:50%;
  background:rgb(var(--primary-color));
}

.sidebar-note,.model-disclaimer  {
  font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  line-height:1.7;
  color:var(--text-muted);
}

.sidebar-note  {
  padding:18px 6px 0;
}

.scene-column  {
  display:flex;
  flex-direction:column;
  min-width:0;
  min-height:0;
  background:rgb(var(--layout-bg-color));
}

.scene-toolbar  {
  display:flex;
  justify-content:space-between;
  gap:12px;
  padding:14px 16px;
  border-bottom:1px solid var(--border-color);
}

.view-controls  {
  display:flex;
  gap:6px;
}

.scene-stage  {
  position:relative;
  flex:1;
  min-height:260px;
  overflow:hidden;
}

.scene-viewport  {
  position:absolute;
  inset:0;
}

.scene-viewport :deep(canvas)  {
  display:block;
  width:100%;
  height:100%;
}

.scene-caption  {
  position:absolute;
  left:18px;
  top:18px;
  display:flex;
  align-items:center;
  gap:8px;
  font:10px monospace;
  color:var(--text-muted);
  letter-spacing:.03em;
  pointer-events:none;
}

.scene-indicator  {
  width:5px;
  height:5px;
  background:rgb(var(--primary-color));
  border-radius:50%;
}

.scene-hint  {
  position:absolute;
  bottom:16px;
  left:16px;
  right:16px;
  text-align:center;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  color:var(--text-muted);
  pointer-events:none;
}

.axis-legend  {
  position:absolute;
  right:20px;
  bottom:45px;
  display:flex;
  gap:8px;
  font:10px monospace;
  opacity:.7;
}

.axis-legend span:nth-child(1)  {
  color:#df8b80;
}

.axis-legend span:nth-child(2)  {
  color:#90cba4;
}

.axis-legend span:nth-child(3)  {
  color:#8bb3dc;
}

.scene-error  {
  position:absolute;
  inset:0;
  display:flex;
  flex-direction:column;
  align-items:center;
  justify-content:center;
  text-align:center;
  padding:30px;
  background:rgb(var(--layout-bg-color));
}

.scene-error p  {
  max-width:340px;
  color:var(--text-muted);
}

.explosion-controls  {
  padding:16px 20px;
  border-top:1px solid var(--border-color);
  background:rgb(var(--container-bg-color));
}

.explosion-label  {
  display:flex;
  justify-content:space-between;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
}

.explosion-label output  {
  color:rgb(var(--primary-color));
  font-variant-numeric:tabular-nums;
}

input[type='range']  {
  width:100%;
  margin:14px 0;
  accent-color:rgb(var(--primary-color));
  cursor:pointer;
}

.explosion-actions  {
  display:flex;
  align-items:center;
  gap:8px;
}

.explosion-actions>span  {
  flex:1;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  color:var(--text-muted);
}

.part-number  {
  font:10px monospace;
  letter-spacing:.08em;
  color:var(--text-muted);
}

.detail-copy  {
  font-size:max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  line-height:1.9;
  color:var(--text-muted);
  margin:20px 0;
}

dl  {
  padding:14px 0;
  margin:0 0 20px;
  border-top:1px solid var(--border-color);
  border-bottom:1px solid var(--border-color);
}

dl>div  {
  display:flex;
  justify-content:space-between;
  gap:8px;
  padding:9px 0;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
}

dt  {
  color:var(--text-muted);
}

dd  {
  margin:0;
  text-align:right;
  overflow-wrap:anywhere;
}

.overview-emblem  {
  display:flex;
  align-items:center;
  justify-content:center;
  gap:8px;
  height:110px;
  margin-top:24px;
  border:1px solid var(--border-color);
  background:rgb(var(--layout-bg-color));
  color:rgb(var(--primary-color));
  font-size:max(11px, calc(var(--app-font-size, 14px) * 44 / 14));
  font-weight:700;
}

.overview-emblem span  {
  font:10px monospace;
  letter-spacing:.1em;
}

.detail-icon  {
  display:flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  width:85px;
  height:120px;
  margin:24px auto;
  border:2px solid;
  background:rgb(var(--layout-bg-color));
  transform:skewY(-8deg);
}

.detail-icon i  {
  width:12px;
  height:55px;
  border:1px solid var(--border-color);
  background:var(--hover-color);
}

.workflow  {
  padding-left:20px;
  font-size:max(11px, calc(var(--app-font-size, 14px) * 12 / 14));
  line-height:2.4;
  color:var(--text-muted);
}

.model-disclaimer  {
  margin-top:26px;
  padding-top:14px;
  border-top:1px solid var(--border-color);
}

button  {
  cursor:pointer;
  color:inherit;
}

button:focus-visible,input:focus-visible  {
  outline:2px solid rgb(var(--primary-color));
  outline-offset:2px;
}

@media (max-width:1100px)  {
  .explorer-body  {
    grid-template-columns:195px minmax(0,1fr) 205px;
  }

  .module-sidebar,.detail-sidebar  {
    padding:18px 12px;
  }

  .explosion-actions>span  {
    display:none;
  }

}

@media (max-width:760px)  {
  .ate-inspector  {
    height:95dvh;
    width:96vw;
  }

  .inspector-header  {
    padding:12px;
  }

  .header-identity  {
    gap:8px;
  }

  .header-identity :deep(.n-tag)  {
    display:none;
  }

  .explorer-body  {
    grid-template-columns:145px minmax(0,1fr);
    overflow:auto;
  }

  .detail-sidebar  {
    grid-column:1/-1;
    border-left:0;
    border-top:1px solid var(--border-color);
    overflow:visible;
  }

  .module-sidebar  {
    padding:14px 6px;
  }

  .scene-column  {
    min-height:460px;
  }

  .module-count,.slot-index,.sidebar-note  {
    display:none;
  }

  .card-description small  {
    font-size:max(9px, calc(var(--app-font-size, 14px) * 9 / 14));
  }

  .card-description strong  {
    font-size:max(11px, calc(var(--app-font-size, 14px) * 11 / 14));
  }

  .scene-toolbar  {
    padding:10px 8px;
    flex-wrap:wrap;
  }

  .scene-hint  {
    display:none;
  }

  .explosion-controls  {
    padding:12px;
  }

  .inspector-header h1  {
    font-size:max(11px, calc(var(--app-font-size, 14px) * 16 / 14));
  }

  .eyebrow  {
    font-size:max(9px, calc(var(--app-font-size, 14px) * 9 / 14));
  }

  .detail-sidebar .overview-emblem,.detail-sidebar .detail-icon  {
    display:none;
  }

}
</style>
