/**
 * undercutWorker.js
 * Web Worker — 后台执行倒凹检测，保持主线程/UI 不卡顿
 *
 * 消息协议：
 *
 * 主线程 → Worker  (postMessage)
 * {
 *   type: 'DETECT',
 *   payload: {
 *     positions: Float32Array,   顶点坐标 (flat: x0,y0,z0, x1,y1,z1, ...)
 *     indices:   Uint32Array | null,  面索引（null = non-indexed）
 *     insertionDir: { x, y, z }, 插入方向，默认 (0,1,0)
 *     rayOffset: number,         自相交偏移，默认 0.005
 *   }
 * }
 *
 * Worker → 主线程  (postMessage)
 * 进度：{ type: 'PROGRESS', payload: { percent: number } }
 * 完成：{ type: 'DONE',     payload: { undercutIndices, depths, totalVertices, undercutCount } }
 * 错误：{ type: 'ERROR',    payload: { message: string } }
 *
 * 注意：Transferable 传输 ArrayBuffer 零拷贝，大模型也不卡
 */

import * as THREE from 'three'
import { computeBoundsTree, disposeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh'

THREE.Mesh.prototype.raycast = acceleratedRaycast

// ─── 顶点去重 ────────────────────────────────────────────────────────────────

function mergeVertices(positions, precision = 1e-6) {
  const scale = 1 / precision
  const uniqueVerts = []
  const keyToIdx = new Map()
  const newIndices = []
  const count = positions.length / 3

  for (let i = 0; i < count; i++) {
    const x = positions[i * 3],
      y = positions[i * 3 + 1],
      z = positions[i * 3 + 2]
    const key = `${Math.round(x * scale)},${Math.round(y * scale)},${Math.round(z * scale)}`
    if (!keyToIdx.has(key)) {
      keyToIdx.set(key, uniqueVerts.length / 3)
      uniqueVerts.push(x, y, z)
    }
    newIndices.push(keyToIdx.get(key))
  }

  return {
    positions: new Float32Array(uniqueVerts),
    indices: new Uint32Array(newIndices)
  }
}

// ─── 主检测逻辑 ──────────────────────────────────────────────────────────────

function runDetection({ positions, indices, insertionDir, rayOffset }) {
  // 如果没有索引（STL），先去重
  let finalPositions = positions
  let finalIndices = indices

  if (!finalIndices) {
    const merged = mergeVertices(positions)
    finalPositions = merged.positions
    finalIndices = merged.indices
  }

  // 构建 BufferGeometry
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(finalPositions, 3))
  geo.setIndex(new THREE.BufferAttribute(finalIndices, 1))
  geo.computeVertexNormals()

  // 构建 BVH
  geo.computeBoundsTree = computeBoundsTree
  geo.disposeBoundsTree = disposeBoundsTree
  geo.computeBoundsTree({ maxLeafSize: 10 })

  // DoubleSide 材质
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }))

  const posAttr = geo.attributes.position
  const vertexCount = posAttr.count
  const depths = new Float32Array(vertexCount)
  const undercutList = []

  const dir = new THREE.Vector3(insertionDir?.x ?? 0, insertionDir?.y ?? 1, insertionDir?.z ?? 0).normalize()

  const raycaster = new THREE.Raycaster()
  raycaster.firstHitOnly = true
  raycaster.near = rayOffset ?? 0.005
  raycaster.far = Infinity

  const origin = new THREE.Vector3()

  // 分批处理，每批汇报进度
  const BATCH = 500
  for (let start = 0; start < vertexCount; start += BATCH) {
    const end = Math.min(start + BATCH, vertexCount)

    for (let i = start; i < end; i++) {
      origin.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i))
      origin.addScaledVector(dir, raycaster.near)
      raycaster.set(origin, dir)

      const hits = []
      mesh.raycast(raycaster, hits)

      if (hits.length > 0) {
        const hitProj = hits[0].point.dot(dir)
        const vtxProj = posAttr.getX(i) * dir.x + posAttr.getY(i) * dir.y + posAttr.getZ(i) * dir.z
        const depth = hitProj - vtxProj
        if (depth > 0) {
          depths[i] = depth
          undercutList.push(i)
        }
      }
    }

    // 汇报进度
    self.postMessage({
      type: 'PROGRESS',
      payload: { percent: Math.round((end / vertexCount) * 100) }
    })
  }

  geo.disposeBoundsTree()

  return {
    undercutIndices: new Uint32Array(undercutList),
    depths,
    totalVertices: vertexCount,
    undercutCount: undercutList.length
  }
}

// ─── Worker 消息入口 ─────────────────────────────────────────────────────────

self.onmessage = (e) => {
  const { type, payload } = e.data

  if (type !== 'DETECT') return

  try {
    const result = runDetection(payload)

    // 用 Transferable 零拷贝传回大数组
    self.postMessage({ type: 'DONE', payload: result }, [result.undercutIndices.buffer, result.depths.buffer])
  } catch (err) {
    self.postMessage({
      type: 'ERROR',
      payload: { message: err.message }
    })
  }
}
