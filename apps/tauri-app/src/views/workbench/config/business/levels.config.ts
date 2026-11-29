import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'

const SpecTableEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/levels/SpecTableEditor.vue'))

export const LEVELS_CONFIGS = {
  SpecTable: {
    main: { component: SpecTableEditor },
  },
} satisfies Record<string, BusinessViewConfig>
