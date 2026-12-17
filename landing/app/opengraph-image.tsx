import { ImageResponse } from 'next/og'

export { TITLE as alt } from '@/lib/site'
export const size = { width: 1200, height: 630 }
export const contentType = 'image/png'
export const dynamic = 'force-static'

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          padding: '88px',
          background: '#020617',
          color: '#f8fafc',
        }}
      >
        <div style={{ display: 'flex', fontSize: 32, fontWeight: 700, marginBottom: 72 }}>
          <span style={{ color: '#14b8a6' }}>boss</span>
          <span>-cli</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 68, fontWeight: 700, lineHeight: 1.15 }}>
          <span>让 AI 帮你</span>
          <span style={{ color: '#14b8a6' }}>操作 BOSS 直聘</span>
        </div>
        <div style={{ display: 'flex', marginTop: 40, color: '#94a3b8', fontSize: 28 }}>
          比较职位 · 整理会话 · 起草回复
        </div>
      </div>
    ),
    size,
  )
}
