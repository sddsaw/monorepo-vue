import type { BusinessViewConfig } from './types'
import { loadBusinessComponent } from './asyncComponent'

const ProjectDefinitionView = loadBusinessComponent(() => import('@/views/workbench/components/business/project/ProjectDefinitionView.vue'))
const ProjectHardwareView = loadBusinessComponent(() => import('@/views/workbench/components/business/project/ProjectHardwareView.vue'))
const ProjectDataView = loadBusinessComponent(() => import('@/views/workbench/components/business/project/ProjectDataView.vue'))
const AteInspector = loadBusinessComponent(() => import('@/views/workbench/components/business/AteInspector/index.vue'))

export const PROJECT_CONFIGS = {
  ProjectDefinition: {
    main: { component: ProjectDefinitionView },
  },
  ProjectHardware: {
    main: { component: ProjectHardwareView },
  },
  ProjectData: {
    main: { component: ProjectDataView },
  },
  AteInspector: {
    main: { component: AteInspector },
  },
} satisfies Record<string, BusinessViewConfig>
