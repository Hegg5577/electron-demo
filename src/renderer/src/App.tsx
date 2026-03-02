/*
 * @Author: 贺蒙召
 * @Date: 2026-02-28 14:01:08
 * @LastEditors: 贺蒙召
 * @LastEditTime: 2026-02-28 16:04:14
 * @Description:
 */
import { Layout } from 'antd'

const { Header, Sider, Content } = Layout

const headerStyle: React.CSSProperties = {
  textAlign: 'center',
  color: '#fff',
  height: 64,
  paddingInline: 48,
  lineHeight: '64px',
  backgroundColor: '#4096ff'
}

const contentStyle: React.CSSProperties = {
  textAlign: 'center',
  minHeight: 120,
  lineHeight: '120px',
  color: '#fff',
  backgroundColor: '#0958d9'
}

const siderStyle: React.CSSProperties = {
  textAlign: 'center',
  lineHeight: '120px',
  color: '#fff',
  backgroundColor: '#1677ff'
}

const layoutStyle = {
  width: '100%',
  height: '100%',
  overflow: 'hidden'
}
function App(): React.JSX.Element {
  return (
    <Layout style={layoutStyle}>
      <Sider width="25%" style={siderStyle}>
        Sider
      </Sider>
      <Layout>
        <Header style={headerStyle}>Header</Header>
        <Content style={contentStyle}>Content</Content>
      </Layout>
    </Layout>
  )
}

export default App
