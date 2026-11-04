/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 15:19:11
 * @Description:
 */
import { app, shell, BrowserWindow, ipcMain ,Notification} from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon.png?asset'

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    titleBarStyle: 'hidden',
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)

    return { action: 'deny' }
  })

  // 基于 electron-vite 命令行的渲染器 HMR 支持。
  // 开发时加载远程 URL，生产环境加载本地 HTML 文件。
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// 当Electron完成初始化并准备好创建浏览器窗口时，将调用此方法。
// 某些API仅在此事件发生后才能使用。
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

    // 随后直接调用即可，无需申请
  const notification = new Notification({ title: '测试', body: '内容' });
  notification.show();

  // 开发环境中默认通过 F12 键打开或关闭开发者工具
  // 生产环境中忽略 Command 或 Control + R 组合键。
  // 详见 https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  createWindow()

  app.on('activate', function () {
    // 在 macOS 上，当用户点击 Dock 图标且没有其他窗口打开时，通常会在应用中重新创建一个窗口。
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// 当所有窗口关闭时退出，macOS 除外。在该系统上，应用程序及其菜单栏通常会保持活动状态，直到用户通过 Cmd + Q 明确退出。
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
