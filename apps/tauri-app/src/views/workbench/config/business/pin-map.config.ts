import type { PinRowSelection } from '../../components/business/pin-map/pin-table.types'
import type { BusinessViewConfig } from './types'
import { readPinRows, validatePinRows } from '../../components/business/pin-map/pin-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const PinTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-map/index.vue'))
const PinRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-map/PinRowInspector.vue'))
const PinIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-map/PinIssuesPanel.vue'))

type PinMapData = Record<string, unknown>
const bindPin = bindBusinessComponent<PinMapData, PinRowSelection>()

export const PIN_MAP_CONFIGS = {
  PinTable: defineBusinessConfig<PinMapData, PinRowSelection>()({
    main: {
      ...bindPin(PinTableEditor),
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
        ...bindPin(PinRowInspector, {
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
        badge: ctx => validatePinRows(readPinRows(ctx.data, ctx.dataPath), ctx.dataPath).length,
        ...bindPin(PinIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<PinMapData, PinRowSelection>>
