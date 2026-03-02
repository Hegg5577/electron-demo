/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 14:24:06
 * @Description:
 */
import { contextBridge } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer

const api = {}

// 仅当上下文隔离启用时，才使用 `contextBridge` API 将 Electron API 暴露给渲染器，否则直接添加到 DOM 全局对象中。
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI
  // @ts-ignore (define in dts)
  window.api = api
}
