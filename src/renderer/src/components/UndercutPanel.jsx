/**
 * UndercutPanel.jsx
 *
 * 使用示例（放在你的 Three.js 场景组件旁边）：
 *
 *   const meshRef = useRef();  // 场景里的 Three.js Mesh ref
 *
 *   <UndercutPanel
 *     getMesh={() => meshRef.current}
 *     onResultApplied={(result) => console.log(result)}
 *   />
 *
 * Props:
 *   getMesh()        返回场景中的 THREE.Mesh（延迟求值，点击时才调用）
 *   onResultApplied  检测完成并上色后的回调，接收完整 result 对象
 *   insertionDir     THREE.Vector3，插入方向，默认 (0,1,0)
 */

import React, { useCallback } from 'react'
import * as THREE from 'three'
import { useUndercutDetection } from '../hooks/useUndercutDetection'
import { applyUndercutColors } from '../utils/undercutDetector'

// ─── 样式（内联，不引入外部 CSS 依赖） ────────────────────────────────────────

const styles = {
  panel: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
    padding: '12px 14px',
    background: 'rgba(24,24,28,0.92)',
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.08)',
    minWidth: '220px',
    userSelect: 'none'
  },
  title: {
    fontSize: '12px',
    fontWeight: 600,
    color: 'rgba(255,255,255,0.5)',
    textTransform: 'uppercase',
    letterSpacing: '0.08em',
    margin: 0
  },
  btn: (disabled) => ({
    padding: '7px 14px',
    borderRadius: '6px',
    border: 'none',
    cursor: disabled ? 'not-allowed' : 'pointer',
    fontSize: '13px',
    fontWeight: 500,
    transition: 'background 0.15s',
    background: disabled ? 'rgba(255,255,255,0.08)' : '#0a84ff',
    color: disabled ? 'rgba(255,255,255,0.3)' : '#fff'
  }),
  resetBtn: {
    padding: '5px 10px',
    borderRadius: '6px',
    border: '1px solid rgba(255,255,255,0.12)',
    cursor: 'pointer',
    fontSize: '12px',
    background: 'transparent',
    color: 'rgba(255,255,255,0.45)'
  },
  progressWrap: {
    height: '4px',
    borderRadius: '2px',
    background: 'rgba(255,255,255,0.08)',
    overflow: 'hidden'
  },
  progressBar: (pct) => ({
    height: '100%',
    width: `${pct}%`,
    background: '#0a84ff',
    borderRadius: '2px',
    transition: 'width 0.1s'
  }),
  statRow: {
    display: 'flex',
    justifyContent: 'space-between',
    fontSize: '12px',
    color: 'rgba(255,255,255,0.65)'
  },
  statVal: (warn) => ({
    fontVariantNumeric: 'tabular-nums',
    color: warn ? '#ff9500' : 'rgba(255,255,255,0.9)',
    fontWeight: 600
  }),
  legend: {
    display: 'flex',
    gap: '8px',
    alignItems: 'center',
    fontSize: '11px',
    color: 'rgba(255,255,255,0.4)',
    marginTop: '2px'
  },
  dot: (color) => ({
    width: '8px',
    height: '8px',
    borderRadius: '50%',
    background: color,
    flexShrink: 0
  }),
  errorText: {
    fontSize: '12px',
    color: '#ff453a'
  }
}

// ─── 组件 ────────────────────────────────────────────────────────────────────

export default function UndercutPanel({ getMesh, onResultApplied, insertionDir = new THREE.Vector3(0, 1, 0) }) {
  const { detect, result, status, progress, error, reset } = useUndercutDetection()

  const handleDetect = useCallback(() => {
    const mesh = getMesh?.()
    if (!mesh?.geometry) {
      console.warn('[UndercutPanel] getMesh() 未返回有效 Mesh')
      return
    }

    detect(mesh.geometry, { insertionDir })
  }, [getMesh, detect, insertionDir])

  // 检测完成后自动给模型上色
  const handleReset = useCallback(() => {
    const mesh = getMesh?.()
    if (mesh?.geometry) {
      // 移除顶点色
      mesh.geometry.deleteAttribute('color')
      if (mesh.material) {
        mesh.material.vertexColors = false
        mesh.material.needsUpdate = true
      }
    }
    reset()
  }, [getMesh, reset])

  // 结果出来后自动上色
  React.useEffect(() => {
    if (status !== 'done' || !result) return
    const mesh = getMesh?.()
    if (!mesh?.geometry) return

    // 倒凹结果的 indices 对应去重后的 geometry，
    // 如果场景里的 geometry 是 non-indexed（如 STL 直接加载），
    // 需要注意这里上色是在 mesh.geometry 上操作
    // 若 geometry 结构不同，可把 applyUndercutColors 换成自定义逻辑
    applyUndercutColors(mesh.geometry, result.undercutIndices, result.depths)

    if (mesh.material) {
      mesh.material.vertexColors = true
      mesh.material.needsUpdate = true
    }

    onResultApplied?.(result)
  }, [status, result, getMesh, onResultApplied])

  const isRunning = status === 'running'
  const isDone = status === 'done'
  const isError = status === 'error'

  // 统计
  const undercutRatio = isDone && result ? ((result.undercutCount / result.totalVertices) * 100).toFixed(1) : null
  const maxDepth =
    isDone && result ? Math.max(...Array.from(result.undercutIndices).map((i) => result.depths[i])) : null

  return (
    <div style={styles.panel}>
      <p style={styles.title}>倒凹分析</p>

      {/* 操作按钮 */}
      <div style={{ display: 'flex', gap: '6px' }}>
        <button style={styles.btn(isRunning)} onClick={handleDetect} disabled={isRunning}>
          {isRunning ? `计算中 ${progress}%` : '计算倒凹'}
        </button>
        {(isDone || isError) && (
          <button style={styles.resetBtn} onClick={handleReset}>
            重置
          </button>
        )}
      </div>

      {/* 进度条 */}
      {isRunning && (
        <div style={styles.progressWrap}>
          <div style={styles.progressBar(progress)} />
        </div>
      )}

      {/* 结果统计 */}
      {isDone && result && (
        <>
          <div style={styles.statRow}>
            <span>总顶点</span>
            <span style={styles.statVal(false)}>{result.totalVertices.toLocaleString()}</span>
          </div>
          <div style={styles.statRow}>
            <span>倒凹顶点</span>
            <span style={styles.statVal(result.undercutCount > 0)}>
              {result.undercutCount.toLocaleString()}
              <span style={{ color: 'rgba(255,255,255,0.3)', fontWeight: 400 }}> ({undercutRatio}%)</span>
            </span>
          </div>
          <div style={styles.statRow}>
            <span>最大深度</span>
            <span style={styles.statVal(maxDepth > 0.5)}>{maxDepth > 0 ? `${maxDepth.toFixed(3)} mm` : '—'}</span>
          </div>

          {/* 颜色图例 */}
          <div style={styles.legend}>
            <span style={styles.dot('#f5f0e8')} />
            <span>安全</span>
            <span style={styles.dot('#ff9500')} />
            <span>轻度倒凹</span>
            <span style={styles.dot('#ff3b30')} />
            <span>深度倒凹</span>
          </div>
        </>
      )}

      {/* 错误提示 */}
      {isError && <p style={styles.errorText}>检测失败：{error}</p>}
    </div>
  )
}
