import type { ToolbarGroup } from '../components/basic/WindowTitleBar/types'
import { $t } from '@/locales'
import { useTpStore } from '@/store/modules/tp'

/**
 * 获取顶部第二行快捷工具栏配置（全量使用 $t 国际化驱动）
 */
export function getToolbarGroups(): ToolbarGroup[] {
  const tpStore = useTpStore()

  const notifyPlaceholder = (name: string) => {
    window.$message?.info(`${name} 功能占位，待接入实际业务逻辑`)
  }

  return [
    {
      key: 'main',
      items: [
        {
          key: 'load',
          icon: 'ate:toolbar-load',
          tooltip: 'Load（加载程序，占位）',
          onClick: () => notifyPlaceholder('Load'),
        },
        {
          key: 'validate',
          icon: 'lucide:clipboard-check',
          tooltip: $t('workbench.toolbar.drc'),
          onClick: () => tpStore.runValidation(),
        },
        {
          key: 'tdr',
          icon: 'ate:toolbar-tdr',
          tooltip: 'TDR',
          onClick: () => notifyPlaceholder('TDR'),
        },
        {
          key: 'run',
          icon: 'ate:toolbar-run',
          tooltip: $t('workbench.toolbar.run'),
          onClick: () => tpStore.runValidation(),
        },
        {
          key: 'vssodui',
          icon: 'ate:toolbar-vssodui',
          tooltip: 'VSSOD UI',
          onClick: () => notifyPlaceholder('VSSOD UI'),
        },
        {
          key: 'debugger',
          icon: 'ate:toolbar-debugger',
          tooltip: $t('workbench.toolbar.debug'),
          onClick: () => notifyPlaceholder('Debugger'),
        },
        {
          key: 'unload',
          icon: 'ate:toolbar-unload',
          tooltip: 'Unload（卸载程序，占位）',
          class: 'text-error hover:text-error-400 hover:!bg-error/15',
          onClick: () => notifyPlaceholder('Unload'),
        },
      ],
    },
  ]
}
