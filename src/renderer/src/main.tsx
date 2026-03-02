/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 16:03:25
 * @Description:
 */

import { ConfigProvider } from 'antd'
import { createRoot } from 'react-dom/client'
import App from './App'
import 'antd/dist/reset.css'
import '../../../common.css'
import 'antd/dist/antd.css'

createRoot(document.getElementById('root')!).render(
  <ConfigProvider>
    <App />
  </ConfigProvider>
)
