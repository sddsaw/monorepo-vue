import type { PinRowSelection } from '../../components/business/pin-map/pin-table.types'
import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const PinTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-map/PinTableEditor.vue'))
const PinRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/pin-map/PinRowInspector.vue'))

type PinMapData = Record<string, unknown>
const bindPin = bindBusinessComponent<PinMapData, PinRowSelection>()

export const PIN_MAP_CONFIGS = {
  PinTable: defineBusinessConfig<PinMapData, PinRowSelection>()({
    main: {
      ...bindPin(PinTableEditor),
      defaultMode: 'table',
      modes: [
        { key: 'table', label: '表格', icon: 'ri:table-line' },
        { key: 'list', label: '列表', icon: 'ri:list-check-2' },
      ],
    },
    inspectorTabs: [
      {
        id: 'pin-editor',
        label: '管脚编辑',
        icon: 'lucide:sliders-horizontal',
        ...bindPin(PinRowInspector, {
          visible: ctx => Boolean(ctx.selection),
          resolveProps: ctx => ({ rowSelection: ctx.selection }),
        }),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<PinMapData, PinRowSelection>>
