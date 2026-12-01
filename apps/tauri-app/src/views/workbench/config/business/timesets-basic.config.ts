import type { TimeSetsRowSelection } from '../../components/business/timesets-basic/timesets.types'
import type { BusinessViewConfig } from './types'
import { readTimeSetsRows, validateTimeSetsRows } from '../../components/business/timesets-basic/timesets-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const TimeSetsTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/timesets-basic/index.vue'))
const TimeSetsWaveformView = loadBusinessComponent(() => import('@/views/workbench/components/business/timesets-basic/TimeSetsWaveformView.vue'))
const TimeSetsRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/timesets-basic/TimeSetsRowInspector.vue'))
const TimeSetsIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/timesets-basic/TimeSetsIssuesPanel.vue'))

type TimeSetsData = Record<string, unknown>
const bindTimeSets = bindBusinessComponent<TimeSetsData, TimeSetsRowSelection>()

export const TIMESETS_BASIC_CONFIGS = {
  TimeSetsTable: defineBusinessConfig<TimeSetsData, TimeSetsRowSelection>()({
    main: {
      ...bindTimeSets(TimeSetsTableEditor),
      defaultMode: 'table',
      modes: [
        { key: 'table', label: '表格', icon: 'ri:table-line' },
        { key: 'waveform', label: '时序图', icon: 'ri:pulse-line', component: TimeSetsWaveformView },
      ],
    },
    inspectorTabs: [
      {
        id: 'inspector',
        label: 'Inspector',
        icon: 'lucide:sliders-horizontal',
        ...bindTimeSets(TimeSetsRowInspector, {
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
        badge: ctx => validateTimeSetsRows(readTimeSetsRows(ctx.data, ctx.dataPath)).length,
        ...bindTimeSets(TimeSetsIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<TimeSetsData, TimeSetsRowSelection>>
