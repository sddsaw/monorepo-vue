export type DataPath = (string | number)[]

export interface GlobalSpecDraft {
  symbol: string
  job: string
  value: string
  comment: string
}

export interface GlobalSpecRow extends GlobalSpecDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface GlobalSpecRowSelection {
  kind: 'global-spec-row'
  entityId: string
  scrollRequest?: number
}

export type GlobalSpecIssueKind = 'empty-symbol' | 'empty-value' | 'duplicate-symbol'

export interface GlobalSpecIssue {
  id: string
  rowKey: string
  rowNumber: number
  symbol: string
  job: string
  kind: GlobalSpecIssueKind
  message: string
}
