export type DataPath = (string | number)[]

export interface TestInstanceDraft {
  testName: string
  type: string
  name: string
  dcSpecsCategory: string
  dcSpecsSelector: string
  acSpecsCategory: string
  acSpecsSelector: string
  timeSets: string
  pinLevels: string
  mixedSignalTiming: string
  overlay: string
  arguments: string
  comment: string
}

export interface TestInstanceRow extends TestInstanceDraft {
  key: string
  number: number
  path: DataPath
  cells: Record<string, unknown>
}

export interface TestInstanceRowSelection {
  kind: 'test-instance-row'
  entityId: string
  scrollRequest?: number
}

export type TestInstanceIssueKind = 'empty-test-name' | 'duplicate-test-name' | 'empty-type'

export interface TestInstanceIssue {
  id: string
  rowKey: string
  rowNumber: number
  testName: string
  type: string
  kind: TestInstanceIssueKind
  message: string
}
