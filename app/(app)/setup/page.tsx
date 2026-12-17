import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { CopyField } from '@/components/CopyField'
import { ConnectForm, EventsButton, LegalForm, Waiting } from '@/components/SetupForms'
import { originOf } from '@/lib/origin'
import { Glow } from '@/components/Glow'
import { isOwner } from '@/lib/owner'
import { buildSteps, explainMessage, pulseOf, type Step } from '@/lib/setup'
import { timeAgo } from '@/lib/types'
import { databaseReady, gatherFacts } from '@/lib/setup-facts'

export const metadata: Metadata = { title: 'Setup' }
export const dynamic = 'force-dynamic'

const META = 'https://developers.facebook.com/apps'
const Out = ({ href, children }: { href: string; children: ReactNode }) => <a href={href} target="_blank" rel="noreferrer">{children}</a>

function StepBox({ step, n, title, children }: { step: Step; n: number; title: string; children: ReactNode }) {
  return (
    <details className={`step ${step.state}`} open={step.state === 'now'} key={step.state}>
      <summary><span className="n" aria-hidden="true">{step.state === 'done' ? '✓' : n}</span>{title}<small>{step.state === 'done' ? 'Done' : ''}</small></summary>
      <div className="body">
        {step.problem ? <p className="note bad">{step.problem}</p> : null}
        {children}
      </div>
    </details>
  )
}

export default async function SetupPage() {
  const [owner, ready] = await Promise.all([isOwner(), databaseReady()])
  if (owner === false) {
    return <div className="empty"><h2>This account isn’t the owner</h2><p>Log out, then log in with the account that set this site up.</p></div>
  }
  if (!ready || owner === null) {
    return (
      <>
        <header className="head"><h1>Setup</h1></header>
        <div className="stack">
          <p className="note bad">The database isn’t ready yet.</p>
          <p>In Vercel, check that Supabase is connected under Storage, then redeploy. Deploying sets up the tables.</p>
          <p className="muted">Using your own Supabase project? Open its SQL editor, paste everything from supabase/setup.sql and run it. Vercel also needs SUPABASE_SECRET_KEY.</p>
          <Link className="btn" href="/setup" prefetch={false}>Check again</Link>
        </div>
      </>
    )
  }

  const { facts, config, lastMessage } = await gatherFacts()
  const steps = buildSteps(facts)
  const seen = pulseOf(facts.verifiedAt, facts.lastWebhook, facts.lastBadSignature)
  const [connect, webhook, live, test] = steps
  const left = steps.filter((s) => s.state !== 'done').length
  const origin = originOf(await headers())

  return (
    <>
      <Glow tone="#3550ff" />
      <Link className="back" href="/account">← Account</Link>
      <header className="head">
        <div>
          <h1>Setup</h1>
          <p>{left ? `${left === 1 ? 'One step' : `${left} steps`} to go. Keep your Meta app open in another tab.` : 'Everything works. Nothing left to do here.'}</p>
        </div>
      </header>

      <div className="steps">
        <StepBox step={connect} n={1} title="Connect Instagram">
          <ol className="todo">
            <li><span>In the Instagram app, make sure your account is <b>professional</b> and <b>public</b>.</span></li>
            <li><span><Out href={META}>Open Meta for Developers</Out>, choose <b>Create app</b> and pick the use case for managing messages and content on Instagram.</span></li>
            <li><span>Inside it, open <b>API setup with Unified login</b>. Add the permissions instagram_basic, instagram_manage_comments and instagram_manage_messages.</span></li>
            <li><span>Connect your Instagram account. Choose a <b>system-user token that never expires</b>, click <b>Generate token</b> and paste it below. Meta shows it only once.</span></li>
            <li><span>Turn on <b>Webhook Subscription</b> next to your account.</span></li>
            <li><span>Open <b>App settings → Basic</b>, copy the <b>App secret</b> and paste it below.</span></li>
          </ol>
          <ConnectForm connected={facts.account?.ok ? facts.account.data.username : null} />
        </StepBox>

        <StepBox step={webhook} n={2} title="Send comments to this site">
          <ol className="todo">
            <li><span>In your Meta app, open <b>Webhooks</b> and choose <b>Instagram</b>.</span></li>
            <li><span>Paste these two and click <b>Verify and save</b>.</span></li>
            <li><span>Subscribe to <b>comments</b>, <b>messages</b> and <b>messaging_postbacks</b>.</span></li>
          </ol>
          <CopyField label="Callback URL" value={`${origin}/api/webhook`} />
          <CopyField label="Verify token" value={config.verifyToken} />
          {webhook.state === 'now' ? <Waiting seen={seen}>Waiting for Meta. This step ticks itself.</Waiting> : null}
        </StepBox>

        <StepBox step={live} n={3} title="Make your privacy page">
          <p>Meta asks for one before your app can go live. Fill this in and yours is ready.</p>
          <LegalForm name={config.ownerName} email={config.contactEmail} />
        </StepBox>

        <StepBox step={test} n={4} title="Go live and try it">
          <CopyField label="Privacy policy URL" value={`${origin}/privacy`} />
          <CopyField label="Data deletion instructions URL" value={`${origin}/data-deletion`} />
          <ol className="todo">
            <li><span>Paste these two links into <b>App settings → Basic</b> and save. Then switch the app to <b>Live</b>.</span></li>
            <li><span><Link href="/rules/new">Create an automation</Link>.</span></li>
            <li><span>Comment your keyword on one of your reels, from <b>another</b> account.</span></li>
          </ol>
          {test.state === 'now' ? <Waiting seen={seen}>Waiting for your first comment.</Waiting> : null}
          {test.state === 'done' ? null : <><p className="hint">Nothing after a minute?</p><EventsButton /></>}
          <p className="hint">DM arrives, but tapping the button does nothing? Some accounts have a setting called “Allow access to messages”. Search for it in Instagram’s settings and turn it on. If yours doesn’t have it, you don’t need it.</p>
        </StepBox>
      </div>

      {test.state === 'done' ? (
        <section className="stack" style={{ marginTop: 40 }}>
          <h2>Last DM or story reply</h2>
          {lastMessage
            ? <p><b>{lastMessage.on === 'story' ? 'A story reply' : 'A DM'}, {timeAgo(lastMessage.at)}.</b> {explainMessage(lastMessage)}</p>
            : <p className="muted">None has arrived since this was added. Reply to your story from another account, then check again. If nothing shows up, Instagram isn’t sending messages here: subscribe to <b>messages</b> in your Meta app’s webhooks, then turn on events.</p>}
          <div className="pair">
            <Link className="btn quiet" href="/setup" prefetch={false}>Check again</Link>
            {lastMessage ? null : <EventsButton />}
          </div>
        </section>
      ) : null}
    </>
  )
}
