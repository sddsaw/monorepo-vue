import type { PatternSetRowSelection } from '../../components/business/pattern-set/pattern-set.types'
import type { BusinessViewConfig } from './types'
import { readPatternSetRows, validatePatternSetRows } from '../../components/business/pattern-set/pattern-set-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const PatternSetTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/pattern-set/index.vue'))
const PatternSetRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/pattern-set/PatternSetRowInspector.vue'))
const PatternSetIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/pattern-set/PatternSetIssuesPanel.vue'))

type PatternSetData = Record<string, unknown>
const bindPatternSet = bindBusinessComponent<PatternSetData, PatternSetRowSelection>()

export const PATTERN_SET_CONFIGS = {
  PatternSetTable: defineBusinessConfig<PatternSetData, PatternSetRowSelection>()({
    main: {
      ...bindPatternSet(PatternSetTableEditor),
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
        ...bindPatternSet(PatternSetRowInspector, {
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
        badge: ctx => validatePatternSetRows(readPatternSetRows(ctx.data, ctx.dataPath)).length,
        ...bindPatternSet(PatternSetIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<PatternSetData, PatternSetRowSelection>>
