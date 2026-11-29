<script setup lang="ts">
import { computed, onMounted, onUnmounted } from 'vue'
import { useTpStore } from '@/store/modules/tp'
import { useWorkbenchLayoutStore } from '@/store/modules/workbenchLayout'
import BottomPanel from './components/basic/BottomPanel/index.vue'
import ExplorerPanel from './components/basic/ExplorerPanel/index.vue'
import InspectorPanel from './components/basic/InspectorPanel/index.vue'
import MainContent from './components/basic/MainContent/index.vue'
import WindowTitleBar from './components/basic/WindowTitleBar/index.vue'
import { getMenus } from './config/menuConfig'

defineOptions({
  name: 'WorkbenchView',
})

const tpStore = useTpStore()
const layoutStore = useWorkbenchLayoutStore()

/** 顶部窗口标题栏菜单配置（随系统语言响应式更新） */
const menus = computed(() => getMenus())

/** 全局快捷键监听 */
function handleKeyDown(e: KeyboardEvent) {
  const isCtrlOrCmd = e.ctrlKey || e.metaKey

  // Ctrl + B: 切换侧边栏
  if (isCtrlOrCmd && e.key.toLowerCase() === 'b') {
    e.preventDefault()
    layoutStore.toggleSidebar()
    return
  }

  // Ctrl + J: 切换底部面板
  if (isCtrlOrCmd && e.key.toLowerCase() === 'j') {
    e.preventDefault()
    layoutStore.toggleBottomPanel()
    return
  }

  // Ctrl + S: 保存文件
  if (isCtrlOrCmd && e.key.toLowerCase() === 's') {
    e.preventDefault()
    tpStore.saveFile()
    return
  }

  // Ctrl + O: 打开文件
  if (isCtrlOrCmd && e.key.toLowerCase() === 'o') {
    e.preventDefault()
    tpStore.chooseAndOpenFile()
    return
  }

  // F11: 全屏切换
  if (e.key === 'F11') {
    e.preventDefault()
    layoutStore.toggleFullscreen()
    return
  }

  // Ctrl + = / Ctrl + +: 放大 (Zoom In)
  if (isCtrlOrCmd && (e.key === '=' || e.key === '+')) {
    e.preventDefault()
    layoutStore.zoomIn()
    return
  }

  // Ctrl + -: 缩小 (Zoom Out)
  if (isCtrlOrCmd && (e.key === '-' || e.key === '_')) {
    e.preventDefault()
    layoutStore.zoomOut()
    return
  }

  // Ctrl + 0: 重置缩放 (Reset Zoom)
  if (isCtrlOrCmd && e.key === '0') {
    e.preventDefault()
    layoutStore.resetZoom()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<template>
  <div class="workbench-shell flex flex-col select-none overflow-hidden bg-layout text-base-text font-sans">
    <!-- 1. 顶部标题栏 -->
    <WindowTitleBar :menus="menus" class="shrink-0" />

    <!-- 2. 中间主工作区 -->
    <div class="relative m-4px flex flex-1 overflow-hidden rounded-md">
      <!-- 左侧工程资源管理器面板 (资源管理器树) -->
      <ExplorerPanel />

      <!-- 主编辑区与底部面板区 -->
      <main class="min-w-0 flex flex-col flex-1 overflow-hidden">
        <MainContent />

        <!-- 底部面板 (支持 Ctrl+J 切换显隐) -->
        <BottomPanel class="shrink-0" />
      </main>

      <!-- 右侧检查器辅助面板 (Inspector / Help / Issues) -->
      <InspectorPanel class="shrink-0" />
    </div>
  </div>
</template>
