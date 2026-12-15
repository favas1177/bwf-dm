'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'

const TABS = [
  { href: '/', label: 'Home', icon: 'M4 5h16v11H10l-5 4v-4H4zM8 9h8M8 12.500h5' },
  { href: '/posts', label: 'Posts', icon: 'M4 4h7v16H4zM14 4h6v7h-6zM14 14h6v6h-6z' },
  { href: '/activity', label: 'Analytics', icon: 'M5 20v-7M12 20V5M19 20v-11' },
  { href: '/setup', label: 'Setup', icon: 'M4 7l2 2 3.500-4M4 17l2 2 3.500-4M13 7h7M13 17h7' },
  { href: '/account', label: 'Account', icon: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.500-4 4.500-6 8-6s6.500 2 8 6' },
]

export function Tabs() {
  const path = usePathname()
  return (
    <nav className="tabs" aria-label="Main">
      {TABS.map((t) => {
        const current = t.href === '/' ? path === '/' || path.startsWith('/rules') : path.startsWith(t.href) || (t.href === '/activity' && path.startsWith('/emails'))
        return (
          <Link key={t.href} href={t.href} aria-current={current ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.icon} /></svg>
            {t.label}
          </Link>
        )
      })}
    </nav>
  )
}
