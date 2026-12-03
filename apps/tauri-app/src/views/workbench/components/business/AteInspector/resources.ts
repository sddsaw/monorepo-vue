import * as THREE from 'three'

export interface ResourceRegistry {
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

export function createRegistry(): ResourceRegistry {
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
