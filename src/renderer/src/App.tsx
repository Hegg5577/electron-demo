/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 16:04:14
 * @Description:
 */
import { Layout } from 'antd'

import UndercutPanel from './components/UndercutPanel'

const { Content } = Layout

const contentStyle: React.CSSProperties = {
  textAlign: 'center',
  minHeight: 120,
  lineHeight: '120px',
  color: '#fff',
  backgroundColor: '#0958d9'
}

const layoutStyle = {
  width: '100%',
  height: '100%',
  overflow: 'hidden'
}
function App(): React.JSX.Element {
  return (
    <Layout style={layoutStyle}>
      <Content style={contentStyle}>
        <UndercutPanel />
      </Content>
    </Layout>
  )
}

export default App
