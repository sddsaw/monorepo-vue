export type DataPath = (string | number)[]

export interface FlowDraft {
  label: string
  enable: string
  opcode: string
  parameter: string
  tName: string
  tNum: string
  binPass: string
  binFail: string
  sortPass: string
  sortFail: string
  result: string
  actionPass: string
  actionFail: string
  state: string
  groupSpecifier: string
  groupSense: string
  groupCondition: string
  groupName: string
  deviceSense: string
  deviceCondition: string
  deviceName: string
  debugAssume: string
  debugSites: string
  comment: string
}

export interface FlowRow extends FlowDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface FlowRowSelection {
  kind: 'flow-row'
  entityId: string
  scrollRequest?: number
}

export type FlowIssueKind = 'empty-opcode' | 'duplicate-label'

export interface FlowIssue {
  id: string
  rowKey: string
  rowNumber: number
  label: string
  opcode: string
  kind: FlowIssueKind
  message: string
}
