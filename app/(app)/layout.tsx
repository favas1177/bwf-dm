import Link from 'next/link'
import { Icon } from '@/components/Icon'
import { Mark } from '@/components/Mark'
import { Tabs } from '@/components/Tabs'
import type { IgAccount } from '@/lib/ig/graph'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'

async function facts() {
  if (!secretKey()) return { name: '', working: false }
  const db = supabaseAdmin()
  const [account, seen] = await Promise.all([getState<IgAccount>(db, 'account').catch(() => null), getState(db, 'last_webhook_at').catch(() => true)])
  return { name: account?.username ?? '', working: Boolean(seen) }
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { name, working } = await facts()
  return (
    <div className="shell">
      <div className="top"><Link href="/" aria-label="BWF-DM, home"><Mark /></Link><Link className="me" href="/account" aria-label="Account"><span>{name ? `@${name}` : 'Account'}</span><i><Icon name="account" size={20} />{working ? null : <u title="Setup isn’t finished" />}</i></Link></div>
      <Tabs />
      <main className="main">{children}</main>
    </div>
  )
}
