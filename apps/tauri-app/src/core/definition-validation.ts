import type { TPValidationIssue, TPValidationResult } from './tpModule'
import { readChannelRows, readSiteKeys, validateChannelRows } from '@/views/workbench/components/business/channel-map/channel-model'
import { readFlowRows, validateFlowRows } from '@/views/workbench/components/business/flow-table/flow-model'
import { readGlobalSpecRows, validateGlobalSpecRows } from '@/views/workbench/components/business/global-spec/global-spec-model'
import { readPatternSetRows, validatePatternSetRows } from '@/views/workbench/components/business/pattern-set/pattern-set-model'
import { readPinLevelsRows, validatePinLevelsRows } from '@/views/workbench/components/business/pin-levels/pin-levels-model'
import { readPinRows, validatePinRows } from '@/views/workbench/components/business/pin-map/pin-model'
import { readTestInstanceRows, validateTestInstanceRows } from '@/views/workbench/components/business/test-instance/test-instance-model'
import { readTimeSetsRows, validateTimeSetsRows } from '@/views/workbench/components/business/timesets-basic/timesets-model'
import { isObject } from './table-columns'

/** 校验单个工程定义表内容，未配置校验器的类型返回 null。 */
export function validateDefinitionContent(
  type: string,
  content: unknown,
  basePath: (string | number)[] = [],
): TPValidationIssue[] | null {
  if (!isObject(content))
    return null

  const normalizedType = type.trim().toLowerCase()
  let rawIssues: { message: string, rowKey?: string }[] | null = null

  switch (normalizedType) {
    case 'pinmap':
      rawIssues = validatePinRows(readPinRows(content, basePath), basePath)
      break
    case 'channelmap': {
      const rows = readChannelRows(content, basePath)
      rawIssues = validateChannelRows(rows, readSiteKeys(content, rows))
      break
    }
    case 'flowtable':
      rawIssues = validateFlowRows(readFlowRows(content, basePath))
      break
    case 'testinstance':
      rawIssues = validateTestInstanceRows(readTestInstanceRows(content, basePath))
      break
    case 'pinlevels':
      rawIssues = validatePinLevelsRows(readPinLevelsRows(content, basePath))
      break
    case 'mtstimeset':
      rawIssues = validateTimeSetsRows(readTimeSetsRows(content, basePath))
      break
    case 'patternset':
      rawIssues = validatePatternSetRows(readPatternSetRows(content, basePath))
      break
    case 'globalspec':
      rawIssues = validateGlobalSpecRows(readGlobalSpecRows(content, basePath))
      break
    default:
      return null
  }

  return rawIssues.map(issue => ({
    message: issue.message,
    dataPath: [...basePath],
    ...(issue.rowKey ? { rowKey: issue.rowKey } : {}),
  }))
}

/** 校验整个 Proxima 工程数据（聚合所有定义表的规则校验结果）。 */
export function validateProximaProject(projectData: unknown): TPValidationResult {
  if (!isObject(projectData) || !Array.isArray(projectData.definitions))
    return { valid: true, errors: [], issues: [] }

  const issues: TPValidationIssue[] = []
  const errors: string[] = []

  projectData.definitions.forEach((def, index) => {
    if (!isObject(def))
      return
    const type = typeof def.type === 'string' ? def.type : ''
    const basePath: (string | number)[] = ['definitions', index, 'content']
    const defIssues = validateDefinitionContent(type, def.content, basePath)
    if (!defIssues?.length)
      return

    const fileName = typeof def.path === 'string' && def.path
      ? def.path.split('/').pop() ?? def.path
      : type || `definitions[${index}]`

    for (const issue of defIssues) {
      const formattedMessage = `[${fileName}] ${issue.message}`
      issues.push({
        ...issue,
        displayMessage: formattedMessage,
      })
      errors.push(formattedMessage)
    }
  })

  return {
    valid: issues.length === 0,
    errors,
    issues,
  }
}
