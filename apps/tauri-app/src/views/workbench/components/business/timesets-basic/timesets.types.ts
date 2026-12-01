export type DataPath = (string | number)[]

export interface TimeSetsDraft {
  timeSet: string
  cyclePeriod: string
  cpp: string
  pinGroup: string
  ddrSetup: string
  pinGroupSetup: string
  dataSrc: string
  fmt: string
  d0: string
  d1: string
  d2: string
  d3: string
  compareMode: string
  r0: string
  r1: string
  tsetIndex: string
  pinGroupName: string
  comment: string
}

export interface TimeSetsRow extends TimeSetsDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface TimeSetsRowSelection {
  kind: 'timesets-row'
  entityId: string
  scrollRequest?: number
}

export type TimeSetsIssueKind = 'empty-time-set' | 'empty-cycle-period' | 'empty-pin-group' | 'duplicate-timeset-pin'

export interface TimeSetsIssue {
  id: string
  rowKey: string
  rowNumber: number
  timeSet: string
  pinGroup: string
  kind: TimeSetsIssueKind
  message: string
}
