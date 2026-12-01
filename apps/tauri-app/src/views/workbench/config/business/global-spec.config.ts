import type { GlobalSpecRowSelection } from '../../components/business/global-spec/global-spec.types'
import type { BusinessViewConfig } from './types'
import { readGlobalSpecRows, validateGlobalSpecRows } from '../../components/business/global-spec/global-spec-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const GlobalSpecTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/global-spec/index.vue'))
const GlobalSpecRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/global-spec/GlobalSpecRowInspector.vue'))
const GlobalSpecIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/global-spec/GlobalSpecIssuesPanel.vue'))

type GlobalSpecData = Record<string, unknown>
const bindGlobalSpec = bindBusinessComponent<GlobalSpecData, GlobalSpecRowSelection>()

export const GLOBAL_SPEC_CONFIGS = {
  GlobalSpecTable: defineBusinessConfig<GlobalSpecData, GlobalSpecRowSelection>()({
    main: {
      ...bindGlobalSpec(GlobalSpecTableEditor),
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
        ...bindGlobalSpec(GlobalSpecRowInspector, {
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
        badge: ctx => validateGlobalSpecRows(readGlobalSpecRows(ctx.data, ctx.dataPath)).length,
        ...bindGlobalSpec(GlobalSpecIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<GlobalSpecData, GlobalSpecRowSelection>>
