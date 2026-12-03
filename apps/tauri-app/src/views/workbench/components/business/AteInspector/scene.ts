import type { CameraView, InstrumentCard } from './model'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildAteAssembly } from './assembly-scene'
import { createAssemblyMotion } from './motion'
import { createRegistry } from './resources'

export interface InspectorSceneState {
  expansion: number
  flip: number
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

function getCameraPreset(view: CameraView): { pos: [number, number, number], target: [number, number, number] } {
  const target: [number, number, number] = [0, 5.1, 0]
  switch (view) {
    case 'front':
      return { pos: [0, 7.2, 22], target }
    case 'top':
      return { pos: [0, 26, 0.05], target }
    case 'side':
      return { pos: [23, 7.5, 0.1], target }
    default:
      return { pos: [11, 10.5, 19], target }
  }
}

/** 独立持有所有 GPU 资源；组件卸载或重建场景时由 Vue 调用 dispose。 */
export function createAteScene(host: HTMLElement, options: AteSceneOptions) {
  const { cards, title, onPick, onHover, onError } = options
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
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
  controls.minDistance = 8
  controls.maxDistance = 65
  controls.maxPolarAngle = Math.PI * 0.68

  const reg = createRegistry()
  const state: InspectorSceneState = {
    expansion: 0,
    flip: 0,
    selected: null,
    hovered: null,
    rotate: false,
    xray: false,
    dark: true,
  }

  const { model, armPivot, moving, hits, cardVisuals, shellMaterials, depth } = buildAteAssembly(reg, cards, title)
  scene.add(model)
  const assemblyMotion = createAssemblyMotion(armPivot, moving)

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
  key.position.set(2, 13, 7)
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
    setView(currentView, true)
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
    const preset = getCameraPreset(view)
    targetCameraPos.set(...preset.pos)
    targetControlsTarget.set(...preset.target)
    // 同时容纳左右两个端点、翻转弧线和随配置增长的测试头深度。
    const fit = Math.max(1, 1.2 / camera.aspect, (depth + 7) / 11)
    targetCameraPos.sub(targetControlsTarget).multiplyScalar(fit).add(targetControlsTarget)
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

    if (assemblyMotion.step(state, delta, motion.matches))
      dirty = true
    canvas.dataset.flipAngle = String(assemblyMotion.flipAngle)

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
      scene.fog = new THREE.Fog(stageColor, 40, 100)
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
