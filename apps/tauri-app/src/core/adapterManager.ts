import type { TPModuleAdapter, TPTreeNode, TPValidationIssue, TPValidationResult } from './tpModule'
import { validateDefinitionContent } from './definition-validation'

function createDefinitionValidator(type: string): (jsonContent: unknown) => TPValidationResult {
  return (jsonContent) => {
    const issues = validateDefinitionContent(type, jsonContent, []) ?? []
    return { valid: issues.length === 0, errors: issues.map(issue => issue.message), issues }
  }
}

/**
 * 测试流适配器 (TestFlow / TestProgram)
 * 匹配：TestFlow.json、*_flow.json、*_tp.json 或含有 testSuites 字段的 JSON
 */
export const testFlowAdapter: TPModuleAdapter = {
  id: 'adapter.test-flow',
  name: 'ATE 测试流程与测试项适配器',
  match: (fileName, json) => {
    return /^(?:TestFlow|.*_flow|.*_tp)\.json$/i.test(fileName) || Boolean(json && Array.isArray(json.testSuites))
  },
  buildTree: (json) => {
    if (!json || !Array.isArray(json.testSuites))
      return []

    return json.testSuites.map((suite: any, sIdx: number) => {
      const suiteId = `suite-${suite.name || sIdx}`
      const children: TPTreeNode[] = (suite.items || []).map((item: any, iIdx: number) => ({
        id: `item-${suite.name || sIdx}-${item.id || item.name || iIdx}`,
        label: item.name || '测试项',
        nodeType: 'file',
        icon: 'ri:test-tube-line',
        componentKey: item.testType || item.componentKey || 'Continuity',
        dataPath: ['testSuites', sIdx, 'items', iIdx],
        rawData: item,
      }))

      const suiteNode: TPTreeNode = {
        id: suiteId,
        label: `${suite.name || `测试套件 ${sIdx + 1}`} (${children.length})`,
        nodeType: 'folder',
        icon: 'ri:folder-line',
        dataPath: ['testSuites', sIdx],
        rawData: suite,
        children,
      }

      return suiteNode
    })
  },
  validate: (json) => {
    const issues: TPValidationIssue[] = []
    if (json?.testSuites) {
      json.testSuites.forEach((suite: any, sIdx: number) => {
        suite.items?.forEach((item: any, iIdx: number) => {
          if (typeof item.loLimit === 'number' && typeof item.hiLimit === 'number' && item.loLimit > item.hiLimit) {
            issues.push({
              message: `[${suite.name || `Suite ${sIdx}`}] 测试项 [${item.name || iIdx}] 上下限反向: LowLimit (${item.loLimit}) > HighLimit (${item.hiLimit})`,
              dataPath: ['testSuites', sIdx, 'items', iIdx],
            })
          }
        })
      })
    }
    return { valid: issues.length === 0, errors: issues.map(issue => issue.message), issues }
  },
}

/**
 * 管脚定义适配器 (PinMap)
 * 匹配：PinMap.json、*_pinmap.json 或含有 pins 字段的 JSON
 */
export const pinMapAdapter: TPModuleAdapter = {
  id: 'adapter.pin-map',
  name: '芯片管脚定义适配器',
  match: (fileName, json) => {
    return /^PinMap.*\.json$/i.test(fileName) || Boolean(json && (json.pins || json.pinGroups || json.individualPins))
  },
  buildTree: (json) => {
    if (!json)
      return []
    const tree: TPTreeNode[] = []

    if (Array.isArray(json.individualPins) || Array.isArray(json.pinGroups)) {
      return [{ id: 'pinmap-full-table', label: 'Pin Table', nodeType: 'file', icon: 'ri:table-line', componentKey: 'PinTable', dataPath: [] }]
    }

    // 汇总表节点
    tree.push({
      id: 'pinmap-full-table',
      label: '全芯片管脚配置表',
      nodeType: 'file',
      icon: 'ri:table-line',
      componentKey: 'PinTable',
      dataPath: ['pins'],
      rawData: json.pins || {},
    })

    // 分组目录 (Folder)
    if (json.pinGroups && typeof json.pinGroups === 'object') {
      const groupChildren: TPTreeNode[] = Object.entries(json.pinGroups).map(([groupName, groupData]) => ({
        id: `pingroup-${groupName}`,
        label: `分组: ${groupName}`,
        nodeType: 'file',
        icon: 'ri:cpu-line',
        componentKey: 'PinTable',
        dataPath: ['pinGroups', groupName],
        rawData: groupData as Record<string, any>,
      }))

      tree.push({
        id: 'pingroups-folder',
        label: `管脚分组 (${groupChildren.length})`,
        nodeType: 'folder',
        icon: 'ri:folder-shared-line',
        children: groupChildren,
      })
    }

    return tree
  },
  validate: createDefinitionValidator('pinmap'),
}

/**
 * 通道映射适配器 (ChannelMap)
 * 匹配：ChannelMap.json、*_channelmap.json 或 DefFileType 为 channelmap 的 JSON
 */
export const channelMapAdapter: TPModuleAdapter = {
  id: 'adapter.channel-map',
  name: '通道映射定义适配器',
  match: (fileName, json) => {
    return /^ChannelMap.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'channelmap')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'channelmap-full-table', label: 'Channel Map', nodeType: 'file', icon: 'ri:table-line', componentKey: 'ChannelTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('channelmap'),
}

/**
 * 测试流表适配器 (FlowTable)
 * 匹配：FlowTable.json、*_flowtable.json 或 DefFileType 为 flowtable 的 JSON
 */
export const flowTableAdapter: TPModuleAdapter = {
  id: 'adapter.flow-table',
  name: '测试流表定义适配器',
  match: (fileName, json) => {
    return /^FlowTable.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'flowtable')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'flowtable-full-table', label: 'Flow', nodeType: 'file', icon: 'ri:table-line', componentKey: 'FlowTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('flowtable'),
}

/**
 * 测试项表适配器 (TestInstance)
 * 匹配：TestInstance.json、*_testinstance.json 或 DefFileType 为 testinstance 的 JSON
 */
export const testInstanceAdapter: TPModuleAdapter = {
  id: 'adapter.test-instance',
  name: '测试项定义适配器',
  match: (fileName, json) => {
    return /^TestInstance.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'testinstance')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'testinstance-full-table', label: 'Test Instances', nodeType: 'file', icon: 'ri:table-line', componentKey: 'TestInstanceTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('testinstance'),
}

/**
 * 管脚电平表适配器 (PinLevels)
 * 匹配：PinLevels.json、*_pinlevels.json 或 DefFileType 为 pinlevels 的 JSON
 */
export const pinLevelsAdapter: TPModuleAdapter = {
  id: 'adapter.pin-levels',
  name: '管脚电平定义适配器',
  match: (fileName, json) => {
    return /^PinLevels.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'pinlevels')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'pinlevels-full-table', label: 'Levels', nodeType: 'file', icon: 'ri:table-line', componentKey: 'PinLevelsTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('pinlevels'),
}

/**
 * 时序表适配器 (TimeSets / mtstimeset)
 * 匹配：TimeSets*.json、timesetsbasic*.json 或 DefFileType 为 mtstimeset 的 JSON
 */
export const timeSetsAdapter: TPModuleAdapter = {
  id: 'adapter.timesets',
  name: '时序表定义适配器',
  match: (fileName, json) => {
    return /^TimeSets.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'mtstimeset')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'timesets-full-table', label: 'Timing', nodeType: 'file', icon: 'ri:table-line', componentKey: 'TimeSetsTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('mtstimeset'),
}

/**
 * 模式集表适配器 (PatternSet)
 * 匹配：PatternSet*.json、*_patternset.json 或 DefFileType 为 patternset 的 JSON
 */
export const patternSetAdapter: TPModuleAdapter = {
  id: 'adapter.pattern-set',
  name: '模式集定义适配器',
  match: (fileName, json) => {
    return /^PatternSet.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'patternset')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'patternset-full-table', label: 'Pattern Sets', nodeType: 'file', icon: 'ri:table-line', componentKey: 'PatternSetTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('patternset'),
}

/**
 * 全局规格表适配器 (GlobalSpec)
 * 匹配：GlobalSpec*.json、*_globalspec.json 或 DefFileType 为 globalspec 的 JSON
 */
export const globalSpecAdapter: TPModuleAdapter = {
  id: 'adapter.global-spec',
  name: '全局规格定义适配器',
  match: (fileName, json) => {
    return /^GlobalSpec.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'globalspec')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'globalspec-full-table', label: 'Global Specs', nodeType: 'file', icon: 'ri:table-line', componentKey: 'GlobalSpecTable', dataPath: [] }]
  },
  validate: createDefinitionValidator('globalspec'),
}

/**
 * 作业清单适配器 (JobList)
 * 匹配：JobList*.json、*_joblist.json 或 DefFileType 为 joblist 的 JSON
 */
export const jobListAdapter: TPModuleAdapter = {
  id: 'adapter.job-list',
  name: '作业装配清单适配器',
  match: (fileName, json) => {
    return /^JobList.*\.json$/i.test(fileName) || (typeof json?.DefFileType === 'string' && json.DefFileType.trim().toLowerCase() === 'joblist')
  },
  buildTree: (json) => {
    if (!json)
      return []
    return [{ id: 'joblist-graph', label: 'Job Composer', nodeType: 'file', icon: 'ri:node-tree', componentKey: 'JobListGraph', dataPath: [] }]
  },
}

/**
 * 直流电平参数适配器 (Levels / Specs)
 * 匹配：Levels.json、Specs.json、*_spec.json
 */
export const levelsAdapter: TPModuleAdapter = {
  id: 'adapter.levels',
  name: '电平与直流参数适配器',
  match: (fileName, json) => {
    return /^(?:Levels|Specs|.*_spec)\.json$/i.test(fileName) || Boolean(json && (json.specs || json.categories))
  },
  buildTree: (json) => {
    if (!json)
      return []
    const tree: TPTreeNode[] = []

    if (Array.isArray(json.categories)) {
      json.categories.forEach((cat: any, cIdx: number) => {
        const catChildren: TPTreeNode[] = (cat.specSets || []).map((set: any, sIdx: number) => ({
          id: `specset-${cat.name}-${set.name || sIdx}`,
          label: set.name || `SpecSet ${sIdx + 1}`,
          nodeType: 'file',
          icon: 'ri:equalizer-line',
          componentKey: 'SpecTable',
          dataPath: ['categories', cIdx, 'specSets', sIdx],
          rawData: set,
        }))

        tree.push({
          id: `cat-${cat.name || cIdx}`,
          label: cat.name || `分类 ${cIdx + 1}`,
          nodeType: 'folder',
          icon: 'ri:folder-line',
          children: catChildren,
        })
      })
    }
    else {
      tree.push({
        id: 'spec-general-table',
        label: '直流电平总规格表',
        nodeType: 'file',
        icon: 'ri:table-line',
        componentKey: 'SpecTable',
        dataPath: ['specs'],
        rawData: json.specs || json,
      })
    }

    return tree
  },
}

/**
 * 通用 JSON 兜底适配器
 * 当无法命中任何特定格式时自动启用，将顶层对象展开为导航树
 */
export const genericJsonAdapter: TPModuleAdapter = {
  id: 'adapter.generic-json',
  name: '通用 JSON 导航适配器',
  match: () => true, // 永远可以作为兜底
  buildTree: (json) => {
    if (!json || typeof json !== 'object')
      return []

    return Object.entries(json).map(([key, value]) => {
      const isObject = value !== null && typeof value === 'object'
      const isArray = Array.isArray(value)

      if (isObject) {
        const subChildren: TPTreeNode[] = Object.entries(value).map(([subKey, subVal]) => ({
          id: `node-${key}-${subKey}`,
          label: `${subKey}: ${typeof subVal === 'object' ? (Array.isArray(subVal) ? `[${subVal.length}]` : '{...}') : String(subVal)}`,
          nodeType: 'file',
          icon: 'ri:file-code-line',
          componentKey: 'ProjectData',
          dataPath: [key, subKey],
          rawData: typeof subVal === 'object' ? subVal : { value: subVal },
        }))

        return {
          id: `folder-${key}`,
          label: `${key} ${isArray ? `[${value.length}]` : '{...}'}`,
          nodeType: 'folder',
          icon: 'ri:folder-line',
          dataPath: [key],
          rawData: value,
          children: subChildren,
        }
      }

      return {
        id: `node-${key}`,
        label: `${key}: ${String(value)}`,
        nodeType: 'file',
        icon: 'ri:file-text-line',
        componentKey: 'ProjectData',
        dataPath: [key],
        rawData: { [key]: value },
      }
    })
  },
}

/** 已注册的适配器集合列表 (按优先级降序排序) */
const registeredAdapters: TPModuleAdapter[] = [
  testFlowAdapter,
  pinMapAdapter,
  channelMapAdapter,
  flowTableAdapter,
  testInstanceAdapter,
  pinLevelsAdapter,
  timeSetsAdapter,
  patternSetAdapter,
  globalSpecAdapter,
  jobListAdapter,
  levelsAdapter,
  genericJsonAdapter, // 兜底适配器放在末尾
]

/**
 * 外部注册新适配器接口 (便于后续安装外部插件或扩充新机台类型)
 */
export function registerAdapter(adapter: TPModuleAdapter) {
  // 插在 generic 兜底适配器之前
  registeredAdapters.splice(registeredAdapters.length - 1, 0, adapter)
}

/**
 * 根据文件名与内容自动解析最匹配的适配器
 */
export function resolveAdapter(fileName: string, jsonContent: any): TPModuleAdapter {
  const matched = registeredAdapters.find(adapter => adapter.match(fileName, jsonContent))
  return matched || genericJsonAdapter
}
