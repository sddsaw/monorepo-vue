import type { CameraView, InstrumentCard } from './model'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export interface InspectorSceneState {
  expansion: number
  selected: string | null
  hovered: string | null
  rotate: boolean
  xray: boolean
  dark: boolean
  errorIds?: readonly string[]
}

export interface AteSceneOptions {
  cards: InstrumentCard[]
  title: string
  onPick: (id: string) => void
  onHover?: (id: string | null) => void
  onError: () => void
}

interface MovingPart {
  object: THREE.Object3D
  origin: THREE.Vector3
  offset: THREE.Vector3
  card?: string
}

interface CardVisual {
  material: THREE.MeshStandardMaterial
  accent: THREE.Color
  isFiller: boolean
}

interface ResourceRegistry {
  geometries: Set<THREE.BufferGeometry>
  materials: Set<THREE.Material>
  textures: Set<THREE.Texture>
  material: (color: string, metalness?: number, roughness?: number) => THREE.MeshStandardMaterial
  box: (parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], mat: THREE.Material) => THREE.Mesh
  cylinder: (parent: THREE.Object3D, radius: number, height: number, at: [number, number, number], mat: THREE.Material) => THREE.Mesh
  label: (parent: THREE.Object3D, text: string, at: [number, number, number], width: number, bg?: string) => THREE.Mesh
  slotBadge: (parent: THREE.Object3D, text: string, at: [number, number, number], width: number, height: number, bg?: string) => THREE.Mesh
  dispose: () => void
}

function createRegistry(): ResourceRegistry {
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()

  const material = (color: string, metalness = 0.45, roughness = 0.45) => {
    const value = new THREE.MeshStandardMaterial({ color, metalness, roughness })
    materials.add(value)
    return value
  }

  const box = (
    parent: THREE.Object3D,
    size: [number, number, number],
    at: [number, number, number],
    mat: THREE.Material,
  ) => {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2])
    geometries.add(geometry)
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(at[0], at[1], at[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const cylinder = (
    parent: THREE.Object3D,
    radius: number,
    height: number,
    at: [number, number, number],
    mat: THREE.Material,
  ) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, height, 32)
    geometries.add(geometry)
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(at[0], at[1], at[2])
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  const label = (
    parent: THREE.Object3D,
    text: string,
    at: [number, number, number],
    width: number,
    bg = '#182831',
  ) => {
    const image = document.createElement('canvas')
    image.width = 512
    image.height = 100
    const context = image.getContext('2d')!
    context.fillStyle = bg
    context.fillRect(0, 0, 512, 100)
    context.fillStyle = '#dce9ee'
    context.font = '600 36px sans-serif'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, 256, 52, 468)
    const texture = new THREE.CanvasTexture(image)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.add(texture)
    const mat = new THREE.MeshBasicMaterial({ map: texture })
    materials.add(mat)
    const geo = new THREE.PlaneGeometry(width, width * 100 / 512)
    geometries.add(geo)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(at[0], at[1], at[2])
    parent.add(mesh)
    return mesh
  }

  const slotBadge = (
    parent: THREE.Object3D,
    text: string,
    at: [number, number, number],
    width: number,
    height: number,
    bg = '#182831',
  ) => {
    const image = document.createElement('canvas')
    image.width = 128
    image.height = 160
    const context = image.getContext('2d')!
    context.fillStyle = bg
    context.fillRect(0, 0, 128, 160)
    context.strokeStyle = 'rgba(220, 233, 238, 0.22)'
    context.lineWidth = 4
    context.strokeRect(4, 4, 120, 152)
    context.fillStyle = '#e8f3f7'
    context.font = '700 66px ui-monospace, SFMono-Regular, Menlo, monospace'
    context.textAlign = 'center'
    context.textBaseline = 'middle'
    context.fillText(text, 64, 84)
    const texture = new THREE.CanvasTexture(image)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 4
    textures.add(texture)
    const mat = new THREE.MeshBasicMaterial({ map: texture })
    materials.add(mat)
    const geo = new THREE.PlaneGeometry(width, height)
    geometries.add(geo)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(at[0], at[1], at[2])
    parent.add(mesh)
    return mesh
  }

  return {
    geometries,
    materials,
    textures,
    material,
    box,
    cylinder,
    label,
    slotBadge,
    dispose() {
      geometries.forEach(g => g.dispose())
      materials.forEach(m => m.dispose())
      textures.forEach(t => t.dispose())
    },
  }
}

function getSlotX(index: number, total: number): number {
  if (total <= 1)
    return 0
  const span = Math.min(3.15, Math.max(1.5, (total - 1) * 0.44))
  return -span / 2 + (index / (total - 1)) * span
}

function getCameraPreset(view: CameraView, expanded: boolean): { pos: [number, number, number], target: [number, number, number] } {
  const targetY = expanded ? 3.05 : 2.55
  switch (view) {
    case 'front':
      return { pos: [0.2, 4.6, 16.5], target: [0.2, targetY, 0.2] }
    case 'top':
      // 保持 z 略大于 target.z，使俯视与正面保持同一方位角（+Z 侧），避免越过正上方极点触发 180° 旋转翻转
      return { pos: [0.2, 18.5, 0.25], target: [0.2, targetY, 0.2] }
    case 'side':
      return { pos: [16.5, 4.8, 0.2], target: [0.2, targetY, 0.2] }
    case 'iso':
    default:
      return { pos: [10.6, 8.4, 13.6], target: [-0.2, targetY, 0.25] }
  }
}

/** 独立持有所有 GPU 资源；组件卸载或重建场景时由 Vue 调用 dispose。 */
export function createAteScene(host: HTMLElement, options: AteSceneOptions) {
  const { cards, title, onPick, onHover, onError } = options
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.32

  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', `${title} 三维结构模型。拖动旋转，滚轮缩放，双击重置视角。`)
  canvas.setAttribute('role', 'img')
  canvas.style.touchAction = 'none'
  canvas.style.cursor = 'grab'
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.09
  controls.minDistance = 7.5
  controls.maxDistance = 24
  controls.maxPolarAngle = Math.PI * 0.48

  const reg = createRegistry()
  const state: InspectorSceneState = {
    expansion: 0,
    selected: null,
    hovered: null,
    rotate: false,
    xray: false,
    dark: true,
  }

  const moving: MovingPart[] = []
  const hits: THREE.Mesh[] = []
  const cardVisuals = new Map<string, CardVisual>()
  const shellMaterials: THREE.MeshStandardMaterial[] = []

  const model = new THREE.Group()
  scene.add(model)

  const standShell = reg.material('#c9d1d9', 0.65, 0.35)
  const coverShell = reg.material('#c9d1d9', 0.65, 0.35)
  shellMaterials.push(coverShell)
  const frame = reg.material('#293840', 0.7, 0.4)
  const coverFrame = reg.material('#293840', 0.7, 0.4)
  shellMaterials.push(coverFrame)
  const black = reg.material('#111d25', 0.4, 0.6)
  const silver = reg.material('#97a6b1', 0.85, 0.28)
  const gold = reg.material('#d4ac57', 0.8, 0.3)
  const teal = reg.material('#41c5b5', 0.5, 0.3)
  const green = reg.material('#145b47', 0.3, 0.65)

  const movable = (object: THREE.Object3D, offset: [number, number, number], card?: string) => {
    moving.push({
      object,
      origin: object.position.clone(),
      offset: new THREE.Vector3(offset[0], offset[1], offset[2]),
      card,
    })
  }

  const pickable = (group: THREE.Object3D, id: string) => {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.userData.part = id
        hits.push(object)
      }
    })
  }

  // 1. 支撑机构：底座、支脚、立柱、悬臂、测试头旋转轴
  reg.box(model, [6.8, 0.18, 4.5], [-0.8, 0.09, 0], frame)
  for (const x of [-3.6, 2]) {
    for (const z of [-1.8, 1.8])
      reg.cylinder(model, 0.2, 0.16, [x, -0.03, z], black)
  }
  reg.box(model, [1.2, 3.7, 1.6], [-3.2, 2.05, -0.15], standShell)
  reg.box(model, [0.7, 3.05, 0.1], [-3.2, 2.15, 0.69], frame)
  reg.box(model, [0.4, 0.07, 0.05], [-3.2, 3.45, 0.76], teal)
  reg.label(model, 'PROXIMA', [-3.2, 2.55, 0.76], 0.65)
  for (let i = 0; i < 9; i++)
    reg.box(model, [0.56, 0.035, 0.05], [-3.2, 1.05 + i * 0.065, 0.76], black)
  reg.box(model, [2.45, 0.4, 0.58], [-1.85, 1.8, -0.2], silver)
  const axle = reg.cylinder(model, 0.38, 0.8, [-1.45, 2.6, 0], frame)
  axle.rotation.z = Math.PI / 2

  // 2. 测试头机箱、背板与可展开外壳
  const head = new THREE.Group()
  head.position.set(0.65, 2.8, 0)
  model.add(head)

  const chassis = reg.box(head, [4.05, 0.15, 3.4], [0, -1, 0], frame)
  chassis.userData.part = 'shell'
  hits.push(chassis)

  for (const x of [-1.94, 1.94]) {
    for (const z of [-1.62, 1.62])
      reg.box(head, [0.1, 1.95, 0.1], [x, 0, z], silver)
  }

  // 背板与动态槽位金手指连接器
  reg.box(head, [3.7, 1.6, 0.12], [0, -0.05, -1.45], green)
  for (let i = 0; i < cards.length; i++) {
    const slotX = getSlotX(i, cards.length)
    reg.box(head, [0.18, 1.2, 0.14], [slotX, 0, -1.32], gold)
  }

  // 顶盖 + DUT 接口环 + Pogo 探针阵
  const top = new THREE.Group()
  top.position.y = 1
  head.add(top)
  reg.box(top, [4.12, 0.16, 3.5], [0, 0, 0], coverShell)
  reg.cylinder(top, 1.16, 0.08, [0, 0.13, 0], coverFrame)
  reg.cylinder(top, 0.91, 0.08, [0, 0.19, 0], green)
  reg.box(top, [0.56, 0.13, 0.56], [0, 0.27, 0], black)
  for (let i = 0; i < 32; i++) {
    const angle = (i / 32) * Math.PI * 2
    reg.box(top, [0.065, 0.045, 0.065], [Math.cos(angle) * 0.74, 0.25, Math.sin(angle) * 0.74], gold)
  }
  movable(top, [0, 2.1, -0.1])
  pickable(top, 'shell')

  // 前面板
  const face = new THREE.Group()
  face.position.z = 1.76
  head.add(face)
  reg.box(face, [4.12, 1.94, 0.13], [0, 0, 0], coverShell)
  reg.label(face, `PROXIMA / ${title}`.slice(0, 32), [0, 0.43, 0.075], 2.95)
  reg.box(face, [2.9, 0.038, 0.025], [0, 0.06, 0.08], teal)
  for (let i = 0; i < 13; i++)
    reg.box(face, [0.04, 0.42, 0.03], [-1.2 + i * 0.2, -0.45, 0.08], coverFrame)
  movable(face, [0, -1.05, 2.2])
  pickable(face, 'shell')

  // 左右侧板
  for (const side of [-1, 1] as const) {
    const cover = new THREE.Group()
    cover.position.x = side * 2.05
    head.add(cover)
    reg.box(cover, [0.12, 1.95, 3.45], [0, 0, 0], coverShell)
    for (let i = 0; i < 8; i++)
      reg.box(cover, [0.14, 0.55, 0.045], [side * 0.02, -0.15, -0.8 + i * 0.22], coverFrame)
    movable(cover, [side * 1.5, 0.1, 0])
    pickable(cover, 'shell')
  }

  // 3. 动态仪器板卡 / 盲板（根据真实槽位数量居中排布）
  cards.forEach((card, index) => {
    const group = new THREE.Group()
    const slotX = getSlotX(index, cards.length)
    group.position.set(slotX, -0.02, -0.03)
    head.add(group)

    const accent = new THREE.Color(card.color)
    const slotTag = String(card.subSlot).padStart(2, '0')

    if (card.isFiller) {
      // 空槽位盲板：简洁风道挡板，无 PCB 与散热鳍片
      const plateMat = reg.material('#4b5864', 0.6, 0.52)
      cardVisuals.set(card.id, { material: plateMat, accent, isFiller: true })
      reg.box(group, [0.085, 1.58, 0.09], [0, 0, 1.28], plateMat)
      reg.box(group, [0.04, 1.38, 0.42], [0, 0, 1.02], frame)
      for (const y of [-0.64, 0.64])
        reg.box(group, [0.11, 0.08, 0.14], [0, y, 1.37], black)
      reg.slotBadge(group, slotTag, [0, 0, 1.328], 0.076, 0.095, '#2b3640')
    }
    else {
      // 已装配仪器板卡：PCB、前面板、独立色标灯条、上下拔插拉手、清晰槽号标牌与散热器
      const pcb = reg.material(index % 3 === 2 ? '#1f645c' : '#185947', 0.25, 0.58)
      cardVisuals.set(card.id, { material: pcb, accent, isFiller: false })
      reg.box(group, [0.055, 1.48, 2.5], [0, 0, 0], pcb)
      reg.box(group, [0.09, 1.6, 0.09], [0, 0, 1.28], silver)
      // 色标条与上下拉手错开 Y 坐标并略窄于拉手，彻底避免共面 Z-fighting
      reg.box(group, [0.098, 0.24, 0.05], [0, 0.34, 1.345], reg.material(card.color, 0.35, 0.35))
      for (const y of [-0.64, 0.64])
        reg.box(group, [0.115, 0.085, 0.145], [0, y, 1.38], black)
      reg.slotBadge(group, slotTag, [0, -0.04, 1.328], 0.082, 0.102)
      reg.box(group, [0.09, 1.15, 0.12], [0, 0, -1.22], gold)
      for (let j = 0; j < 3; j++) {
        reg.box(group, [0.07, 0.34, 0.38], [0.07, 0.1, -0.77 + j * 0.68], black)
        for (let fin = 0; fin < 5; fin++)
          reg.box(group, [0.14, 0.36, 0.025], [0.13, 0.1, -0.93 + j * 0.68 + fin * 0.068], silver)
        reg.box(group, [0.065, 0.16, 0.13], [0.07, -0.42, -0.67 + j * 0.64], gold)
        reg.box(group, [0.04, 0.16, 0.22], [-0.045, 0.42, -0.67 + j * 0.64], black)
      }
    }

    const spreadOffset = cards.length > 1 ? (index - (cards.length - 1) / 2) * 0.12 : 0
    movable(group, [spreadOffset, 0.14, 0.52 + (index % 2) * 0.14], card.id)
    pickable(group, card.id)
  })

  // 4. 舞台地面、网格与三点照明
  const floorMaterial = reg.material('#15242e', 0.1, 0.85)
  const floor = reg.box(scene, [200, 0.1, 200], [0, -0.2, 0], floorMaterial)
  floor.castShadow = false

  let grid: THREE.GridHelper | undefined
  const rebuildGrid = (dark: boolean) => {
    if (grid) {
      scene.remove(grid)
      grid.geometry.dispose()
      for (const mat of [grid.material].flat()) mat.dispose()
    }
    grid = new THREE.GridHelper(24, 48, dark ? '#344a54' : '#9fb0ba', dark ? '#20333e' : '#c6d2d9')
    grid.position.y = -0.14
    scene.add(grid)
  }
  rebuildGrid(true)

  scene.add(new THREE.HemisphereLight('#dcefff', '#53645e', 2.4))
  const key = new THREE.DirectionalLight('#ffffff', 4.4)
  key.position.set(2, 9, 7)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -10
  key.shadow.camera.right = 10
  key.shadow.camera.top = 10
  key.shadow.camera.bottom = -10
  key.shadow.bias = -0.0005
  key.shadow.normalBias = 0.025
  scene.add(key)

  const rim = new THREE.DirectionalLight('#8acbd5', 2.9)
  rim.position.set(-6, 5, -4)
  scene.add(rim)

  // 5. 射线拾取、悬停反馈与相机平滑过渡
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let down = { x: 0, y: 0 }
  let isDragging = false
  let hoveredPart: string | null = null
  let currentView: CameraView = 'iso'
  let dirty = true
  let disposed = false
  let onscreen = true
  let lastTime = 0
  let lastDark = true
  let transitionActive = false
  const targetCameraPos = new THREE.Vector3()
  const targetControlsTarget = new THREE.Vector3()
  const destination = new THREE.Vector3()
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const markDirty = () => {
    dirty = true
  }
  const cancelTransition = () => {
    transitionActive = false
  }
  controls.addEventListener('change', markDirty)
  controls.addEventListener('start', cancelTransition)

  const updateCursor = () => {
    if (isDragging)
      canvas.style.cursor = 'grabbing'
    else if (hoveredPart)
      canvas.style.cursor = 'pointer'
    else
      canvas.style.cursor = 'grab'
  }

  const pickAt = (clientX: number, clientY: number): string | null => {
    const rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height)
      return null
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(hits, false)[0]
    return hit ? (hit.object.userData.part as string) : null
  }

  const refreshVisualMaterials = () => {
    const activeHover = state.hovered ?? hoveredPart
    const errorSet = state.errorIds?.length ? new Set(state.errorIds) : null
    for (const [id, visual] of cardVisuals) {
      const hasError = Boolean(errorSet?.has(id))
      if (id === state.selected) {
        if (hasError) {
          visual.material.emissive.set('#ef4444')
          visual.material.emissiveIntensity = 0.42
        }
        else {
          visual.material.emissive.copy(visual.accent)
          visual.material.emissiveIntensity = visual.isFiller ? 0.25 : 0.34
        }
      }
      else if (id === activeHover) {
        if (hasError) {
          visual.material.emissive.set('#ef4444')
          visual.material.emissiveIntensity = 0.32
        }
        else {
          visual.material.emissive.copy(visual.accent)
          visual.material.emissiveIntensity = visual.isFiller ? 0.14 : 0.18
        }
      }
      else if (hasError) {
        visual.material.emissive.set('#dc2626')
        visual.material.emissiveIntensity = 0.24
      }
      else {
        visual.material.emissive.set('#000000')
        visual.material.emissiveIntensity = 0
      }
    }

    const shellOpacity = state.xray ? 0.2 : 1
    for (const mat of shellMaterials) {
      mat.transparent = state.xray
      mat.opacity = shellOpacity
      mat.depthWrite = !state.xray
      mat.needsUpdate = true
    }
    dirty = true
  }

  const onDown = (event: PointerEvent) => {
    if (event.button !== 0)
      return
    down = { x: event.clientX, y: event.clientY }
    isDragging = true
    updateCursor()
  }

  const onMove = (event: PointerEvent) => {
    if (isDragging)
      return
    const part = pickAt(event.clientX, event.clientY)
    if (part !== hoveredPart) {
      hoveredPart = part
      updateCursor()
      refreshVisualMaterials()
      onHover?.(part)
    }
  }

  const onLeave = () => {
    isDragging = false
    if (hoveredPart !== null) {
      hoveredPart = null
      refreshVisualMaterials()
      onHover?.(null)
    }
    updateCursor()
  }

  const onUp = (event: PointerEvent) => {
    isDragging = false
    updateCursor()
    if (event.button !== 0 || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6)
      return
    const part = pickAt(event.clientX, event.clientY)
    if (part)
      onPick(part)
  }

  const onDblClick = () => {
    setView(currentView)
  }

  const onLost = (event: Event) => {
    event.preventDefault()
    onError()
  }

  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('dblclick', onDblClick)
  canvas.addEventListener('webglcontextlost', onLost)

  const syncSize = () => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height)
      return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    dirty = true
  }

  const resize = new ResizeObserver(syncSize)
  resize.observe(host)
  syncSize()

  const intersection = new IntersectionObserver(([entry]) => {
    onscreen = entry?.isIntersecting ?? false
  })
  intersection.observe(host)

  function setView(view: CameraView, instant = false) {
    currentView = view
    const preset = getCameraPreset(view, state.expansion > 0)
    targetCameraPos.set(...preset.pos)
    targetControlsTarget.set(...preset.target)
    if (instant || motion.matches) {
      camera.position.copy(targetCameraPos)
      controls.target.copy(targetControlsTarget)
      controls.update()
      transitionActive = false
    }
    else {
      transitionActive = true
    }
    dirty = true
  }

  setView('iso', true)

  renderer.setAnimationLoop((time) => {
    if (disposed || document.hidden || !onscreen) {
      lastTime = time
      return
    }
    const delta = Math.min((time - lastTime) / 1000, 0.05)
    lastTime = time
    const alpha = motion.matches ? 1 : 1 - Math.exp(-delta * 8.5)

    for (const part of moving) {
      destination.copy(part.origin).addScaledVector(part.offset, state.expansion)
      if (part.card && part.card === state.selected)
        destination.z += 3.15 * Math.max(state.expansion, 0.85)
      if (part.object.position.distanceToSquared(destination) > 0.000001) {
        part.object.position.lerp(destination, alpha)
        dirty = true
      }
    }

    if (transitionActive) {
      camera.position.lerp(targetCameraPos, alpha)
      controls.target.lerp(targetControlsTarget, alpha)
      dirty = true
      if (
        camera.position.distanceToSquared(targetCameraPos) < 0.0004
        && controls.target.distanceToSquared(targetControlsTarget) < 0.0004
      ) {
        camera.position.copy(targetCameraPos)
        controls.target.copy(targetControlsTarget)
        transitionActive = false
      }
    }

    const autoRotate = state.rotate && !motion.matches
    controls.enableDamping = !transitionActive
    controls.autoRotate = autoRotate
    controls.autoRotateSpeed = 0.7
    if (autoRotate)
      dirty = true
    controls.update(delta)

    if (dirty) {
      renderer.render(scene, camera)
      dirty = false
    }
  })

  return {
    setView(view: CameraView) {
      setView(view, false)
    },
    update(next: InspectorSceneState) {
      Object.assign(state, next)
      if (state.dark !== lastDark) {
        lastDark = state.dark
        rebuildGrid(state.dark)
      }
      const stageColor = state.dark ? '#15242e' : '#e8eef2'
      scene.background = new THREE.Color(stageColor)
      floorMaterial.color.set(stageColor)
      scene.fog = new THREE.Fog(stageColor, 20, 48)
      refreshVisualMaterials()
    },
    dispose() {
      disposed = true
      renderer.setAnimationLoop(null)
      resize.disconnect()
      intersection.disconnect()
      controls.removeEventListener('change', markDirty)
      controls.removeEventListener('start', cancelTransition)
      controls.dispose()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('dblclick', onDblClick)
      canvas.removeEventListener('webglcontextlost', onLost)
      if (grid) {
        grid.geometry.dispose()
        for (const mat of [grid.material].flat()) mat.dispose()
      }
      reg.dispose()
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
