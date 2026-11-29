<script setup lang="ts">
import type { BusinessMainConfig, BusinessRuntimeContext, InspectorTabConfig, ViewModeOption } from '../../config/business/types'
import { computed } from 'vue'
import { evaluateBusiness, resolveBusinessProps } from '../../config/business/runtime'

const props = defineProps<{ entry: BusinessMainConfig | InspectorTabConfig, runtime: BusinessRuntimeContext, mode?: ViewModeOption }>()
const bindings = computed(() => {
  const result = evaluateBusiness(props.runtime, 'resolveProps', () => resolveBusinessProps(props.entry, props.runtime, props.mode?.props))
  if (result.error)
    throw new Error(result.error)
  return result.value
})
</script>

<template>
  <component :is="mode?.component ?? entry.component" v-bind="bindings" />
</template>
