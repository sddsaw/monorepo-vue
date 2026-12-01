import type { ChannelRowSelection } from '../../components/business/channel-map/channel-table.types'
import type { BusinessViewConfig } from './types'
import {
  readChannelRows,
  readSiteKeys,
  validateChannelRows,
} from '../../components/business/channel-map/channel-model'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const ChannelTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/channel-map/index.vue'))
const ChannelRowInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/channel-map/ChannelRowInspector.vue'))
const ChannelIssuesPanel = loadBusinessComponent(() => import('@/views/workbench/components/business/channel-map/ChannelIssuesPanel.vue'))

type ChannelMapData = Record<string, unknown>
const bindChannel = bindBusinessComponent<ChannelMapData, ChannelRowSelection>()

export const CHANNEL_MAP_CONFIGS = {
  ChannelTable: defineBusinessConfig<ChannelMapData, ChannelRowSelection>()({
    main: {
      ...bindChannel(ChannelTableEditor),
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
        ...bindChannel(ChannelRowInspector, {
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
        badge: (ctx) => {
          const rows = readChannelRows(ctx.data, ctx.dataPath)
          return validateChannelRows(rows, readSiteKeys(ctx.data, rows)).length
        },
        ...bindChannel(ChannelIssuesPanel),
      },
    ],
  }),
} satisfies Record<string, BusinessViewConfig<ChannelMapData, ChannelRowSelection>>
