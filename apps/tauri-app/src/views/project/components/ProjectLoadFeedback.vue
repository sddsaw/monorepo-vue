<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useTpStore } from '@/store/modules/tp'
import ProjectLoadDialog from './ProjectLoadDialog.vue'

const router = useRouter()
const tpStore = useTpStore()

async function retryOpenProject() {
  tpStore.cancelProjectLoad()
  const loaded = await tpStore.chooseAndOpenFile()
  if (loaded && router.currentRoute.value.name !== 'workbench') {
    await router.push({ name: 'workbench' })
  }
}
</script>

<template>
  <ProjectLoadDialog :state="tpStore.projectLoad" @cancel="tpStore.cancelProjectLoad" @retry="retryOpenProject" />
</template>
