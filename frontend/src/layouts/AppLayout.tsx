import { Layout } from 'antd'
import { useState } from 'react'
import { Outlet } from 'react-router-dom'

import HeaderBar from './HeaderBar'
import SideNav from './SideNav'
import AssistantFab from '@/assistant/AssistantFab'
import { useIsMobile } from '@/hooks/useIsMobile'

export default function AppLayout() {
  const isMobile = useIsMobile()
  const [collapsed, setCollapsed] = useState(false)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)

  return (
    <Layout style={{ minHeight: '100dvh' }}>
      <SideNav
        collapsed={collapsed}
        onCollapse={setCollapsed}
        isMobile={isMobile}
        mobileOpen={isMobile && mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />
      <Layout style={{ minWidth: 0 }}>
        <HeaderBar
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((c) => !c)}
          isMobile={isMobile}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
        <Layout.Content
          style={{
            padding: isMobile ? 12 : 20,
            overflow: 'auto',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Outlet />
        </Layout.Content>
      </Layout>
      <AssistantFab />
    </Layout>
  )
}
