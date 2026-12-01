export type DataPath = (string | number)[]

export interface JobRecord {
  key: string
  index: number
  id: string
  jobName: string
  isActive: boolean
  cells: Record<string, unknown>
}

export interface CandidateSheetFile {
  path: string
  fileName: string
  recordCount: number
}

export type JobNodeStatus = 'ready' | 'error' | 'unchecked' | 'unassigned'

export interface JobSheetNodeData {
  nodeId: string
  title: string
  field?: string
  icon: string
  optional?: boolean
  assignedFile: string
  resolvedDefPath?: string
  recordCount: number | null
  issueCount: number
  status: JobNodeStatus
  statusLabel: string
  candidateFiles: CandidateSheetFile[]
  canEdit?: boolean
  selected?: boolean
}

export interface JobListSelection {
  kind: 'job-node'
  entityId: string
}
