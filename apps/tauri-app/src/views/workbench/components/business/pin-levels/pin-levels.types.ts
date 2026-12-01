export type DataPath = (string | number)[]

export interface PinLevelsDraft {
  pinGroup: string
  seq: string
  parameter: string
  value: string
  comment: string
}

export interface PinLevelsRow extends PinLevelsDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface PinLevelsRowSelection {
  kind: 'pin-levels-row'
  entityId: string
  scrollRequest?: number
}

export type PinLevelsIssueKind = 'empty-pin-group' | 'empty-parameter' | 'empty-value' | 'duplicate-param'

export interface PinLevelsIssue {
  id: string
  rowKey: string
  rowNumber: number
  pinGroup: string
  parameter: string
  kind: PinLevelsIssueKind
  message: string
}
