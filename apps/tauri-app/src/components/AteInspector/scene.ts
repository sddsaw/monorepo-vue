import type { CameraView } from './model'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { instrumentCards } from './model'

interface InspectorState { expansion: number, selected: string | null, rotate: boolean, dark: boolean }
interface MovingPart { object: THREE.Object3D, origin: THREE.Vector3, offset: THREE.Vector3, card?: string }

/** 独立持有所有 GPU 资源；关闭面板时由 Vue 调用 dispose。 */
export function createAteScene(host: HTMLElement, onPick: (id: string) => void, onError: () => void) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.35
  const canvas = renderer.domElement
  canvas.setAttribute('aria-label', 'ATE 三维模型。拖动旋转，滚轮缩放；也可使用左侧板卡列表操作。')
  canvas.setAttribute('role', 'img')
  canvas.style.touchAction = 'none'
  host.appendChild(canvas)
  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 100)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.09
  controls.minDistance = 8
  controls.maxDistance = 23
  controls.maxPolarAngle = Math.PI * 0.48
  controls.target.set(-0.4, 2.6, 0)
  const state: InspectorState = { expansion: 0, selected: null, rotate: false, dark: true }
  const moving: MovingPart[] = []
  const hits: THREE.Mesh[] = []
  const selectionMaterials = new Map<string, THREE.MeshStandardMaterial>()
  const geometries = new Set<THREE.BufferGeometry>()
  const materials = new Set<THREE.Material>()
  const textures = new Set<THREE.Texture>()
  const model = new THREE.Group()
  scene.add(model)
  const material = (color: string, metalness = 0.45, roughness = 0.45) => {
    const value = new THREE.MeshStandardMaterial({ color, metalness, roughness })
    materials.add(value)
    return value
  }
  const shell = material('#c9d1d9', 0.65, 0.35)
  const frame = material('#293840', 0.7, 0.4)
  const black = material('#111d25', 0.4, 0.6)
  const silver = material('#97a6b1', 0.85, 0.28)
  const gold = material('#d4ac57', 0.8, 0.3)
  const teal = material('#41c5b5', 0.5, 0.3)
  const green = material('#145b47', 0.3, 0.65)
  const box = (parent: THREE.Object3D, size: number[], at: number[], mat: THREE.Material) => {
    const geometry = new THREE.BoxGeometry(size[0], size[1], size[2])
    geometries.add(geometry)
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(at[0]!, at[1]!, at[2]!)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const cylinder = (parent: THREE.Object3D, radius: number, height: number, at: number[], mat: THREE.Material) => {
    const geometry = new THREE.CylinderGeometry(radius, radius, height, 32)
    geometries.add(geometry)
    const mesh = new THREE.Mesh(geometry, mat)
    mesh.position.set(at[0]!, at[1]!, at[2]!)
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
  const label = (parent: THREE.Object3D, text: string, at: number[], width: number) => {
    const image = document.createElement('canvas')
    image.width = 512
    image.height = 100
    const context = image.getContext('2d')!
    context.fillStyle = '#182831'
    context.fillRect(0, 0, 512, 100)
    context.fillStyle = '#dce9ee'
    context.font = '600 40px sans-serif'
    context.textAlign = 'center'
    context.fillText(text, 256, 64)
    const texture = new THREE.CanvasTexture(image)
    texture.colorSpace = THREE.SRGBColorSpace
    textures.add(texture)
    const mat = new THREE.MeshBasicMaterial({ map: texture })
    materials.add(mat)
    const geo = new THREE.PlaneGeometry(width, width * 100 / 512)
    geometries.add(geo)
    const mesh = new THREE.Mesh(geo, mat)
    mesh.position.set(at[0]!, at[1]!, at[2]!)
    parent.add(mesh)
  }
  const movable = (object: THREE.Object3D, offset: number[], card?: string) => {
    moving.push({ object, origin: object.position.clone(), offset: new THREE.Vector3(...offset as [number, number, number]), card })
  }
  const pickable = (group: THREE.Object3D, id: string) => group.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.userData.part = id
      hits.push(object)
    }
  })

  // 支撑机构：底座、立柱、悬臂、测试头旋转轴。
  box(model, [6.8, 0.18, 4.5], [-0.8, 0.09, 0], frame)
  for (const x of [-3.6, 2]) {
    for (const z of [-1.8, 1.8]) cylinder(model, 0.2, 0.16, [x, -0.03, z], black)
  }
  box(model, [1.2, 3.7, 1.6], [-3.2, 2.05, -0.15], shell)
  box(model, [0.7, 3.05, 0.1], [-3.2, 2.15, 0.69], frame)
  box(model, [0.4, 0.07, 0.05], [-3.2, 3.45, 0.76], teal)
  label(model, 'PROXIMA', [-3.2, 2.55, 0.76], 0.65)
  for (let i = 0; i < 9; i++) box(model, [0.56, 0.035, 0.05], [-3.2, 1.05 + i * 0.065, 0.76], black)
  box(model, [2.45, 0.4, 0.58], [-1.85, 1.8, -0.2], silver)
  const axle = cylinder(model, 0.38, 0.8, [-1.45, 2.6, 0], frame)
  axle.rotation.z = Math.PI / 2

  // 测试头：独立外壳、机架、背板；不是厂商精确工程结构。
  const head = new THREE.Group()
  head.position.set(0.65, 2.8, 0)
  model.add(head)
  const chassis = box(head, [4.05, 0.15, 3.4], [0, -1, 0], frame)
  chassis.userData.part = 'shell'
  hits.push(chassis)
  for (const x of [-1.94, 1.94]) {
    for (const z of [-1.62, 1.62]) box(head, [0.1, 1.95, 0.1], [x, 0, z], silver)
  }
  box(head, [3.7, 1.6, 0.12], [0, -0.05, -1.45], green)
  for (let i = 0; i < 8; i++) box(head, [0.19, 1.2, 0.14], [-1.55 + i * 0.44, 0, -1.32], gold)
  const top = new THREE.Group()
  top.position.y = 1
  head.add(top)
  box(top, [4.12, 0.16, 3.5], [0, 0, 0], shell)
  cylinder(top, 1.16, 0.08, [0, 0.13, 0], frame)
  cylinder(top, 0.91, 0.08, [0, 0.19, 0], green)
  box(top, [0.56, 0.13, 0.56], [0, 0.27, 0], black)
  for (let i = 0; i < 32; i++) {
    const a = i / 32 * Math.PI * 2
    box(top, [0.065, 0.045, 0.065], [Math.cos(a) * 0.74, 0.25, Math.sin(a) * 0.74], gold)
  }
  movable(top, [0, 2.1, -0.1])
  pickable(top, 'shell')
  const face = new THREE.Group()
  face.position.z = 1.76
  head.add(face)
  box(face, [4.12, 1.94, 0.13], [0, 0, 0], shell)
  label(face, 'PROXIMA / TEST HEAD', [0, 0.43, 0.075], 2.6)
  box(face, [2.9, 0.038, 0.025], [0, 0.06, 0.08], teal)
  for (let i = 0; i < 13; i++) box(face, [0.04, 0.42, 0.03], [-1.2 + i * 0.2, -0.45, 0.08], frame)
  movable(face, [0, -1.05, 2.2])
  pickable(face, 'shell')
  for (const side of [-1, 1]) {
    const cover = new THREE.Group()
    cover.position.x = side * 2.05
    head.add(cover)
    box(cover, [0.12, 1.95, 3.45], [0, 0, 0], shell)
    for (let i = 0; i < 8; i++) box(cover, [0.14, 0.55, 0.045], [side * 0.02, -0.15, -0.8 + i * 0.22], frame)
    movable(cover, [side * 1.5, 0.1, 0])
    pickable(cover, 'shell')
  }
  // 板卡插在背板上，沿 Z 方向抽出。每张卡有独立模型与拾取 ID。
  instrumentCards.forEach((card, index) => {
    const group = new THREE.Group()
    group.position.set(-1.55 + index * 0.44, -0.02, -0.03)
    head.add(group)
    const pcb = material(index === 2 ? '#246e65' : '#185c49', 0.25, 0.6)
    selectionMaterials.set(card.id, pcb)
    box(group, [0.055, 1.48, 2.5], [0, 0, 0], pcb)
    box(group, [0.09, 1.6, 0.09], [0, 0, 1.28], silver)
    box(group, [0.15, 0.23, 0.08], [0, 0.56, 1.35], material(card.color))
    for (const y of [-0.56, 0.56]) box(group, [0.15, 0.09, 0.16], [0, y, 1.39], black)
    label(group, String(index + 1).padStart(2, '0'), [0, -0.05, 1.34], 0.27)
    box(group, [0.09, 1.15, 0.12], [0, 0, -1.22], gold)
    for (let j = 0; j < 3; j++) {
      box(group, [0.07, 0.34, 0.38], [0.07, 0.1, -0.77 + j * 0.68], black)
      for (let fin = 0; fin < 5; fin++) box(group, [0.14, 0.36, 0.025], [0.13, 0.1, -0.93 + j * 0.68 + fin * 0.068], silver)
      box(group, [0.065, 0.16, 0.13], [0.07, -0.42, -0.67 + j * 0.64], gold)
      box(group, [0.04, 0.16, 0.22], [-0.045, 0.42, -0.67 + j * 0.64], black)
    }
    movable(group, [(index - 3.5) * 0.12, 0.15, 0.55 + (index % 2) * 0.14], card.id)
    pickable(group, card.id)
  })
  const floor = box(scene, [200, 0.1, 200], [0, -0.2, 0], material('#15242e', 0.1, 0.85))
  floor.castShadow = false
  const grid = new THREE.GridHelper(24, 48, '#344a54', '#20333e')
  grid.position.y = -0.14
  scene.add(grid)
  geometries.add(grid.geometry)
  for (const mat of [grid.material].flat()) materials.add(mat)
  scene.add(new THREE.HemisphereLight('#dcefff', '#53645e', 2.5))
  const key = new THREE.DirectionalLight('#ffffff', 4.5)
  key.position.set(2, 9, 7)
  key.castShadow = true
  key.shadow.mapSize.set(2048, 2048)
  key.shadow.camera.left = -10
  key.shadow.camera.right = 10
  key.shadow.camera.top = 10
  key.shadow.camera.bottom = -10
  key.shadow.normalBias = 0.03
  scene.add(key)
  const rim = new THREE.DirectionalLight('#8acbd5', 3)
  rim.position.set(-6, 5, -4)
  scene.add(rim)
  const raycaster = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let down = { x: 0, y: 0 }
  let dirty = true
  const markDirty = () => {
    dirty = true
  }
  controls.addEventListener('change', markDirty)
  let disposed = false
  let onscreen = true
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
  let lastTime = 0
  const destination = new THREE.Vector3()
  const onDown = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY }
  }
  const onUp = (event: PointerEvent) => {
    if (event.button !== 0 || Math.hypot(event.clientX - down.x, event.clientY - down.y) > 6)
      return
    const rect = canvas.getBoundingClientRect()
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, -(event.clientY - rect.top) / rect.height * 2 + 1)
    raycaster.setFromCamera(pointer, camera)
    const hit = raycaster.intersectObjects(hits, false)[0]
    if (hit)
      onPick(hit.object.userData.part as string)
  }
  const onLost = (event: Event) => {
    event.preventDefault()
    onError()
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('webglcontextlost', onLost)
  const resize = new ResizeObserver(() => {
    const width = host.clientWidth
    const height = host.clientHeight
    if (!width || !height)
      return
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    renderer.setSize(width, height)
    dirty = true
  })
  resize.observe(host)
  const intersection = new IntersectionObserver(([entry]) => {
    onscreen = entry?.isIntersecting ?? false
  })
  intersection.observe(host)
  const setView = (view: CameraView) => {
    controls.target.set(-0.25, state.expansion ? 3.1 : 2.5, 0.25)
    camera.position.copy(view === 'front' ? new THREE.Vector3(0, 5, 17) : view === 'top' ? new THREE.Vector3(0, 19, 0.01) : new THREE.Vector3(11, 9, 14))
    controls.update()
  }
  setView('iso')
  renderer.setAnimationLoop((time) => {
    if (disposed || document.hidden || !onscreen) {
      lastTime = time
      return
    }
    const delta = Math.min((time - lastTime) / 1000, 0.05)
    lastTime = time
    const alpha = motion.matches ? 1 : 1 - Math.exp(-delta * 8)
    for (const part of moving) {
      destination.copy(part.origin).addScaledVector(part.offset, state.expansion)
      if (part.card && part.card === state.selected)
        destination.z += 3.2 * state.expansion
      if (part.object.position.distanceToSquared(destination) > 0.000001) {
        part.object.position.lerp(destination, alpha)
        dirty = true
      }
    }
    controls.autoRotate = state.rotate && !motion.matches
    controls.autoRotateSpeed = 0.65
    controls.update(delta)
    if (dirty) {
      renderer.render(scene, camera)
      dirty = false
    }
  })
  return {
    setView,
    update(next: InspectorState) {
      Object.assign(state, next)
      dirty = true
      for (const [id, mat] of selectionMaterials) {
        mat.emissive.set(id === state.selected ? '#36c8b2' : '#000000')
        mat.emissiveIntensity = id === state.selected ? 0.22 : 0
      }
      const floorMaterial = floor.material as THREE.MeshStandardMaterial
      floorMaterial.color.set(state.dark ? '#15242e' : '#dbe3e7')
      scene.fog = new THREE.Fog(state.dark ? '#15242e' : '#dbe3e7', 24, 55)
    },
    dispose() {
      disposed = true
      renderer.setAnimationLoop(null)
      resize.disconnect()
      intersection.disconnect()
      controls.removeEventListener('change', markDirty)
      controls.dispose()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('webglcontextlost', onLost)
      geometries.forEach(geometry => geometry.dispose())
      materials.forEach(mat => mat.dispose())
      textures.forEach(texture => texture.dispose())
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
