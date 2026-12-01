export type DataPath = (string | number)[]

export interface PatternSetDraft {
  patternSet: string
  filePath: string
  comment: string
}

export interface PatternSetRow extends PatternSetDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface PatternSetRowSelection {
  kind: 'pattern-set-row'
  entityId: string
  scrollRequest?: number
}

export type PatternSetIssueKind = 'empty-pattern-set' | 'empty-file-path' | 'duplicate-pattern-set'

export interface PatternSetIssue {
  id: string
  rowKey: string
  rowNumber: number
  patternSet: string
  filePath: string
  kind: PatternSetIssueKind
  message: string
}
