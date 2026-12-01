export type DataPath = (string | number)[]
export type PinKind = 'individualPins' | 'pinGroups'
export interface PinDraft {
  groupName: string
  pinName: string
  type: string
  comment: string
}
export interface PinRow extends PinDraft {
  key: string
  number: number
  path: DataPath
  mapKey?: string
  cells: Record<string, unknown>
}
export interface PinRowSelection {
  kind: 'pin-row'
  entityId: string
  scrollRequest?: number
}

export type PinIssueScope = 'individualPins' | 'pinGroups' | 'other'
export type PinIssueKind = 'empty-pin-name' | 'duplicate-pin-name'

export interface PinIssue {
  id: string
  rowKey: string
  rowNumber: number
  pinName: string
  groupName: string
  scope: PinIssueScope
  kind: PinIssueKind
  message: string
}
