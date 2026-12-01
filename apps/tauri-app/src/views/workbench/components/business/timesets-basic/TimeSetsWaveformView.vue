<script setup lang="ts">
import type { BusinessRuntimeContext } from '../../../config/business/types'
import type { TimeSetsRowSelection } from './timesets.types'
import { SvgIcon } from '@sa/components'
import { NEmpty } from 'naive-ui'

defineOptions({ name: 'TimeSetsWaveformView' })

defineProps<{
  runtime?: BusinessRuntimeContext
  revision?: number
  data?: Record<string, unknown>
  dataPath?: (string | number)[]
  viewMode?: string
  selection?: TimeSetsRowSelection | null
  setSelection?: (next: TimeSetsRowSelection | null) => void
}>()
</script>

<template>
  <section class="timesets-waveform-view h-full min-h-0 min-w-0 flex flex-col items-center justify-center p-24px text-base-text" aria-label="TimeSets Waveform View">
    <NEmpty description="时序视图组件已创建，内部暂未实现" size="medium">
      <template #icon>
        <SvgIcon icon="ri:pulse-line" class="text-primary text-ui-32" />
      </template>
    </NEmpty>
  </section>
</template>
