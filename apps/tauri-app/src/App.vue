<script setup lang="ts">
import type { WatermarkProps } from 'naive-ui'
import { darkTheme, NConfigProvider, NGlobalStyle } from 'naive-ui'
import { computed } from 'vue'
import ProjectLoadFeedback from '@/views/project/components/ProjectLoadFeedback.vue'
import { naiveDateLocales, naiveLocales } from './locales'
import { useAppEventListener } from './services/events'
import { useAppStore } from './store/modules/app'
import { useThemeStore } from './store/modules/theme'

defineOptions({
  name: 'App',
})

const appStore = useAppStore()
const themeStore = useThemeStore()
useAppEventListener('open-settings', () => {
  appStore.openThemeDrawer()
})

const naiveDarkTheme = computed(() => (themeStore.darkMode ? darkTheme : undefined))

const naiveLocale = computed(() => {
  return naiveLocales[appStore.locale]
})

const naiveDateLocale = computed(() => {
  return naiveDateLocales[appStore.locale]
})

const watermarkProps = computed<WatermarkProps>(() => {
  return {
    content: themeStore.watermarkContent,
    fontFamily: 'system-ui, sans-serif',
    cross: true,
    fullscreen: true,
    fontSize: 16,
    lineHeight: 16,
    width: 384,
    height: 384,
    xOffset: 12,
    yOffset: 60,
    rotate: -15,
    zIndex: 9999,
  }
})
</script>

<template>
  <NConfigProvider
    :theme="naiveDarkTheme"
    :theme-overrides="themeStore.naiveTheme"
    :locale="naiveLocale"
    :date-locale="naiveDateLocale"
    class="h-full"
  >
    <NGlobalStyle />
    <AppProvider>
      <RouterView class="bg-layout" />
      <ProjectLoadFeedback />
      <NWatermark v-if="themeStore.watermark.visible" v-bind="watermarkProps" />
    </AppProvider>
  </NConfigProvider>
</template>

<style scoped></style>
