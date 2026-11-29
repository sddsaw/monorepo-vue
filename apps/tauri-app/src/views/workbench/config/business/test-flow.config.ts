import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'

const SuiteSummary = loadBusinessComponent(() => import('@/views/workbench/components/business/test-flow/SuiteSummary.vue'))
const ContinuityEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/test-flow/ContinuityEditor.vue'))
const IddqEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/test-flow/IddqEditor.vue'))
const PmuForceEditor = loadBusinessComponent(() => import('@/views/workbench/components/business/test-flow/PmuForceEditor.vue'))

export const TEST_FLOW_CONFIGS = {
  SuiteSummary: {
    main: { component: SuiteSummary },
  },
  Continuity: {
    main: { component: ContinuityEditor },
  },
  IDDQ: {
    main: { component: IddqEditor },
  },
  PMU_Force: {
    main: { component: PmuForceEditor },
  },
} satisfies Record<string, BusinessViewConfig>
