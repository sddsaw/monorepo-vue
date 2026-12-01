export type DataPath = (string | number)[]

export interface ChannelDraft {
  pinName: string
  packagePin: string
  type: string
  comment: string
  [siteKey: string]: string
}

export interface ChannelRow {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
  pinName: string
  packagePin: string
  type: string
  comment: string
}

export interface ChannelRowSelection {
  kind: 'channel-row'
  entityId: string
  scrollRequest?: number
}

export type ChannelIssueKind
  = | 'empty-pin-name'
    | 'duplicate-pin-name'
    | 'empty-type'
    | 'invalid-type'
    | 'empty-channel'
    | 'chinese-channel'
    | 'duplicate-channel'

export interface ChannelIssue {
  id: string
  rowKey: string
  rowNumber: number
  pinName: string
  siteKey?: string
  channel?: string
  kind: ChannelIssueKind
  message: string
}
