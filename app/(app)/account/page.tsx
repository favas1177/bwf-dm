import type { Metadata } from 'next'
import Link from 'next/link'
import { signOut } from '@/app/auth-actions'
import { Alerts } from '@/components/Alerts'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { MadeBy } from '@/components/MadeBy'
import { Update } from '@/components/Update'
import { PasswordForm } from '@/components/PasswordForm'
import { getConfig } from '@/lib/config'
import type { SavedPage } from '@/lib/fb/process'
import type { IgAccount } from '@/lib/ig/graph'
import { isNewer } from '@/lib/update'
import { isOwner } from '@/lib/owner'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { supabaseServer } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }

export default async function AccountPage() {
  const supabase = await supabaseServer()
  const [{ data }, owner] = await Promise.all([supabase.auth.getUser(), isOwner()])
  // Only the owner may see what the server's own key can read.
  const mine = owner === true ? await Promise.all([getConfig(), getState<IgAccount>(supabaseAdmin(), 'account'), getState(supabaseAdmin(), 'last_webhook_at'), getState<SavedPage>(supabaseAdmin(), 'fb_page'), getState<string>(supabaseAdmin(), 'latest_version')]) : null
  const [config, account, working, page, latest] = mine ?? [], fresh = isNewer(latest)
  return (
    <div className="account">
      <Glow />
      <header className="head"><div><h1>Account</h1><p>{data.user?.email}</p></div></header>
      {mine && !working ? (
        <section className="feature">
          <b>{account ? 'Almost there' : 'Connect Instagram'}</b>
          <small>{account ? 'Instagram isn’t sending comments here yet.' : 'Setup takes you through it, one step at a time.'}</small>
          <Link className="btn" href="/setup">{account ? 'Finish setup' : 'Start setup'}</Link>
        </section>
      ) : null}
      {fresh ? <Update latest={latest!} /> : null}
      <nav className="card rows" aria-label="Settings">
        <Link className="row" href="/setup"><span className="tile"><Icon name="instagram" size={20} /></span><span className="row-text"><b>Instagram setup</b><small>{account?.username ? `Connected as @${account.username}` : 'Not connected yet'}</small></span>{working ? <span className="ok"><Icon name="check" size={20} /></span> : <Icon name="next" size={19} />}</Link>
        {working ? <Link className="row" href="/setup/facebook"><span className="tile"><Icon name="facebook" size={20} /></span><span className="row-text"><b>Facebook Page</b><small>{page ? `Connected to ${page.name}` : 'Use your automations there too'}</small></span>{page ? <span className="ok"><Icon name="check" size={20} /></span> : <Icon name="next" size={19} />}</Link> : null}
      </nav>
      {config ? <div className="card pad"><Alerts saved={config.alertTopic} /></div> : null}
      <div className="card pad"><PasswordForm /></div>
      {mine && !fresh ? <Update latest={latest ?? null} /> : null}
      <form action={signOut} className="bye"><button className="btn quiet" type="submit">Log out</button><MadeBy /></form>
    </div>
  )
}
