'use client'

import { useActionState } from 'react'
import { claim, login, type AuthState } from '@/app/auth-actions'
import { MadeBy } from './MadeBy'
import { Mark } from './Mark'
import { Preview } from './Preview'
import type { Draft } from './RuleEditor'

const EXAMPLE: Draft = {
  keyword: 'guide', media_id: '', public_reply: 'Sent it to your DMs 📩', dm_text: 'Hey! Here’s the guide from the reel. Want it?', button_label: 'Send it to me',
  delivery_text: 'Here you go 👇', delivery_url: 'yoursite.com/guide', require_follow: false, follow_text: '', ask_email: false, email_text: '', track_clicks: false,
  dm_exact: false, once_a_day: false, on_comment: true, on_story: false, on_dm: false,
}

// The first screen: log in, or claim a fresh site.
export function GateForm({ fresh }: { fresh: boolean }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(fresh ? claim : login, {})
  return (
    <main className="gate split">
      <form className="card" action={action}>
        <h1 style={{ lineHeight: 1 }}><Mark /></h1>
        <p>{fresh ? 'It’s live. Make it yours: type any email of yours, and the APP_PASSWORD you made up when you deployed. You’ll log in with both.' : 'Someone comments your keyword. They get your link in a DM.'}</p>
        <div className="field"><label htmlFor="email">Email</label><input id="email" name="email" type="email" autoComplete="username" required defaultValue={state.email} key={state.email} /></div>
        <div className="field"><label htmlFor="password">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required /></div>
        {state.error || state.done ? <p className={`note${state.error ? ' bad' : ''}`} role="status">{state.error ?? state.done}</p> : null}
        <button className="btn" name="how" value="password" disabled={pending}>{pending ? 'One moment…' : fresh ? 'Make it mine' : 'Log in'}</button>
        {fresh ? null : <button className="plain" name="how" value="link" formNoValidate disabled={pending}>Email me a login link instead</button>}
        <MadeBy />
      </form>
      <div className="demo" aria-hidden="true"><Preview v={EXAMPLE} post={null} username="you" host="" /></div>
    </main>
  )
}
