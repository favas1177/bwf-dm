import type { Metadata } from 'next'
import Link from 'next/link'
import { signOut } from '@/app/auth-actions'
import { Alerts } from '@/components/Alerts'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { MadeBy } from '@/components/MadeBy'
import { PasswordForm } from '@/components/PasswordForm'
import { getConfig } from '@/lib/config'
import type { IgAccount } from '@/lib/ig/graph'
import { isOwner } from '@/lib/owner'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { supabaseServer } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }

export default async function AccountPage() {
  const supabase = await supabaseServer()
  const [{ data }, owner, { count }] = await Promise.all([supabase.auth.getUser(), isOwner(), supabase.from('contacts').select('id', { count: 'exact', head: true })])
  // Only the owner may see what the server's own key can read.
  const mine = owner === true ? await Promise.all([getConfig(), getState<IgAccount>(supabaseAdmin(), 'account'), getState(supabaseAdmin(), 'last_webhook_at')]) : null
  const [config, account, working] = mine ?? []
  return (
    <div className="account">
      <Glow tone="#3550ff" />
      <header className="head"><div><h1>Account</h1><p>{data.user?.email}</p></div></header>
      {mine && !working ? (
        <section className="feature">
          <b>{account ? 'Almost there' : 'Connect Instagram'}</b>
          <small>{account ? 'Instagram isn’t sending comments here yet.' : 'Setup takes you through it, one step at a time.'}</small>
          <Link className="btn" href="/setup">{account ? 'Finish setup' : 'Start setup'}</Link>
        </section>
      ) : null}
      <nav className="card rows" aria-label="Settings">
        <Link className="row" href="/setup"><span className="tile" style={{ background: '#9a3a78' }}><Icon name="instagram" size={20} /></span><span className="row-text"><b>Instagram setup</b><small>{account?.username ? `Connected as @${account.username}` : 'Not connected yet'}</small></span>{working ? <span className="ok"><Icon name="check" size={20} /></span> : <Icon name="next" size={19} />}</Link>
        <Link className="row" href="/emails"><span className="tile" style={{ background: '#0f8058' }}><Icon name="mail" size={20} /></span><span className="row-text"><b>Emails</b><small>{count ? `${count.toLocaleString('en-IN')} ${count === 1 ? 'person' : 'people'}` : 'None yet'}</small></span><Icon name="next" size={19} /></Link>
      </nav>
      {config ? <div className="card pad"><Alerts saved={config.alertTopic} /></div> : null}
      <div className="card pad"><PasswordForm /></div>
      <form action={signOut} className="bye"><button className="btn quiet" type="submit">Log out</button><MadeBy /></form>
    </div>
  )
}
