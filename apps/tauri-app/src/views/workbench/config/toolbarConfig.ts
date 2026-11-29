import type { ToolbarGroup } from '../components/basic/WindowTitleBar/types'
import { $t } from '@/locales'
import { useTpStore } from '@/store/modules/tp'

/**
 * 获取顶部第二行快捷工具栏配置（全量使用 $t 国际化驱动）
 */
export function getToolbarGroups(): ToolbarGroup[] {
  const tpStore = useTpStore()

  return [
    // 1. 工程文件组
    {
      key: 'project',
      items: [
        {
          key: 'import',
          icon: 'ri:download-line',
          tooltip: $t('workbench.toolbar.importTp'),
        },
        {
          key: 'open',
          icon: 'ri:folder-open-line',
          tooltip: $t('workbench.toolbar.openProject'),
          onClick: () => tpStore.chooseAndOpenFile(),
        },
        {
          key: 'save',
          icon: 'ri:save-line',
          tooltip: tpStore.isDirty
            ? $t('workbench.toolbar.saveProjectDirty')
            : $t('workbench.toolbar.saveProject'),
          class: tpStore.isDirty ? 'text-warning hover:text-warning-400 hover:!bg-warning/15' : undefined,
          onClick: () => tpStore.saveFile(),
        },
      ],
    },

    // 3. 执行与调试控制核心组 (以微卡片胶囊包裹高亮)
    {
      key: 'execution',
      isCluster: true,
      items: [
        {
          key: 'run',
          icon: 'ri:play-circle-line',
          tooltip: $t('workbench.toolbar.run'),
          class: 'text-success hover:text-success-400 hover:!bg-success/20 active:!bg-success/30',
          onClick: () => tpStore.runValidation(),
        },
      ],
    },
    // 4. 分析与 DRC 规则校验组
    {
      key: 'analysis',
      items: [
        {
          key: 'validate',
          icon: 'ri:file-settings-line',
          tooltip: $t('workbench.toolbar.drc'),
          onClick: () => tpStore.runValidation(),
        },
      ],
    },
  ]
}
