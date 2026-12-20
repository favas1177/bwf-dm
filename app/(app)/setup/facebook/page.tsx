import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { CopyField } from '@/components/CopyField'
import { Glow } from '@/components/Glow'
import { Disconnect, PageForm } from '@/components/PageForm'
import { getConfig, isConnected, isPageConnected } from '@/lib/config'
import { NEEDED } from '@/lib/fb/connect'
import type { LastComment, SavedPage } from '@/lib/fb/process'
import { originOf } from '@/lib/origin'
import { isOwner } from '@/lib/owner'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { timeAgo } from '@/lib/types'

export const metadata: Metadata = { title: 'Facebook setup' }
export const dynamic = 'force-dynamic'
export const maxDuration = 60 // connecting asks Meta several things in a row

// Comments without a keyword are the normal case, so that isn't called a problem.
const explain = (c: LastComment) => c.result === 'sent' ? 'The DM went out.' : c.result === 'failed' ? 'Facebook refused the DM.' : c.result === 'limited' ? 'Facebook was busy, so the DM didn’t go out.'
  : c.known ? 'No DM was sent: it had none of your live keywords for that post, or it was answered before.' : 'No DM was sent: none of your live “Any reel” keywords was in it, and I couldn’t tell which of your posts it was on.'

export default async function FacebookPage() {
  const top = <><Glow /><Link className="back" href="/account">← Account</Link></>
  if ((await isOwner()) !== true) return <>{top}<div className="empty"><h2>This account isn’t the owner</h2><p>Log out, then log in with the account that set this site up.</p></div></>
  const db = supabaseAdmin(), config = await getConfig(db)
  if (!isConnected(config)) return <>{top}<div className="empty"><h2>Instagram comes first</h2><p>Facebook uses the same Meta app, so finish Instagram setup, then come back.</p><Link className="btn" href="/setup">Open setup</Link></div></>
  const connected = isPageConnected(config)
  const [page, heard, bad] = await Promise.all([getState<SavedPage>(db, 'fb_page'), getState<LastComment>(db, 'fb_last_comment'), getState<string>(db, 'fb_bad_signature_at')])
  const origin = originOf(await headers())

  return (
    <>
      {top}
      <header className="head"><div><h1>Facebook</h1><p>{connected ? `Connected to ${page?.name ?? 'your Page'}` : 'The same automations, on your Facebook Page too. This is optional.'}</p></div></header>
      <div className="steps">
        {connected ? (
          <section className="step now"><div className="body" style={{ padding: 22 }}>
            <h2>{!heard ? 'Now try it' : heard.result === 'sent' ? 'It works' : 'A comment arrived'}</h2>
            {heard ? <p>The last comment from Facebook arrived {timeAgo(heard.at)}. {explain(heard)}{heard.result === 'failed' || heard.result === 'limited' ? <> <Link href="/activity?show=failed#latest">See why</Link></> : null}</p> : (
              <ol className="todo">
                <li><span>Open one of your <Link href="/">automations</Link>, tap <b>Change where</b> and switch on <b>Facebook</b>. Then save.</span></li>
                <li><span>Ask a friend to comment the word on your Page, from their <b>own</b> profile.</span></li>
                <li><span>Come back here. This page says when the comment arrived.</span></li>
              </ol>
            )}
            {bad ? <p className="note bad">Something came in from Facebook, but its signature didn’t match your app secret. Check the secret on the Instagram setup page.</p> : null}
            {page && !page.canReply ? <p className="note">DMs work, but replies under the comment are off. To switch them on, make the token again with pages_manage_engagement.</p> : null}
            {page?.expires ? <p className="note">This token stops on {new Date(page.expires * 1000).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}. Paste a new one before then.</p> : null}
            {page && !page.auto ? (
              <>
                <p className="note">One thing is left to do by hand. In your Meta app, open <b>Webhooks</b>, choose <b>Page</b>, paste these two, then subscribe to <b>feed</b>, <b>messages</b> and <b>messaging_postbacks</b>.</p>
                <CopyField label="Callback URL" value={`${origin}/api/webhook/facebook`} />
                <CopyField label="Verify token" value={config.verifyToken} />
              </>
            ) : null}
            <Link className="btn quiet" href="/setup/facebook" prefetch={false}>Check again</Link>
          </div></section>
        ) : null}
        <details className={`step ${connected ? 'done' : 'now'}`} open={!connected} key={String(connected)}>
          <summary><span className="n" aria-hidden="true">{connected ? '✓' : 1}</span>{connected ? 'Change the Page or token' : 'Connect your Page'}<small /></summary>
          <div className="body">
            <ol className="todo">
              <li><span><a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Open your Meta app</a>, the same one as for Instagram. Under <b>Use cases</b>, add <b>Engage with customers on Messenger</b> and <b>Manage everything on your Page</b>. Meta doesn’t let you remove these later.</span></li>
              <li><span>Open <a href="https://developers.facebook.com/tools/explorer" target="_blank" rel="noreferrer">Graph API Explorer</a>. Under <b>Meta App</b> choose your app, then choose <b>User Token</b>.</span></li>
              <li><span>Add these permissions:<br />{NEEDED.map((p, i) => <span key={p}>{i ? ', ' : ''}<b>{p}</b></span>)}</span></li>
              <li><span>Click <b>Generate Access Token</b> and log in as yourself. <b>Tick your Page</b>, and your business if it asks.</span></li>
              <li><span>Copy the token and paste it here.</span></li>
            </ol>
            <PageForm connected={connected} />
          </div>
        </details>
      </div>
      <section className="stack" style={{ marginTop: 32 }}>
        <h2>What’s different on Facebook</h2>
        <ul className="todo plain">
          <li><span>It works on <b>Pages</b>, not on personal profiles.</span></li>
          <li><span><b>Follow me</b> is skipped, because Facebook doesn’t say who follows a Page. People there go straight to the next step.</span></li>
          <li><span>Story replies and test mode are only on Instagram.</span></li>
          <li><span>Facebook often hides the person’s name.</span></li>
        </ul>
        {connected ? <Disconnect /> : null}
      </section>
    </>
  )
}
