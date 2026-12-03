import type { InstrumentCard } from './model'
import type { ResourceRegistry } from './resources'
import * as THREE from 'three'
import { resolveCardLayout } from './layout'

export interface MovingPart {
  object: THREE.Object3D
  origin: THREE.Vector3
  offset: THREE.Vector3
  card?: string
  onMove?: () => void
}

export interface CardVisual {
  material: THREE.MeshStandardMaterial
  accent: THREE.Color
  isFiller: boolean
}

/** 机台固定，连接臂及测试头通过同一个转轴运动。 */
export function buildAteAssembly(reg: ResourceRegistry, cards: InstrumentCard[], title: string) {
  const model = new THREE.Group()
  const moving: MovingPart[] = []
  const hits: THREE.Mesh[] = []
  const cardVisuals = new Map<string, CardVisual>()
  const shellMaterials: THREE.MeshStandardMaterial[] = []
  const placements = resolveCardLayout(cards)
  const groupCount = Math.max(1, ...placements.filter(p => p.row !== 'auxiliary').map(p => p.group + 1))
  // 布局深度随卡槽数量变化；最终外壳尺寸通过测试头缩放统一为长宽高 1200:1000:900。
  const depth = Math.max(3.2, groupCount * 3 * 0.28 + 0.6)
  const caseWidth = 3.68
  const caseHeight = caseWidth * 900 / 1000
  const caseLength = caseWidth * 1200 / 1000
  const shell = reg.material('#c9d1d9', 0.65, 0.35)
  const coverShell = reg.material('#c9d1d9', 0.65, 0.35)
  const frame = reg.material('#293840', 0.7, 0.4)
  const coverFrame = reg.material('#293840', 0.7, 0.4)
  const black = reg.material('#111d25', 0.4, 0.6)
  const silver = reg.material('#97a6b1', 0.85, 0.28)
  const gold = reg.material('#d4ac57', 0.8, 0.3)
  const green = reg.material('#145b47', 0.3, 0.65)
  const orangeSlot = reg.material('#ee943f', 0.3, 0.45)
  const greenSlot = reg.material('#96cf60', 0.3, 0.45)
  const cableMaterials = [reg.material('#e0ac65', 0.15, 0.65), reg.material('#80bcb0', 0.15, 0.65)]
  shellMaterials.push(coverShell, coverFrame)

  const movable = (object: THREE.Object3D, offset: [number, number, number], card?: string) => {
    moving.push({ object, origin: object.position.clone(), offset: new THREE.Vector3(...offset), card })
  }
  const pickable = (group: THREE.Object3D, id: string) => {
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.userData.part = id
        hits.push(object)
      }
    })
  }
  const axle = (parent: THREE.Object3D, radius: number, length: number, at: [number, number, number], mat: THREE.Material) => {
    const mesh = reg.cylinder(parent, radius, length, at, mat)
    mesh.rotation.x = Math.PI / 2
    return mesh
  }

  // 固定机台置于测试头后方，给连接臂的左右翻转与下方抽板留出空间。
  const stand = new THREE.Group()
  stand.name = 'fixed-machine'
  model.add(stand)
  const pivotHeight = 5.6
  const rearZ = -caseLength / 2 - 1.25
  const base = reg.box(stand, [12.4, 0.3, caseLength + 4], [0, 0.15, -0.5], frame)
  base.name = 'machine-base'
  for (const x of [-5.5, 5.5]) {
    for (const z of [rearZ - 0.45, caseLength / 2 + 0.4])
      reg.cylinder(stand, 0.2, 0.16, [x, -0.01, z], black)
  }
  // 加宽、加深机台支柱，前表面与转轴位置保持一致，留出测试头和插拔空间。
  reg.box(stand, [2.1, 5.35, 2.05], [0, 2.9, rearZ - 0.4], shell)
  reg.box(stand, [1.5, 3.7, 0.08], [0, 2.85, rearZ + 0.67], frame)
  reg.label(stand, 'PROXIMA', [0, 3.2, rearZ + 0.72], 1.2)
  for (let i = 0; i < 8; i++)
    reg.box(stand, [1.2, 0.035, 0.04], [0, 1.9 + i * 0.09, rearZ + 0.73], black)
  axle(stand, 0.46, 0.5, [0, pivotHeight, rearZ + 0.8], frame)

  const armPivot = new THREE.Group()
  armPivot.name = 'arm-pivot'
  armPivot.position.set(0, pivotHeight, 0)
  model.add(armPivot)
  const armZ = -caseLength / 2 - 0.55
  axle(armPivot, 0.28, 0.85, [0, 0, armZ - 0.25], silver)
  reg.box(armPivot, [3.4, 0.3, 0.45], [-1.7, 0, armZ], silver)
  reg.box(armPivot, [0.45, 0.55, 0.9], [-3.4, 0, armZ + 0.3], frame)
  axle(armPivot, 0.3, 0.3, [-3.4, 0, -caseLength / 2 - 0.1], silver)

  const head = new THREE.Group()
  head.name = 'test-head'
  head.position.x = -3.4
  // 外壳本体原始尺寸为 3.68 × 2.28 × (depth + 0.36)，顶部接口不计入机箱高度。
  head.scale.set(1, caseHeight / 2.28, caseLength / (depth + 0.36))
  armPivot.add(head)

  // 顶部背板和卡槽保持连接，分解时仅移开外壳、接口盖及底盖。
  const backplane = reg.box(head, [3.4, 0.08, depth], [0, 0.9, 0], green)
  backplane.name = 'connector-backplane'
  reg.box(head, [0.1, 1.9, depth], [0, -0.02, 0], frame)
  for (const side of [-1, 1]) {
    reg.box(head, [0.1, 0.12, depth], [side * 1.65, -0.9, 0], frame)
    const cover = new THREE.Group()
    cover.name = 'case-side'
    cover.position.x = side * 1.78
    head.add(cover)
    reg.box(cover, [0.12, 1.95, depth + 0.12], [0, 0, 0], coverShell)
    for (let i = 0; i < 8; i++)
      reg.box(cover, [0.14, 0.45, 0.045], [side * 0.02, -0.1, -0.8 + i * 0.22], coverFrame)
    movable(cover, [side * 1.15, 0, 0])
    pickable(cover, 'shell')
  }
  const bottom = new THREE.Group()
  bottom.name = 'bottom-cover'
  bottom.position.y = -1.04
  head.add(bottom)
  reg.box(bottom, [3.65, 0.1, depth + 0.12], [0, 0, 0], coverShell)
  // 底盖移向侧边，同时避开竖直插拔路径和默认视角中的选中板卡。
  movable(bottom, [4.5, -0.15, 0])
  pickable(bottom, 'shell')

  const top = new THREE.Group()
  top.name = 'case-top'
  top.position.y = 1.12
  head.add(top)
  reg.box(top, [3.65, 0.14, depth + 0.15], [0, 0, 0], coverShell)
  reg.cylinder(top, 1.05, 0.18, [0, 0.15, 0], coverFrame)
  reg.cylinder(top, 0.84, 0.08, [0, 0.28, 0], green)
  reg.box(top, [0.5, 0.12, 0.5], [0, 0.37, 0], black)
  for (let i = 0; i < 32; i++) {
    const angle = i / 32 * Math.PI * 2
    reg.box(top, [0.05, 0.04, 0.05], [Math.cos(angle) * 0.7, 0.34, Math.sin(angle) * 0.7], gold)
  }
  // 两块板之间布置连接器矩阵，线缆从固定背板接到圆形接口下方。
  const cables: { mesh: THREE.Mesh, x: number, z: number }[] = []
  const matrix = new THREE.Group()
  matrix.name = 'connector-matrix'
  head.add(matrix)
  const upperMatrix = new THREE.Group()
  upperMatrix.name = 'upper-connector-matrix'
  top.add(upperMatrix)
  for (let row = 0; row < 5; row++) {
    for (let column = 0; column < 5; column++) {
      const x = (column - 2) * 0.3
      const z = (row - 2) * 0.3
      const socket = reg.box(matrix, [0.14, 0.044, 0.14], [x, 0.962, z], black)
      socket.name = `matrix-connector:${row}:${column}`
      reg.box(upperMatrix, [0.14, 0.04, 0.14], [x, -0.09, z], black)
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), cableMaterials[(row + column) % 2])
      mesh.name = `matrix-cable:${row}:${column}`
      head.add(mesh)
      cables.push({ mesh, x, z })
    }
  }
  movable(top, [0, 1.2, 0])
  const topMotion = moving[moving.length - 1]!
  pickable(top, 'shell')

  const updateCables = () => {
    for (const cable of cables) {
      const lift = top.position.y - 1.12
      const { x, z, mesh } = cable
      const start = new THREE.Vector3(x, 0.984, z)
      const end = new THREE.Vector3(x, top.position.y - 0.11, z)
      const curve = new THREE.QuadraticBezierCurve3(start, new THREE.Vector3(x + lift * 0.035, (start.y + end.y) / 2, z), end)
      const geometry = new THREE.TubeGeometry(curve, 12, 0.025, 6, false)
      reg.geometries.delete(mesh.geometry)
      mesh.geometry.dispose()
      mesh.geometry = geometry
      reg.geometries.add(geometry)
    }
  }
  topMotion.onMove = updateCables

  for (const side of [-1, 1]) {
    const face = new THREE.Group()
    face.name = 'case-face'
    face.position.z = side * (depth / 2 + 0.12)
    head.add(face)
    reg.box(face, [3.65, 1.95, 0.12], [0, 0, 0], coverShell)
    if (side === 1) {
      reg.label(face, `PROXIMA / ${title}`.slice(0, 32), [0, 0.42, 0.065], 2.8)
      reg.label(face, 'LEFT  MVS / MIO     |     RIGHT  MIO / MVS / MIO', [0, -0.4, 0.065], 2.9)
    }
    // 前面板向左前方展开，背板向后退，避免遮挡板卡及机台支柱。
    movable(face, side === 1 ? [-3.3, 0, 1.6] : [0, 0, -1.6])
    pickable(face, 'shell')
  }

  const auxiliary = placements.filter(p => p.row === 'auxiliary')
  for (const placement of placements) {
    const { card, row, lane } = placement
    const group = new THREE.Group()
    group.name = `card:${card.id}`
    group.userData.placement = placement.label
    if (row === 'auxiliary') {
      group.position.set((lane - (auxiliary.length - 1) / 2) * Math.min(0.35, 2.6 / Math.max(1, auxiliary.length)), -0.05, -depth / 2 + 0.16)
    }
    else {
      // 同一深度位置一左一右；前后间距随 JSON 配置的板卡组数延展。
      const laneCount = groupCount * (row === 'left' ? 2 : 3)
      group.position.set(row === 'left' ? -0.8 : 0.8, -0.05, depth / 2 - 0.42 - lane * ((depth - 1.05) / Math.max(1, laneCount - 1)))
    }
    head.add(group)
    const pcb = reg.material(card.isFiller ? '#4b5864' : '#246858', card.isFiller ? 0.6 : 0.25, 0.58)
    cardVisuals.set(card.id, { material: pcb, accent: new THREE.Color(card.color), isFiller: card.isFiller })
    if (row === 'auxiliary') {
      reg.box(group, [0.06, 1.55, 0.28], [0, 0, 0], pcb)
      reg.box(head, [0.11, 0.12, 0.3], [group.position.x, 0.82, group.position.z], black)
      reg.slotBadge(group, String(card.subSlot).padStart(2, '0'), [0, -0.55, 0.151], 0.12, 0.16)
    }
    else {
      // 左右镜像台阶轮廓，板面位于 XY 平面、厚度沿 Z。
      const mirror = row === 'left' ? 1 : -1
      const shape = new THREE.Shape()
      const outline = [[-0.72, -0.82], [0.58, -0.82], [0.58, 0.75], [-0.3, 0.75], [-0.3, -0.16], [-0.72, -0.16]]
      outline.forEach(([x, y], index) => {
        if (index === 0)
          shape.moveTo(x! * mirror, y!)
        else
          shape.lineTo(x! * mirror, y!)
      })
      shape.closePath()
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: 0.055, bevelEnabled: false })
      geometry.translate(0, 0, -0.0275)
      reg.geometries.add(geometry)
      const board = new THREE.Mesh(geometry, pcb)
      board.castShadow = true
      board.receiveShadow = true
      group.add(board)
      for (let i = 0; i < 3; i++) {
        const connectorX = mirror * (-0.17 + i * 0.28)
        reg.box(head, [0.19, 0.1, 0.12], [group.position.x + connectorX, 0.8, group.position.z], row === 'left' ? orangeSlot : greenSlot)
        if (!card.isFiller)
          reg.box(group, [0.15, 0.08, 0.065], [connectorX, 0.74, 0], gold)
      }
      reg.box(group, [1.2, 0.07, 0.09], [mirror * -0.06, -0.82, 0], silver)
      reg.box(group, [0.3, 0.08, 0.15], [0, -0.9, 0], black)
      reg.label(group, `${row === 'left' ? 'L' : 'R'}${placement.group + 1}.${placement.position + 1} ${card.moduleType}`, [mirror * 0.12, -0.58, 0.041], 0.7)
      reg.slotBadge(group, String(card.subSlot).padStart(2, '0'), [mirror * -0.48, -0.52, 0.041], 0.14, 0.18)
      if (!card.isFiller) {
        reg.box(group, [0.35, 0.32, 0.06], [mirror * 0.14, 0.25, 0.07], black)
        for (let fin = 0; fin < 5; fin++)
          reg.box(group, [0.36, 0.025, 0.09], [mirror * 0.14, 0.1 + fin * 0.075, 0.12], silver)
        reg.box(group, [0.18, 0.18, 0.04], [mirror * 0.13, -0.2, 0.07], reg.material(card.color))
      }
    }
    movable(group, [0, 0, 0], card.id)
    pickable(group, card.id)
  }

  updateCables()

  return { model, armPivot, head, moving, hits, cardVisuals, shellMaterials, depth: caseLength }
}
