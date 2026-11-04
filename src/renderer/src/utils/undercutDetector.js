/**
 * undercutDetector.js
 * 倒凹（Undercut）检测算法
 *
 * 坐标约定：Y 轴朝上，摄像机从 +Y 俯视牙弓
 * 插入方向（Path of Insertion）：(0, +1, 0)
 *
 * 算法：
 *   每个顶点沿 +Y 方向发射射线，若命中模型自身其他三角面
 *   → 该顶点被上方几何遮挡 → 倒凹
 *   深度 = 命中点 Y - 顶点 Y（单位与模型一致，通常 mm）
 *
 * ⚠️  关键：必须用 THREE.DoubleSide 材质
 *   顶盖/悬突的内侧面法线朝下，Three.js 默认只命中正面，
 *   DoubleSide 才能让从下往上的射线命中这些背面三角形
 */

import * as THREE from 'three'
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'

// 挂载 BVH 加速射线到 Mesh 原型（幂等，重复调用无害）
THREE.Mesh.prototype.raycast = acceleratedRaycast

// ─── 顶点去重（STL 等 non-indexed 几何） ─────────────────────────────────────

/**
 * 将 non-indexed 几何的重复顶点合并，返回 indexed 几何
 * STL 每个三角形有 3 个独立顶点，不去重的话顶点数 = 面数×3，极大浪费
 */
function mergeVertices(geo, precision = 1e-6) {
  const posAttr = geo.attributes.position
  const count = posAttr.count
  const scale = 1 / precision

  const uniqueVerts = []
  const keyToIdx = new Map()
  const newIndices = []

  for (let i = 0; i < count; i++) {
    const x = posAttr.getX(i)
    const y = posAttr.getY(i)
    const z = posAttr.getZ(i)
    const key = `${Math.round(x * scale)},${Math.round(y * scale)},${Math.round(z * scale)}`
    if (!keyToIdx.has(key)) {
      keyToIdx.set(key, uniqueVerts.length / 3)
      uniqueVerts.push(x, y, z)
    }
    newIndices.push(keyToIdx.get(key))
  }

  const newGeo = new THREE.BufferGeometry()
  newGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(uniqueVerts), 3))
  newGeo.setIndex(newIndices)
  newGeo.computeVertexNormals()
  return newGeo
}

// ─── 核心检测 ─────────────────────────────────────────────────────────────────

/**
 * 检测 BufferGeometry 的倒凹
 *
 * @param {THREE.BufferGeometry} geometry  - 场景中已加载的几何体
 * @param {object} [options]
 * @param {THREE.Vector3} [options.insertionDir]  插入方向，默认 (0,1,0)
 * @param {number}        [options.rayOffset]     自相交偏移，默认 0.005（mm）
 * @param {boolean}       [options.deduplicate]   是否自动去重，默认 true
 *
 * @returns {{
 *   undercutIndices: Uint32Array,  倒凹顶点索引
 *   depths: Float32Array,          每顶点倒凹深度（非倒凹为 0）
 *   totalVertices: number,
 *   undercutCount: number,
 * }}
 */
export function detectUndercuts(geometry, options = {}) {
  const { insertionDir = new THREE.Vector3(0, 1, 0), rayOffset = 0.005, deduplicate = true } = options

  // 1. 准备 indexed 几何
  let workGeo = geometry.clone()
  if (!workGeo.index) {
    workGeo = deduplicate
      ? mergeVertices(workGeo)
      : (() => {
          const n = workGeo.attributes.position.count
          const raw = new Uint32Array(n).map((_, i) => i)
          workGeo.setIndex(new THREE.BufferAttribute(raw, 1))
          return workGeo
        })()
  }

  // 2. 构建 BVH
  workGeo.computeBoundsTree = computeBoundsTree
  workGeo.disposeBoundsTree = disposeBoundsTree
  workGeo.computeBoundsTree({ maxLeafSize: 10 })

  // 3. ⚡ DoubleSide 材质 — 让射线命中背面面片（法线朝下的顶盖/悬突）
  const mesh = new THREE.Mesh(workGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))

  // 4. 射线 & 结果
  const posAttr = workGeo.attributes.position
  const vertexCount = posAttr.count
  const depths = new Float32Array(vertexCount)
  const undercutList = []

  const rayDir = insertionDir.clone().normalize()
  const raycaster = new THREE.Raycaster()
  raycaster.firstHitOnly = true // BVH 优化：只返回最近命中
  raycaster.near = rayOffset
  raycaster.far = Infinity

  const origin = new THREE.Vector3()

  for (let i = 0; i < vertexCount; i++) {
    origin.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i))
    origin.addScaledVector(rayDir, rayOffset) // 偏移起点防自相交

    raycaster.set(origin, rayDir)
    const hits = []
    mesh.raycast(raycaster, hits)

    if (hits.length > 0) {
      // 投影到插入轴，计算深度
      const hitProj = hits[0].point.dot(rayDir)
      const vtxProj = posAttr.getX(i) * rayDir.x + posAttr.getY(i) * rayDir.y + posAttr.getZ(i) * rayDir.z
      const depth = hitProj - vtxProj
      if (depth > 0) {
        depths[i] = depth
        undercutList.push(i)
      }
    }
  }

  // 5. 释放 BVH
  workGeo.disposeBoundsTree()

  return {
    undercutIndices: new Uint32Array(undercutList),
    depths,
    totalVertices: vertexCount,
    undercutCount: undercutList.length
  }
}

/**
 * 将倒凹结果应用为顶点色，叠加到已有 geometry 上
 * 方便直接在 Three.js 场景中可视化
 *
 * @param {THREE.BufferGeometry} geometry   场景中的几何体（需与检测时同一份）
 * @param {Uint32Array}          undercutIndices
 * @param {Float32Array}         depths
 * @param {object}               [options]
 * @param {THREE.Color}          [options.safeColor]    安全区颜色，默认牙本质白
 * @param {THREE.Color}          [options.undercutColor] 最深倒凹颜色，默认警示红
 */
export function applyUndercutColors(geometry, undercutIndices, depths, options = {}) {
  const { safeColor = new THREE.Color(0xf5f0e8), undercutColor = new THREE.Color(0xff3b30) } = options

  const posAttr = geometry.attributes.position
  const count = posAttr.count
  const colors = new Float32Array(count * 3)

  // 先全部填充安全色
  for (let i = 0; i < count; i++) {
    colors[i * 3] = safeColor.r
    colors[i * 3 + 1] = safeColor.g
    colors[i * 3 + 2] = safeColor.b
  }

  // 找最大深度，用于归一化
  let maxDepth = 0
  for (const idx of undercutIndices) {
    if (depths[idx] > maxDepth) maxDepth = depths[idx]
  }

  // 倒凹顶点按深度插值上色（浅 → 橙，深 → 红）
  const shallowColor = new THREE.Color(0xff9500) // 橙色
  const tmp = new THREE.Color()
  for (const idx of undercutIndices) {
    const t = maxDepth > 0 ? depths[idx] / maxDepth : 1
    tmp.lerpColors(shallowColor, undercutColor, t)
    colors[idx * 3] = tmp.r
    colors[idx * 3 + 1] = tmp.g
    colors[idx * 3 + 2] = tmp.b
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))
  return geometry
}
