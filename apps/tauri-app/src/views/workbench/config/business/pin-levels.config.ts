import type { PinLevelsRowSelection } from '../../components/business/pin-levels/pin-levels.types'
import type { BusinessViewConfig } from './types'
import { readPinLevelsRows, validatePinLevelsRows } from '../../components/business/pin-levels/pin-levels-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const PinLevelsTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-levels/index.vue'))
const PinLevelsRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-levels/PinLevelsRowInspector.vue'))
const PinLevelsIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-levels/PinLevelsIssuesPanel.vue'))

type PinLevelsData = Record<string, unknown>
const bindPinLevels = bindBusinessComponent<PinLevelsData, PinLevelsRowSelection>()

export const PIN_LEVELS_CONFIGS = {
  PinLevelsTable: defineBusinessConfig<PinLevelsData, PinLevelsRowSelection>()({
    main: {
      ...bindPinLevels(PinLevelsTableEditor),
      defaultMode: 'table',
      modes: [
        { key: 'table', label: '表格', icon: 'ri:table-line' },
      ],
    },
    inspectorTabs: [
      {
        id: 'inspector',
        label: 'Inspector',
        icon: 'lucide:sliders-horizontal',
        ...bindPinLevels(PinLevelsRowInspector, {
          resolveProps: ctx => ({ rowSelection: ctx.selection }),
        }),
      },
      {
        id: 'help',
        label: 'Help',
        icon: 'lucide:book-open',
      },
      {
        id: 'issues',
        label: 'Issues',
        icon: 'lucide:triangle-alert',
        badge: ctx => validatePinLevelsRows(readPinLevelsRows(ctx.data, ctx.dataPath)).length,
        ...bindPinLevels(PinLevelsIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<PinLevelsData, PinLevelsRowSelection>>
