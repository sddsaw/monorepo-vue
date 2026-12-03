import type { MovingPart } from './assembly-scene'
import * as THREE from 'three'

export interface AssemblyPose {
  flip: number
  expansion: number
  selected: string | null
}

/** 动画进度独立于渲染，确保开盖/抽板与回板/合盖按相反顺序执行。 */
export function createAssemblyMotion(armPivot: THREE.Object3D, moving: MovingPart[]) {
  let flip = 0
  let expansion = 0
  const extractionAmounts = new Map<string, number>()
  const destination = new THREE.Vector3()
  const approach = (current: number, target: number, alpha: number) => {
    const next = THREE.MathUtils.lerp(current, target, alpha)
    return Math.abs(next - target) < 0.0001 ? target : next
  }

  return {
    get flipAngle() { return Math.round(flip / Math.PI * 180) },
    step(pose: AssemblyPose, delta: number, reducedMotion = false) {
      let changed = false
      const alpha = reducedMotion ? 1 : 1 - Math.exp(-delta * 5)
      const nextFlip = approach(flip, THREE.MathUtils.clamp(pose.flip, 0, 1) * Math.PI, reducedMotion ? 1 : 1 - Math.exp(-delta * 4))
      if (flip !== nextFlip) {
        flip = nextFlip
        // 负 Z 轴旋转令左侧测试头沿上方弧线运动至右侧，接口面同时朝下。
        armPivot.rotation.z = -flip
        changed = true
      }
      expansion = approach(expansion, THREE.MathUtils.clamp(pose.expansion, 0, 1), alpha)
      for (const part of moving) {
        // 外壳先平缓展开，卡槽中的板卡保持原位；选中板卡在开盖后再抽出。
        // 收回时同一进度倒放，确保板卡完全归位后才合盖。
        const amount = part.card
          ? THREE.MathUtils.smoothstep(expansion, 0.7, 1)
          : THREE.MathUtils.smoothstep(expansion, 0, 0.7)
        destination.copy(part.origin).addScaledVector(part.offset, amount)
        if (part.card) {
          const target = part.card === pose.selected ? 1 : 0
          const extraction = approach(extractionAmounts.get(part.card) ?? 0, target, alpha)
          extractionAmounts.set(part.card, extraction)
          // 所有插拔位移均为测试头自身 -Y 方向，随父转轴一起翻转。
          destination.y -= 2.05 * amount * extraction
        }
        if (!part.object.position.equals(destination)) {
          part.object.position.copy(destination)
          part.onMove?.()
          changed = true
        }
      }
      return changed
    },
  }
}
