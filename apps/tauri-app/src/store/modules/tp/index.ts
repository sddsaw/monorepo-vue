import type { ProjectBundle, ProjectDocument } from '@/core/project-bundle'
import type { PreparedProject, ProjectLoadState } from '@/core/project-loader'
import type { TPModuleAdapter, TPTreeNode, TPValidationResult } from '@/core/tpModule'
import type { SelectedProjectFile } from '@/services/project-file'
import { invoke } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { prepareProjectBundle } from '@/core/project-bundle'
import { prepareProject } from '@/core/project-loader'
import { SetupStoreId } from '@/enum'
import { isTauri } from '@/plugins/tauri'
import { assertPrxFile, selectProjectDirectory, selectProjectFile } from '@/services/project-file'

/** 工作区打开的业务组件 Tab 项 */
export interface WbTabItem {
  id: string
  label: string
  icon?: string
  componentKey: string
  dataPath: (string | number)[]
  isDirty?: boolean
  pinned?: boolean
}

export interface FieldChange {
  dataPath: (string | number)[]
  field: string
  value: unknown
  /** 指定时进行字段级乐观并发检查。 */
  expectedValue?: unknown
}

export interface FieldDraft {
  id: string
  tabId: string
  session: number
  /** 提交时重新解析实体，不能缓存数组下标。 */
  resolvePath: () => (string | number)[] | undefined
  field: string
  value: unknown
  baseValue: unknown
  validate?: (value: unknown) => string | undefined
}

/** 最近打开的工程记录 */
export interface RecentProject {
  id: string
  name: string
  path: string
  lastOpened: string
}

export const DEFAULT_RECENT_PROJECTS: RecentProject[] = []

/** 路径极速寻址取值 (耗时 0.0001ms) */
export function getByPath(obj: any, path: (string | number)[]) {
  if (!obj || !Array.isArray(path))
    return undefined
  return path.reduce((acc, key) => (acc !== null && acc !== undefined ? acc[key] : undefined), obj)
}

export const useTpStore = defineStore(SetupStoreId.Tp, () => {
  // ─── 1. 大数据底层存储 (100MB 级别采用 shallowRef 绝不触发深层 Proxy 遍历) ───
  const rawJson = shallowRef<any>(null)
  const dataRevision = ref(0)
  const projectSession = ref(0)
  const filePath = ref<string>('')
  const fileDirty = ref<boolean>(false)
  const projectDocuments = shallowRef<ProjectDocument[]>([])

  // ─── 2. 当前匹配的模块适配器与目录树 ───
  const activeAdapter = shallowRef<TPModuleAdapter | null>(null)
  const treeData = shallowRef<TPTreeNode[]>([])
  const activeNodeId = ref<string>('')

  // ─── 3. 右侧多标签工作区 (Tabs) 状态 ───
  const tabs = ref<WbTabItem[]>([])
  const activeTabId = ref<string>('')

  // 只记录修改位置与版本，不复制工程或比较已保存内容。
  const dirtyChanges = new Map<string, { path: (string | number)[], revision: number }>()
  const fieldDrafts = shallowRef<ReadonlyMap<string, FieldDraft>>(new Map())
  const draftErrors = shallowRef<ReadonlyMap<string, string>>(new Map())
  const draftError = computed(() => draftErrors.value.values().next().value ?? '')
  let editRevision = 0
  let saveQueue: Promise<boolean> = Promise.resolve(false)

  function isPathDirty(path: (string | number)[]) {
    return Array.from(dirtyChanges.values()).some(change =>
      path.slice(0, Math.min(path.length, change.path.length))
        .every((segment, index) => segment === change.path[index]),
    )
  }

  function refreshDirtyTabs() {
    for (const tab of tabs.value)
      tab.isDirty = tab.componentKey !== 'SettingsView' && (isPathDirty(tab.dataPath) || [...fieldDrafts.value.values()].some(draft => draft.tabId === tab.id))
    fileDirty.value = dirtyChanges.size > 0 || fieldDrafts.value.size > 0
  }

  // ─── 4. DRC 硬件/规则校验结果 ───
  const validationResult = ref<TPValidationResult>({ valid: true, errors: [] })

  // ─── 4.1 最近打开工程列表 ───
  const recentProjects = ref<RecentProject[]>([...DEFAULT_RECENT_PROJECTS])

  function addRecentProject(name: string, path: string) {
    const now = new Date()
    const dateStr = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

    const existingIdx = recentProjects.value.findIndex(p => p.path === path)
    if (existingIdx > -1) {
      recentProjects.value.splice(existingIdx, 1)
    }

    recentProjects.value.unshift({
      id: `proj-${Date.now()}`,
      name: name || 'ATE_Project',
      path,
      lastOpened: dateStr,
    })

    try {
      localStorage.setItem('proxima_recent_projects', JSON.stringify(recentProjects.value))
    }
    catch {
      // ignore
    }
  }

  function removeRecentProject(path: string) {
    const idx = recentProjects.value.findIndex(p => p.path === path)
    if (idx > -1) {
      recentProjects.value.splice(idx, 1)
      try {
        localStorage.setItem('proxima_recent_projects', JSON.stringify(recentProjects.value))
      }
      catch {
        // ignore
      }
    }
  }

  // 初始化尝试加载本地记忆的最近工程
  try {
    const saved = localStorage.getItem('proxima_recent_projects')
    if (saved) {
      const records: unknown = JSON.parse(saved)
      if (Array.isArray(records)) {
        recentProjects.value = records.filter((item): item is RecentProject =>
          item && typeof item.id === 'string' && typeof item.name === 'string'
          && typeof item.path === 'string' && /\.prx$/i.test(item.path)
          && typeof item.lastOpened === 'string',
        )
      }
    }
  }
  catch {
    // ignore
  }

  // 计算属性
  const fileName = computed(() => {
    if (!filePath.value)
      return ''
    const parts = filePath.value.replace(/\\/g, '/').split('/')
    return parts[parts.length - 1] || ''
  })

  const activeTab = computed(() => {
    return tabs.value.find(tab => tab.id === activeTabId.value)
  })

  const isDirty = computed(() => {
    return fileDirty.value || tabs.value.some(tab => tab.isDirty)
  })

  const activeNode = computed(() => {
    function findNode(nodes: TPTreeNode[], id: string): TPTreeNode | null {
      for (const node of nodes) {
        if (node.id === id)
          return node
        if (node.children) {
          const found = findNode(node.children, id)
          if (found)
            return found
        }
      }
      return null
    }
    return findNode(treeData.value, activeNodeId.value)
  })

  // ─── 5. 操作方法 ───

  const projectBusy = ref(false)
  const projectLoad = ref<ProjectLoadState>({
    status: 'idle',
    name: '',
    path: '',
    progress: 0,
    stage: '',
    error: '',
  })
  let loadController: AbortController | null = null

  function commitProject(project: PreparedProject) {
    discardDrafts()
    filePath.value = project.path
    rawJson.value = project.data
    projectSession.value++
    dataRevision.value++
    projectDocuments.value = project.documents ?? []
    activeAdapter.value = project.adapter
    dirtyChanges.clear()
    tabs.value = []
    activeTabId.value = ''
    activeNodeId.value = ''
    fileDirty.value = false
    validationResult.value = { valid: true, errors: [] }
    treeData.value = project.tree
    runValidation()
    if (/\.prx$/i.test(project.path))
      addRecentProject(project.name, project.path)
  }

  /** 内部数据导入入口；读文件、解析和建树全部成功后才替换当前工程。 */
  async function loadFile(selectedPath: string, contentStr?: string) {
    const content = contentStr ?? await readProjectContent({ path: selectedPath })
    commitProject(await prepareSelectedProject({ path: selectedPath }, content))
  }

  async function readProjectContent(selected: SelectedProjectFile) {
    if (selected.read)
      return selected.read()
    if (!isTauri())
      throw new Error('请重新选择本地 .prx 文件，浏览器无法直接读取历史路径')
    return invoke<string>('read_file_content', { path: selected.path })
  }

  async function prepareSelectedProject(selected: SelectedProjectFile, content: string) {
    const basic = prepareProject(selected.path, content)
    if (!('configFile' in basic.data) && !('DefFileFolder' in basic.data))
      return basic
    const bundle = selected.readBundle
      ? await selected.readBundle()
      : isTauri()
        ? await invoke<ProjectBundle>('read_project_bundle', { path: selected.path })
        : null
    if (!bundle)
      throw new Error('此 .prx 需要读取关联文件。请使用首页的“选择工程目录”入口，或在桌面客户端打开。')
    return prepareProjectBundle(selected.path, bundle)
  }

  function confirmProjectReplacement(): Promise<boolean> {
    if (!isDirty.value)
      return Promise.resolve(true)
    return new Promise((resolve) => {
      if (!window.$dialog) {
        resolve(false)
        return
      }
      window.$dialog.warning({
        title: '当前工程有未保存的修改',
        content: '打开其他测试程序会放弃当前修改。是否继续？',
        positiveText: '放弃修改并打开',
        negativeText: '取消',
        onPositiveClick: () => { resolve(true) },
        onNegativeClick: () => { resolve(false) },
        onClose: () => { resolve(false) },
        onMaskClick: () => { resolve(false) },
        onEsc: () => { resolve(false) },
      })
    })
  }

  function cancelProjectLoad() {
    loadController?.abort()
    loadController = null
    projectBusy.value = false
    projectLoad.value.status = 'idle'
  }

  /** 所有用户打开入口共用后缀校验、模拟 Load、错误与取消处理。 */
  async function openProject(selectedFile?: SelectedProjectFile, select = selectProjectFile) {
    if (projectBusy.value)
      return false
    const controller = new AbortController()
    loadController = controller
    projectBusy.value = true
    projectLoad.value = { status: 'idle', name: '', path: '', progress: 0, stage: '', error: '' }
    const wait = (ms: number) => new Promise<void>((resolve) => {
      const finish = () => {
        clearTimeout(timer)
        controller.signal.removeEventListener('abort', finish)
        resolve()
      }
      const timer = setTimeout(finish, ms)
      controller.signal.addEventListener('abort', finish, { once: true })
      if (controller.signal.aborted)
        finish()
    })
    try {
      const selected = selectedFile ?? await select()
      if (!selected || controller.signal.aborted)
        return false
      projectLoad.value.name = selected.path.replace(/\\/g, '/').split('/').pop() || selected.path
      projectLoad.value.path = selected.path
      assertPrxFile(selected.path)
      if (!await confirmProjectReplacement() || controller.signal.aborted)
        return false
      projectLoad.value = {
        status: 'checking',
        name: selected.path.replace(/\\/g, '/').split('/').pop() || selected.path,
        path: selected.path,
        progress: 0,
        stage: '正在检查工程文件，尚未开始 Load',
        error: '',
      }
      const content = await readProjectContent(selected)
      if (controller.signal.aborted)
        return false
      projectLoad.value.stage = '正在检查配置、定义及关联文件'
      const project = await prepareSelectedProject(selected, content)
      if (controller.signal.aborted)
        return false
      Object.assign(projectLoad.value, { name: project.name, status: 'loading', progress: 8, stage: '文件检查通过，开始 Load' })
      const stages = [
        { progress: 30, stage: '解析程序配置' },
        { progress: 60, stage: '构建测试导航树' },
        { progress: 85, stage: '初始化测试工作区' },
      ]
      for (const stage of stages) {
        await wait(550)
        if (controller.signal.aborted)
          return false
        Object.assign(projectLoad.value, stage)
      }
      await wait(450)
      if (controller.signal.aborted)
        return false
      Object.assign(projectLoad.value, { progress: 100, status: 'success', stage: '加载成功，正在进入工作台' })
      await wait(450)
      if (controller.signal.aborted)
        return false
      commitProject(project)
      projectLoad.value.status = 'idle'
      return true
    }
    catch (error) {
      if (!controller.signal.aborted) {
        projectLoad.value = {
          ...projectLoad.value,
          status: 'error',
          stage: projectLoad.value.progress === 0 ? '文件检查未通过' : '加载失败',
          error: error instanceof Error ? error.message : (typeof error === 'object' && error && 'message' in error ? String(error.message) : String(error)),
        }
      }
      return false
    }
    finally {
      if (loadController === controller) {
        loadController = null
        projectBusy.value = false
      }
    }
  }

  function chooseAndOpenFile() {
    return openProject()
  }

  function chooseAndOpenDirectory() {
    return openProject(undefined, selectProjectDirectory)
  }

  function openRecentProject(path: string) {
    return openProject(isTauri() ? { path } : undefined)
  }

  /** 【取数据】：顺着 dataPath 路径只切出当前测试项微量数据 (2KB) */
  function getItemData(dataPath: (string | number)[]) {
    return getByPath(rawJson.value, dataPath)
  }

  /** 一组修改先全部校验，再统一通知、标脏和执行 DRC。 */
  function applyChanges(changes: FieldChange[], options: { session?: number, origin?: 'ui' | 'redis' } = {}): boolean {
    if (options.session !== undefined && options.session !== projectSession.value)
      return false
    // 父路径替换与其子字段修改不能共享批次，否则预解析的子对象会成为游离对象。
    const paths = changes.map(change => [...change.dataPath, change.field].map(String))
    if (paths.some((path, index) => paths.slice(index + 1).some(other =>
      path.slice(0, Math.min(path.length, other.length)).every((part, i) => part === other[i]),
    ))) {
      return false
    }
    const targets = changes.map(change => getItemData(change.dataPath))
    if (changes.some((change, index) => !targets[index] || typeof targets[index] !== 'object'
      || (Object.hasOwn(change, 'expectedValue') && !Object.is(targets[index][change.field], change.expectedValue)))) {
      return false
    }
    if (!changes.length)
      return true
    changes.forEach((change, index) => {
      targets[index][change.field] = change.value
      if (options.origin !== 'redis') {
        const path = [...change.dataPath, change.field]
        dirtyChanges.set(JSON.stringify(path), { path, revision: ++editRevision })
      }
    })
    dataRevision.value++
    refreshDirtyTabs()
    runValidation()
    return true
  }

  function updateItemField(dataPath: (string | number)[], field: string, newValue: unknown, origin: 'ui' | 'redis' = 'ui') {
    return applyChanges([{ dataPath, field, value: newValue }], { origin })
  }

  /** 草稿由工程层持有，组件卸载不丢失冲突输入；工程替换前统一回收。 */
  function stageDraft(draft: FieldDraft): boolean {
    if (draft.session !== projectSession.value)
      return false
    const existing = fieldDrafts.value.get(draft.id)
    fieldDrafts.value = new Map(fieldDrafts.value).set(draft.id, {
      ...draft,
      baseValue: existing ? existing.baseValue : draft.baseValue,
    })
    clearDraftErrors([draft.id])
    refreshDirtyTabs()
    return true
  }

  function clearDraftErrors(ids: string[]) {
    const next = new Map(draftErrors.value)
    ids.forEach(id => next.delete(id))
    draftErrors.value = next
  }

  function getDraftError(tabId?: string, draftId?: string) {
    for (const [id, message] of draftErrors.value) {
      if ((draftId === undefined || draftId === id) && (tabId === undefined || fieldDrafts.value.get(id)?.tabId === tabId))
        return message
    }
    return ''
  }

  function discardDrafts(tabId?: string, draftId?: string) {
    const remaining = new Map([...fieldDrafts.value].filter(([id, draft]) =>
      (tabId !== undefined && draft.tabId !== tabId) || (draftId !== undefined && id !== draftId),
    ))
    clearDraftErrors([...fieldDrafts.value.keys()].filter(id => !remaining.has(id)))
    fieldDrafts.value = remaining
    refreshDirtyTabs()
  }

  function flushDrafts(tabId?: string, draftId?: string): boolean {
    const drafts = [...fieldDrafts.value.values()].filter(draft =>
      (tabId === undefined || draft.tabId === tabId) && (draftId === undefined || draft.id === draftId),
    )
    const changes: FieldChange[] = []
    for (const draft of drafts) {
      const path = draft.session === projectSession.value ? draft.resolvePath() : undefined
      const target = path && getItemData(path)
      const invalid = draft.validate?.(draft.value)
      if (!target || invalid || (!Object.is(target[draft.field], draft.baseValue) && !Object.is(target[draft.field], draft.value))) {
        draftErrors.value = new Map(draftErrors.value).set(draft.id, invalid || (!target ? '编辑对象已删除或工程已切换，请取消草稿' : '字段已被其他编辑更新，请取消草稿后重试'))
        return false
      }
      if (!Object.is(target[draft.field], draft.value))
        changes.push({ dataPath: path!, field: draft.field, value: draft.value, expectedValue: draft.baseValue })
    }
    if (!applyChanges(changes, { session: projectSession.value })) {
      const errors = new Map(draftErrors.value)
      for (const draft of drafts)
        errors.set(draft.id, '存在重复或重叠的字段修改，请取消相关草稿后重试')
      draftErrors.value = errors
      return false
    }
    const next = new Map(fieldDrafts.value)
    for (const draft of drafts)
      next.delete(draft.id)
    fieldDrafts.value = next
    clearDraftErrors(drafts.map(draft => draft.id))
    refreshDirtyTabs()
    return true
  }

  /** 打开业务测试项 Tab (过滤 folder 节点) */
  function openTab(node: TPTreeNode) {
    if (node.nodeType === 'folder' || node.disabled)
      return // 文件夹节点坚决不打开标签页

    activeNodeId.value = node.id

    const existingIndex = tabs.value.findIndex(tab => tab.id === node.id)
    if (existingIndex > -1) {
      activeTabId.value = node.id
      return
    }

    const newTab: WbTabItem = {
      id: node.id,
      label: node.label,
      icon: node.icon,
      componentKey: node.componentKey || 'SuiteSummary',
      dataPath: node.dataPath || [],
      isDirty: isPathDirty(node.dataPath || []),
    }

    tabs.value.push(newTab)
    activeTabId.value = node.id
  }

  /** 打开首选项与设置视图 */
  function openSettingsTab() {
    const SETTINGS_TAB_ID = 'workbench-settings'
    const existingIndex = tabs.value.findIndex(tab => tab.id === SETTINGS_TAB_ID)
    if (existingIndex > -1) {
      activeTabId.value = SETTINGS_TAB_ID
      activeNodeId.value = SETTINGS_TAB_ID
      return
    }

    const settingsTab: WbTabItem = {
      id: SETTINGS_TAB_ID,
      label: '设置',
      icon: 'ri:equalizer-line',
      componentKey: 'SettingsView',
      dataPath: [],
      isDirty: false,
    }

    tabs.value.push(settingsTab)
    activeTabId.value = SETTINGS_TAB_ID
    activeNodeId.value = SETTINGS_TAB_ID
  }

  /** 关闭指定 Tab */
  function closeTab(tabId: string) {
    if (!flushDrafts(tabId))
      return false
    const index = tabs.value.findIndex(tab => tab.id === tabId)
    if (index === -1)
      return

    tabs.value.splice(index, 1)

    // 如果关闭的是当前激活 Tab，自动激活邻近标签
    if (activeTabId.value === tabId) {
      if (tabs.value.length > 0) {
        const nextIndex = Math.min(index, tabs.value.length - 1)
        const nextTab = tabs.value[nextIndex]
        activeTabId.value = nextTab.id
        activeNodeId.value = nextTab.id
      }
      else {
        activeTabId.value = ''
        activeNodeId.value = ''
      }
    }
  }

  /** 设置当前激活 Tab */
  function setActiveTab(tabId: string) {
    activeTabId.value = tabId
    activeNodeId.value = tabId
  }

  /** 判断指定 Tab 是否已固定 */
  function isTabPinned(tabId: string) {
    return Boolean(tabs.value.find(tab => tab.id === tabId)?.pinned)
  }

  /** 设置指定 Tab 固定状态 */
  function setTabPinned(tabId: string, pinned: boolean) {
    const target = tabs.value.find(tab => tab.id === tabId)
    if (target) {
      target.pinned = pinned
    }
  }

  /** 执行 DRC 规则校验 */
  function runValidation(): TPValidationResult {
    if (activeAdapter.value?.validate && rawJson.value) {
      const result = activeAdapter.value.validate(rawJson.value)
      validationResult.value = result
      return result
    }
    validationResult.value = { valid: true, errors: [] }
    return validationResult.value
  }

  /** 按请求顺序保存，成功后仅清除本次已写入的修改标记。 */
  function saveFile(): Promise<boolean> {
    // 必须在调用时处理输入，Ctrl+S 不依赖 blur 或防抖计时器。
    if (!flushDrafts()) {
      window.$message?.error(draftError.value)
      return Promise.resolve(false)
    }
    const requestedData = rawJson.value
    const requestedPath = filePath.value
    const requestedDocuments = projectDocuments.value
    const save = async () => {
      if (!requestedPath || !requestedData
        || rawJson.value !== requestedData || filePath.value !== requestedPath) {
        return false
      }

      if (!isTauri()) {
        window.$message?.warning('请在桌面客户端中保存文件，未保存标记已保留')
        return false
      }

      try {
        // 队列等待期间可能产生了新草稿，再提交后才截取快照。
        if (!flushDrafts())
          throw new Error(draftError.value)
        // 保留现有语义：校验失败仍允许保存，结果由校验面板展示。
        runValidation()
        const savedRevision = editRevision
        if (requestedDocuments.length) {
          // 聚合对象绝不写回 .prx；每份源文档仅写回其自己的文件。
          const root = requestedPath.replace(/\\/g, '/').replace(/[^/]+$/, '')
          const changes = [...dirtyChanges.values()]
          const targets = requestedDocuments.filter(document => changes.some(change =>
            document.dataPath.every((key, index) => change.path[index] === key),
          ))
          if (changes.some(change => !requestedDocuments.some(document => document.dataPath.every((key, index) => change.path[index] === key))))
            throw new Error('当前修改不属于可保存的源文件')
          // 一次构造所有快照，避免 await 期间的编辑混入本次保存。
          const snapshots = targets.map(document => ({ path: `${root}${document.path}`, content: JSON.stringify(getByPath(requestedData, document.dataPath), null, 2) }))
          for (const snapshot of snapshots)
            await invoke('save_file_content', snapshot)
        }
        else {
          const content = JSON.stringify(requestedData, null, 2)
          await invoke('save_file_content', { path: requestedPath, content })
        }

        // 保存期间可能已打开其他工程，不能清除新工程的修改状态。
        if (rawJson.value === requestedData && filePath.value === requestedPath) {
          for (const [key, change] of dirtyChanges) {
            if (change.revision <= savedRevision)
              dirtyChanges.delete(key)
          }
          refreshDirtyTabs()
        }
        return true
      }
      catch (error) {
        window.$message?.error(`保存失败，未保存标记已保留：${String(error)}`)
        return false
      }
    }

    // 避免连续 Ctrl+S 导致旧快照晚于新快照写入磁盘。
    saveQueue = saveQueue.then(save, save)
    return saveQueue
  }

  return {
    rawJson,
    dataRevision,
    projectSession,
    projectDocuments,
    filePath,
    fileName,
    fileDirty,
    activeAdapter,
    treeData,
    activeNodeId,
    activeNode,
    tabs,
    activeTabId,
    activeTab,
    isDirty,
    validationResult,
    recentProjects,
    addRecentProject,
    removeRecentProject,
    loadFile,
    projectBusy,
    projectLoad,
    cancelProjectLoad,
    openProject,
    openRecentProject,
    chooseAndOpenFile,
    chooseAndOpenDirectory,
    getItemData,
    updateItemField,
    applyChanges,
    fieldDrafts,
    draftError,
    getDraftError,
    stageDraft,
    flushDrafts,
    discardDrafts,
    openTab,
    openSettingsTab,
    closeTab,
    setActiveTab,
    isTabPinned,
    setTabPinned,
    runValidation,
    saveFile,
  }
})
