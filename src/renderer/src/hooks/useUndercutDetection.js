/**
 * useUndercutDetection.js
 *
 * 用法：
 *   const { detect, result, status, progress, reset } = useUndercutDetection();
 *
 *   // 传入场景里已有的 Three.js geometry（mesh.geometry）
 *   detect(mesh.geometry);
 *
 * status: 'idle' | 'running' | 'done' | 'error'
 */

import { useState, useRef, useCallback, useEffect } from 'react'
import * as THREE from 'three'

// Vite/Webpack 5 Worker 导入语法
// 如果你的工程是 CRA（Webpack 4），改为 new Worker(new URL(...)) 方式，见注释
import UndercutWorker from '../workers/undercutWorker.js?worker'
// CRA 写法：
// const createWorker = () => new Worker(
//   new URL('../workers/undercutWorker.js', import.meta.url)
// );

export function useUndercutDetection() {
  const [status, setStatus] = useState('idle') // 'idle' | 'running' | 'done' | 'error'
  const [progress, setProgress] = useState(0) // 0~100
  const [result, setResult] = useState(null) // 检测结果
  const [error, setError] = useState(null)

  const workerRef = useRef(null)

  // 组件卸载时销毁 Worker
  useEffect(() => {
    return () => workerRef.current?.terminate()
  }, [])

  /**
   * 触发检测
   * @param {THREE.BufferGeometry} geometry  场景中 mesh.geometry
   * @param {object} [options]
   * @param {THREE.Vector3} [options.insertionDir]  插入方向，默认 Y 轴向上
   * @param {number}        [options.rayOffset]     自相交偏移
   */
  const detect = useCallback((geometry, options = {}) => {
    if (!geometry) return

    // 如果上次还在跑，先停掉
    workerRef.current?.terminate()

    setStatus('running')
    setProgress(0)
    setResult(null)
    setError(null)

    // 从 geometry 提取原始 ArrayBuffer（不 clone，直接读）
    const posAttr = geometry.attributes.position
    // 需要拷贝，因为 Transferable 传输后原 buffer 会被 detach
    const positions = new Float32Array(posAttr.array)

    let indices = null
    if (geometry.index) {
      indices = new Uint32Array(geometry.index.array)
    }

    const { insertionDir = new THREE.Vector3(0, 1, 0), rayOffset = 0.005 } = options

    // 创建 Worker
    const worker = new UndercutWorker()
    // CRA 写法: const worker = createWorker();
    workerRef.current = worker

    worker.onmessage = (e) => {
      const { type, payload } = e.data

      if (type === 'PROGRESS') {
        setProgress(payload.percent)
      } else if (type === 'DONE') {
        setResult(payload)
        setStatus('done')
        setProgress(100)
        worker.terminate()
      } else if (type === 'ERROR') {
        setError(payload.message)
        setStatus('error')
        worker.terminate()
      }
    }

    worker.onerror = (e) => {
      setError(e.message)
      setStatus('error')
    }

    // 发送任务，Transferable 零拷贝（大模型不卡）
    const transferables = [positions.buffer]
    if (indices) transferables.push(indices.buffer)

    worker.postMessage(
      {
        type: 'DETECT',
        payload: {
          positions,
          indices,
          insertionDir: { x: insertionDir.x, y: insertionDir.y, z: insertionDir.z },
          rayOffset
        }
      },
      transferables
    )
  }, [])

  const reset = useCallback(() => {
    workerRef.current?.terminate()
    setStatus('idle')
    setProgress(0)
    setResult(null)
    setError(null)
  }, [])

  return { detect, result, status, progress, error, reset }
}
