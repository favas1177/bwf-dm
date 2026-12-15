import { signOut } from '@/app/auth-actions'
import { MadeBy } from '@/components/MadeBy'
import { Mark } from '@/components/Mark'
import { Tabs } from '@/components/Tabs'
import type { IgAccount } from '@/lib/ig/graph'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'

async function username() {
  if (!secretKey()) return ''
  return (await getState<IgAccount>(supabaseAdmin(), 'account').catch(() => null))?.username ?? ''
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const name = await username()
  return (
    <div className="shell">
      <div className="side">
        <Mark />
        {name ? <p className="account">@{name}</p> : null}
        <Tabs />
        <div className="side-foot">
          <form action={signOut}><button className="plain" type="submit">Log out</button></form>
          <MadeBy />
        </div>
      </div>
      <main className="main">
        <div className="topbar"><Mark />{name ? <span>@{name}</span> : null}</div>
        {children}
      </main>
    </div>
  )
}
