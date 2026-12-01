import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'
import { bindBusinessComponent, defineBusinessConfig } from './types'

const PpmuCircuitView = loadBusinessComponent(() => import('@/views/workbench/components/business/ppmu/index.vue'))

type PpmuData = Record<string, unknown>
const bindPpmu = bindBusinessComponent<PpmuData>()

export const PPMU_CONFIGS = {
  PpmuView: defineBusinessConfig<PpmuData>()({
    main: {
      ...bindPpmu(PpmuCircuitView),
    },
    inspectorTabs: [],
  }),
} satisfies Record<string, BusinessViewConfig<PpmuData>>
