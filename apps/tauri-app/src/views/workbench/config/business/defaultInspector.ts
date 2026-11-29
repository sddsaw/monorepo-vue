import type { InspectorTabConfig } from './types'

/**
 * 未配置 inspectorTabs 时默认展示的 3 个右侧辅助栏页签
 */
export const DEFAULT_INSPECTOR_TABS: InspectorTabConfig[] = [
  { id: 'inspector', label: 'Inspector', icon: 'lucide:sliders-horizontal' },
  { id: 'help', label: 'Help', icon: 'lucide:book-open' },
  { id: 'issues', label: 'Issues', icon: 'lucide:triangle-alert' },
]
