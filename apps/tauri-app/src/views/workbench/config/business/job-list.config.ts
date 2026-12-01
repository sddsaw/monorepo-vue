import type { JobListSelection } from '../../components/business/job-list/job-list.types'
import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const JobListGraphView = loadBusinessComponent(() => import('@/views/workbench/components/business/job-list/index.vue'))
const JobListInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/job-list/JobListInspector.vue'))

type JobListData = Record<string, unknown>
const bindJobList = bindBusinessComponent<JobListData, JobListSelection>()

export const JOB_LIST_CONFIGS = {
  JobListGraph: defineBusinessConfig<JobListData, JobListSelection>()({
    main: {
      ...bindJobList(JobListGraphView),
      defaultMode: 'graph',
      modes: [
        { key: 'graph', label: '依赖图', icon: 'ri:node-tree' },
      ],
    },
    inspectorTabs: [
      {
        id: 'inspector',
        label: 'Inspector',
        icon: 'lucide:sliders-horizontal',
        ...bindJobList(JobListInspector, {
          resolveProps: ctx => ({ rowSelection: ctx.selection }),
        }),
      },
      {
        id: 'help',
        label: 'Help',
        icon: 'lucide:book-open',
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<JobListData, JobListSelection>>
