'use client'

import { useActionState } from 'react'
import { claim, login, type AuthState } from '@/app/auth-actions'
import { Glow } from './Glow'
import { MadeBy } from './MadeBy'
import { Mark } from './Mark'
import { Preview, type Example } from './Preview'

const EXAMPLE: Example = { keyword: 'app', reply: 'Sent it to your DMs 📩', asks: 'Hey! Which one do you need?', buttons: ['iPhone', 'Android', 'Website'], picks: 'Android', answer: 'Here you go 👇', url: 'yoursite.com/android' }

// The first screen: log in, or claim a fresh site.
export function GateForm({ fresh }: { fresh: boolean }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(fresh ? claim : login, {})
  return (
    <main className="gate split">
      <Glow tone="#3550ff" />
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
      <div className="demo" aria-hidden="true"><Preview v={EXAMPLE} /></div>
    </main>
  )
}
