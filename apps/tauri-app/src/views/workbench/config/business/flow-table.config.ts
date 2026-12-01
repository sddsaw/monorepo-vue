import type { FlowRowSelection } from '../../components/business/flow-table/flow-table.types'
import type { BusinessViewConfig } from './types'
import { readFlowRows, validateFlowRows } from '../../components/business/flow-table/flow-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const FlowTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/flow-table/index.vue'))
const FlowRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/flow-table/FlowRowInspector.vue'))
const FlowIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/flow-table/FlowIssuesPanel.vue'))

type FlowTableData = Record<string, unknown>
const bindFlow = bindBusinessComponent<FlowTableData, FlowRowSelection>()

export const FLOW_TABLE_CONFIGS = {
  FlowTable: defineBusinessConfig<FlowTableData, FlowRowSelection>()({
    main: {
      ...bindFlow(FlowTableEditor),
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
        ...bindFlow(FlowRowInspector, {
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
        badge: ctx => validateFlowRows(readFlowRows(ctx.data, ctx.dataPath)).length,
        ...bindFlow(FlowIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<FlowTableData, FlowRowSelection>>
