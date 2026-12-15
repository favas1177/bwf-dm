import type { Metadata, Viewport } from 'next'
import { Inter_Tight } from 'next/font/google'
import './globals.css'

const sans = Inter_Tight({ subsets: ['latin'], variable: '--font-sans' })

export const metadata: Metadata = {
  title: { default: 'BWF-DM', template: '%s · BWF-DM' },
  description: 'Send a DM to everyone who comments your keyword',
  robots: { index: false, follow: false },
  icons: { icon: '/favicon.svg', apple: '/icons/apple.png' },
  appleWebApp: { capable: true, title: 'BWF-DM', statusBarStyle: 'black' },
}

export const viewport: Viewport = { viewportFit: 'cover', themeColor: '#0a0a0a', colorScheme: 'dark' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={sans.variable}>
      <body>{children}</body>
    </html>
  )
}
