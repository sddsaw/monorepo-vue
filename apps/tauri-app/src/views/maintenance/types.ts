export type MaintenanceTabKey = 'MaintenanceTest' | 'Calibration' | 'EQM'

export type CalibrationStatus = 'OK' | 'Not OK' | 'NT' | 'Running'

export type NodeKind = 'board' | 'group' | 'submodule' | 'instance'

export type TestCoverage = 'Full' | 'Quick Diagnostic' | 'Calibration Only'

export interface MaintenanceNode {
  id: string
  name: string
  slot?: string
  kind: NodeKind
  status: CalibrationStatus
  reading: string
  date: string
  nextDate: string
  checked?: boolean
  expanded?: boolean
  children?: MaintenanceNode[]
}

export interface LogEntry {
  id: number
  timestamp: string
  level: 'info' | 'warn' | 'error' | 'success'
  message: string
}
