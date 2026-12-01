import type { Edge, Node } from '@vue-flow/core'
import type { JobNodeStatus, JobRecord, JobSheetNodeData } from './job-list.types'
import { MarkerType } from '@vue-flow/core'
import { isObject } from '@/core/table-columns'
import { readChannelRows, readSiteKeys, validateChannelRows } from '../channel-map/channel-model'
import { readFlowRows, validateFlowRows } from '../flow-table/flow-model'
import { readGlobalSpecRows, validateGlobalSpecRows } from '../global-spec/global-spec-model'
import { readPatternSetRows, validatePatternSetRows } from '../pattern-set/pattern-set-model'
import { readPinLevelsRows, validatePinLevelsRows } from '../pin-levels/pin-levels-model'
import { readPinRows, validatePinRows } from '../pin-map/pin-model'
import { readTestInstanceRows, validateTestInstanceRows } from '../test-instance/test-instance-model'
import { readTimeSetsRows, validateTimeSetsRows } from '../timesets-basic/timesets-model'

export interface JobNodeSpec {
  id: string
  title: string
  field?: string
  defTypes: string[]
  icon: string
  optional?: boolean
}

export const JOB_NODE_SPECS: JobNodeSpec[] = [
  { id: 'dib', title: 'DIB (DUT)', defTypes: [], icon: 'ri:cpu-line' },
  { id: 'deviceSpec', title: 'Device Spec', defTypes: [], icon: 'ri:file-list-3-line' },
  { id: 'pinMap', title: 'Pin Table', field: 'pinMap', defTypes: ['pinmap'], icon: 'ri:table-line' },
  { id: 'chanMap', title: 'Channel Map', field: 'chanMap', defTypes: ['channelmap'], icon: 'ri:node-tree' },
  { id: 'globalSpecs', title: 'Global Specs', field: 'globalSpecs', defTypes: ['globalspec'], icon: 'ri:settings-3-line', optional: true },
  { id: 'acSpecs', title: 'AC Specs', field: 'acSpecs', defTypes: ['acspec'], icon: 'ri:pulse-line', optional: true },
  { id: 'dcSpecs', title: 'DC Specs', field: 'dcSpecs', defTypes: ['dcspec'], icon: 'ri:flashlight-line', optional: true },
  { id: 'levels', title: 'Levels', field: 'levels', defTypes: ['pinlevels'], icon: 'ri:equalizer-line' },
  { id: 'timing', title: 'Time Sets', field: 'timing', defTypes: ['mtstimeset'], icon: 'ri:timer-line' },
  { id: 'testInstances', title: 'Test Instance', field: 'testInstances', defTypes: ['testinstance'], icon: 'ri:terminal-box-line' },
  { id: 'patternSets', title: 'Pattern List', field: 'patternSets', defTypes: ['patternset'], icon: 'ri:list-check-2' },
  { id: 'flowTable', title: 'Flow Table', field: 'flowTable', defTypes: ['flowtable'], icon: 'ri:flow-chart' },
]

export interface JobEdgeSpec {
  source: string
  target: string
  sourceHandle?: string
  targetHandle?: string
}

export const JOB_EDGE_SPECS: JobEdgeSpec[] = [
  { source: 'dib', target: 'pinMap' },
  { source: 'dib', target: 'chanMap' },
  { source: 'deviceSpec', target: 'pinMap' },
  { source: 'deviceSpec', target: 'chanMap' },
  { source: 'deviceSpec', target: 'globalSpecs' },
  { source: 'deviceSpec', target: 'acSpecs' },
  { source: 'deviceSpec', target: 'dcSpecs' },
  { source: 'pinMap', target: 'chanMap', sourceHandle: 'bottom-source', targetHandle: 'top-target' },
  { source: 'pinMap', target: 'levels' },
  { source: 'pinMap', target: 'timing' },
  { source: 'chanMap', target: 'levels' },
  { source: 'chanMap', target: 'timing' },
  { source: 'globalSpecs', target: 'levels' },
  { source: 'globalSpecs', target: 'timing' },
  { source: 'acSpecs', target: 'timing' },
  { source: 'dcSpecs', target: 'levels' },
  { source: 'levels', target: 'testInstances' },
  { source: 'timing', target: 'testInstances' },
  { source: 'patternSets', target: 'testInstances', sourceHandle: 'top-source', targetHandle: 'bottom-target' },
  { source: 'testInstances', target: 'flowTable' },
]

const JOB_NODE_POSITIONS: Record<string, { x: number, y: number }> = {
  dib: { x: 20, y: 180 },
  deviceSpec: { x: 20, y: 340 },
  pinMap: { x: 320, y: 20 },
  chanMap: { x: 320, y: 152 },
  globalSpecs: { x: 320, y: 284 },
  acSpecs: { x: 320, y: 416 },
  dcSpecs: { x: 320, y: 548 },
  levels: { x: 620, y: 210 },
  timing: { x: 620, y: 360 },
  testInstances: { x: 920, y: 210 },
  patternSets: { x: 920, y: 360 },
  flowTable: { x: 1220, y: 285 },
}

export function readJobs(data: unknown): JobRecord[] {
  if (!isObject(data) || !Array.isArray(data.jobs))
    return []
  const activeJobName = typeof data.activeJob === 'string' ? data.activeJob.trim() : ''
  return data.jobs
    .filter(isObject)
    .map((job, index) => {
      const jobName = String(job.jobName ?? `Job ${index + 1}`)
      return {
        key: typeof job.id === 'string' && job.id ? job.id : `job-${index}`,
        index,
        id: String(job.id ?? `row-${index + 1}`),
        jobName,
        isActive: activeJobName ? jobName === activeJobName : Boolean(job.isActive),
        cells: job,
      }
    })
}

export function resolveActiveJob(data: unknown): JobRecord | undefined {
  const jobs = readJobs(data)
  return jobs.find(job => job.isActive) ?? jobs[0]
}

interface DefinitionSummary {
  path: string
  fileName: string
  stem: string
  type: string
  recordCount: number
  issueCount: number | null
}

function countDefinitionIssues(type: string, content: Record<string, unknown>): number | null {
  switch (type) {
    case 'pinmap':
      return validatePinRows(readPinRows(content, []), []).length
    case 'channelmap': {
      const rows = readChannelRows(content, [])
      return validateChannelRows(rows, readSiteKeys(content, rows)).length
    }
    case 'flowtable':
      return validateFlowRows(readFlowRows(content, [])).length
    case 'testinstance':
      return validateTestInstanceRows(readTestInstanceRows(content, [])).length
    case 'pinlevels':
      return validatePinLevelsRows(readPinLevelsRows(content, [])).length
    case 'mtstimeset':
      return validateTimeSetsRows(readTimeSetsRows(content, [])).length
    case 'patternset':
      return validatePatternSetRows(readPatternSetRows(content, [])).length
    case 'globalspec':
      return validateGlobalSpecRows(readGlobalSpecRows(content, [])).length
    default:
      return null
  }
}

export function readDefinitionSummaries(rawJson: unknown): DefinitionSummary[] {
  if (!isObject(rawJson) || !Array.isArray(rawJson.definitions))
    return []
  return rawJson.definitions
    .filter(isObject)
    .map((def) => {
      const path = String(def.path ?? '')
      const fileName = path.split('/').pop() ?? path
      const stem = fileName.replace(/\.json$/i, '')
      const type = String(def.type ?? '').trim().toLowerCase()
      const content = isObject(def.content) ? def.content : {}
      let recordCount = 0
      if (type === 'pinmap') {
        const ind = Array.isArray(content.individualPins) ? content.individualPins.length : 0
        const grp = Array.isArray(content.pinGroups) ? content.pinGroups.length : 0
        recordCount = ind + grp
      }
      else if (Array.isArray(content.data)) {
        recordCount = content.data.length
      }
      else if (Array.isArray(content.jobs)) {
        recordCount = content.jobs.length
      }
      return { path, fileName, stem, type, recordCount, issueCount: countDefinitionIssues(type, content) }
    })
}

function matchDefinition(ref: string, defTypes: string[], defs: DefinitionSummary[]): DefinitionSummary | undefined {
  const cleanRef = ref.trim().replace(/\\/g, '/')
  if (cleanRef) {
    const normalized = cleanRef.toLowerCase()
    const exact = defs.find(def =>
      def.path.toLowerCase() === normalized
      || def.fileName.toLowerCase() === normalized
      || def.stem.toLowerCase() === normalized,
    )
    if (exact)
      return exact
  }
  if (!cleanRef && defTypes.length) {
    return defs.find(def => defTypes.includes(def.type))
  }
  return undefined
}

export function buildJobGraph(
  jobListData: unknown,
  rawJson: unknown,
  selectedNodeId?: string,
  canEdit = false,
): { nodes: Node<JobSheetNodeData>[], edges: Edge[] } {
  const activeJob = resolveActiveJob(jobListData)
  const defs = readDefinitionSummaries(rawJson)

  const nodes: Node<JobSheetNodeData>[] = JOB_NODE_SPECS.map((spec) => {
    const rawValue = spec.field && activeJob ? String(activeJob.cells[spec.field] ?? '').trim() : ''
    const matched = spec.field ? matchDefinition(rawValue, spec.defTypes, defs) : undefined
    const assignedFile = matched?.fileName || (rawValue ? rawValue.split('/').pop()! : '')
    const isAssigned = Boolean(assignedFile)
    const position = JOB_NODE_POSITIONS[spec.id] ?? { x: 0, y: 0 }
    const candidateFiles = spec.field
      ? (spec.defTypes.length ? defs.filter(def => spec.defTypes.includes(def.type)) : defs)
          .map(def => ({ path: def.path, fileName: def.fileName, recordCount: def.recordCount }))
      : []

    let status: JobNodeStatus = 'unassigned'
    let statusLabel = 'Not assigned'
    const issueCount = matched?.issueCount ?? 0
    if (isAssigned) {
      if (!matched || matched.issueCount === null) {
        status = 'unchecked'
        statusLabel = 'Unchecked'
      }
      else if (matched.issueCount > 0) {
        status = 'error'
        statusLabel = `${matched.issueCount} ${matched.issueCount === 1 ? 'issue' : 'issues'}`
      }
      else {
        status = 'ready'
        statusLabel = 'Ready'
      }
    }

    return {
      id: spec.id,
      type: 'job-sheet',
      position,
      data: {
        nodeId: spec.id,
        title: spec.title,
        field: spec.field,
        icon: spec.icon,
        optional: spec.optional,
        assignedFile,
        resolvedDefPath: matched?.path,
        recordCount: matched ? matched.recordCount : null,
        issueCount,
        status,
        statusLabel,
        candidateFiles,
        canEdit,
        selected: selectedNodeId === spec.id,
      },
    }
  })

  const edges: Edge[] = JOB_EDGE_SPECS.map(({ source, target, sourceHandle, targetHandle }) => {
    const hasSelection = Boolean(selectedNodeId)
    const isConnected = hasSelection && (source === selectedNodeId || target === selectedNodeId)
    const strokeColor = '#38bdf8'
    return {
      id: `${source}->${target}`,
      source,
      target,
      sourceHandle: sourceHandle ?? 'right',
      targetHandle: targetHandle ?? 'left',
      type: 'default',
      animated: isConnected,
      zIndex: isConnected ? 10 : 0,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 12,
        height: 12,
        markerUnits: 'userSpaceOnUse',
        color: strokeColor,
      },
      style: {
        stroke: strokeColor,
        strokeWidth: isConnected ? 2.5 : 1.5,
        opacity: !hasSelection ? 0.72 : isConnected ? 1 : 0.2,
      },
    }
  })

  return { nodes, edges }
}
