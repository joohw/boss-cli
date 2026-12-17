import type { Metadata } from 'next'
import { SITE_URL, TITLE as title, DESCRIPTION as description } from '@/lib/site'
import '@fontsource-variable/outfit'
import './globals.css'

const siteUrl = SITE_URL
import './home.css'

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  applicationName: 'boss-cli',
  title: {
    default: title,
    template: '%s | boss-cli',
  },
  description,
  keywords: ['boss-cli', 'BOSS 直聘', 'AI 助手', '职位对比', '会话整理', '命令行工具'],
  authors: [{ name: 'Joo', url: 'https://github.com/joohw' }],
  creator: 'Joo',
  publisher: 'boss-cli',
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true },
  },
  alternates: {
    canonical: siteUrl,
  },
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName: 'boss-cli',
    title,
    description,
    locale: 'zh_CN',
  },
  twitter: {
    card: 'summary_large_image',
    title,
    description,
    creator: '@joohw',
  },
  icons: {
    icon: '/icon.svg',
    shortcut: '/icon.svg',
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  )
}
