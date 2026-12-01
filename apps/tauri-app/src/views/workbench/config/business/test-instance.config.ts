import type { TestInstanceRowSelection } from '../../components/business/test-instance/test-instance.types'
import type { BusinessViewConfig } from './types'
import { readTestInstanceRows, validateTestInstanceRows } from '../../components/business/test-instance/test-instance-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const TestInstanceTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/test-instance/index.vue'))
const TestInstanceRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/test-instance/TestInstanceRowInspector.vue'))
const TestInstanceIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/test-instance/TestInstanceIssuesPanel.vue'))

type TestInstanceData = Record<string, unknown>
const bindTestInstance = bindBusinessComponent<TestInstanceData, TestInstanceRowSelection>()

export const TEST_INSTANCE_CONFIGS = {
  TestInstanceTable: defineBusinessConfig<TestInstanceData, TestInstanceRowSelection>()({
    main: {
      ...bindTestInstance(TestInstanceTableEditor),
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
        ...bindTestInstance(TestInstanceRowInspector, {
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
        badge: ctx => validateTestInstanceRows(readTestInstanceRows(ctx.data, ctx.dataPath)).length,
        ...bindTestInstance(TestInstanceIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<TestInstanceData, TestInstanceRowSelection>>
