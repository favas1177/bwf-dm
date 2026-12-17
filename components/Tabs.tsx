'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Icon, type IconName } from './Icon'

const TABS: { href: string; label: string; icon: IconName; also?: string }[] = [
  { href: '/', label: 'Home', icon: 'home', also: '/rules' },
  { href: '/posts', label: 'Posts', icon: 'posts' },
  { href: '/people', label: 'People', icon: 'people' },
  { href: '/activity', label: 'Analytics', icon: 'analytics' },
]

// A floating bar on phones, a row at the top on computers.
export function Tabs() {
  const path = usePathname()
  const link = (t: (typeof TABS)[number]) => {
    const current = (t.href === '/' ? path === '/' : path.startsWith(t.href)) || (t.also && path.startsWith(t.also))
    return <Link key={t.href} href={t.href} aria-current={current ? 'page' : undefined}><Icon name={t.icon} size={23} /><span>{t.label}</span></Link>
  }
  return (
    <nav className="dock" aria-label="Main">
      {TABS.slice(0, 2).map(link)}
      <Link href="/rules/new" className="new" aria-label="New automation"><Icon name="plus" size={25} /><span>New</span></Link>
      {TABS.slice(2).map(link)}
    </nav>
  )
}
