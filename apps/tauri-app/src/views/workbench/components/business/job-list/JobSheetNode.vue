<script setup lang="ts">
import type { JobSheetNodeData } from './job-list.types'
import { SvgIcon } from '@sa/components'
import { Handle, Position } from '@vue-flow/core'
import { NButton, NDivider, NPopover, NTag } from 'naive-ui'
import { ref } from 'vue'

defineOptions({ name: 'JobSheetNode' })

const props = defineProps<{
  data: JobSheetNodeData
}>()

const emit = defineEmits<{
  openFile: [defPath: string]
  selectFile: [nodeId: string, filePath: string]
}>()

const popoverShow = ref(false)

function onOpenFile() {
  if (props.data.resolvedDefPath)
    emit('openFile', props.data.resolvedDefPath)
}

function chooseFile(filePath: string) {
  emit('selectFile', props.data.nodeId, filePath)
  popoverShow.value = false
}
</script>

<template>
  <div
    class="job-sheet-node w-220px select-none border rounded-[var(--theme-radius)] bg-container px-12px py-10px shadow-sm transition-colors"
    :class="data.selected
      ? 'border-primary ring-1 ring-primary/50'
      : 'border-[var(--border-color)] hover:border-primary/60'"
  >
    <Handle id="left" type="target" :position="Position.Left" class="!h-8px !w-8px !border-primary !bg-container" />
    <Handle id="right" type="source" :position="Position.Right" class="!h-8px !w-8px !border-primary !bg-container" />
    <Handle id="top-target" type="target" :position="Position.Top" class="!h-6px !w-6px !border-primary !bg-container !opacity-0" />
    <Handle id="top-source" type="source" :position="Position.Top" class="!h-6px !w-6px !border-primary !bg-container !opacity-0" />
    <Handle id="bottom-target" type="target" :position="Position.Bottom" class="!h-6px !w-6px !border-primary !bg-container !opacity-0" />
    <Handle id="bottom-source" type="source" :position="Position.Bottom" class="!h-6px !w-6px !border-primary !bg-container !opacity-0" />

    <div class="mb-6px flex items-center justify-between gap-6px">
      <div class="min-w-0 flex items-center gap-6px">
        <SvgIcon :icon="data.icon" class="shrink-0 text-primary text-ui-15" />
        <span class="truncate text-base-text font-600 text-ui-13">{{ data.title }}</span>
      </div>
      <div class="flex shrink-0 items-center gap-4px">
        <NTag v-if="data.optional" size="tiny" :bordered="false" class="!text-ui-10">
          OPT
        </NTag>
        <NButton
          v-if="data.resolvedDefPath"
          quaternary
          size="tiny"
          class="nodrag !h-20px !w-20px !p-0"
          title="打开组件页签"
          aria-label="打开组件页签"
          @click.stop="onOpenFile"
          @mousedown.stop
        >
          <template #icon>
            <SvgIcon icon="ri:external-link-line" class="text-[var(--text-muted)] text-ui-13 hover:text-primary" />
          </template>
        </NButton>
        <NPopover
          v-if="data.field"
          v-model:show="popoverShow"
          trigger="click"
          placement="bottom-end"
          :show-arrow="false"
          class="!p-0"
        >
          <template #trigger>
            <NButton
              quaternary
              size="tiny"
              class="nodrag !h-20px !w-20px !p-0"
              title="切换关联文件"
              aria-label="切换关联文件"
              @click.stop
              @mousedown.stop
            >
              <template #icon>
                <SvgIcon icon="lucide:arrow-left-right" class="text-[var(--text-muted)] text-ui-13 hover:text-primary" />
              </template>
            </NButton>
          </template>
          <div class="nodrag w-230px flex flex-col p-8px text-ui-12" @click.stop @mousedown.stop>
            <div class="mb-6px flex items-center justify-between px-4px text-[var(--text-muted)] font-600 text-ui-11">
              <span>切换 {{ data.title }} 文件</span>
            </div>
            <div v-if="!data.candidateFiles.length" class="px-6px py-8px text-center text-[var(--text-muted)] text-ui-12">
              工程中暂无可用 JSON 文件
            </div>
            <div v-else class="max-h-180px flex flex-col gap-2px overflow-y-auto">
              <button
                v-for="file in data.candidateFiles"
                :key="file.path"
                type="button"
                :disabled="!data.canEdit"
                class="w-full flex items-center justify-between gap-6px rounded-[var(--theme-radius)] px-6px py-5px text-left transition-colors hover:bg-[var(--hover-color)] disabled:opacity-50"
                :class="data.resolvedDefPath === file.path ? 'bg-primary/10 text-primary' : 'text-base-text'"
                @click="chooseFile(file.path)"
              >
                <span class="min-w-0 flex items-center gap-6px">
                  <SvgIcon
                    :icon="data.resolvedDefPath === file.path ? 'ri:check-line' : 'ri:file-code-line'"
                    class="shrink-0 text-ui-13"
                  />
                  <span class="truncate font-mono">{{ file.fileName }}</span>
                </span>
                <span class="shrink-0 text-[var(--text-muted)] font-mono text-ui-11">{{ file.recordCount }}</span>
              </button>
            </div>
            <NDivider class="!my-6px" />
            <div class="flex flex-col gap-2px">
              <NButton
                v-if="data.assignedFile"
                size="tiny"
                quaternary
                block
                class="!justify-start"
                :disabled="!data.canEdit"
                @click="chooseFile('')"
              >
                <template #icon>
                  <SvgIcon icon="ri:link-unlink-m" />
                </template>
                取消关联当前文件
              </NButton>
              <NButton size="tiny" quaternary disabled block class="!justify-start">
                <template #icon>
                  <SvgIcon icon="ri:file-add-line" />
                </template>
                新增文件（待实现）
              </NButton>
              <NButton size="tiny" quaternary disabled block class="!justify-start">
                <template #icon>
                  <SvgIcon icon="ri:checkbox-circle-line" />
                </template>
                设为 Active 文件（待实现）
              </NButton>
            </div>
          </div>
        </NPopover>
      </div>
    </div>

    <div class="mb-8px truncate text-ui-12">
      <button
        v-if="data.assignedFile && data.resolvedDefPath"
        type="button"
        class="nodrag max-w-full truncate text-left text-primary font-mono hover:underline"
        @click.stop="onOpenFile"
      >
        {{ data.assignedFile }}
      </button>
      <span v-else-if="data.assignedFile" class="text-base-text font-mono">
        {{ data.assignedFile }}
      </span>
      <span v-else class="text-[var(--text-muted)] italic">
        No file assigned
      </span>
    </div>

    <div class="flex items-center justify-between gap-8px border-t border-[var(--border-color)] pt-6px text-ui-11">
      <span class="text-[var(--text-muted)] font-mono">
        {{ data.recordCount !== null ? `${data.recordCount} records` : '—' }}
      </span>
      <span
        class="flex items-center gap-4px"
        :class="data.status === 'error' ? 'text-error' : data.status === 'ready' ? 'text-success' : 'text-[var(--text-muted)]'"
      >
        <span
          class="inline-block h-6px w-6px rounded-full"
          :class="data.status === 'unassigned'
            ? 'bg-[var(--text-muted)]/50'
            : data.status === 'error'
              ? 'bg-error'
              : data.status === 'ready'
                ? 'bg-success'
                : 'bg-info'"
        />
        <span>{{ data.statusLabel }}</span>
      </span>
    </div>
  </div>
</template>
