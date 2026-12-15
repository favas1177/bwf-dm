'use client'

import { useRouter } from 'next/navigation'
import { useActionState, useEffect, useState, useTransition } from 'react'
import { connectInstagram, saveLegal, setupPulse, turnOnEvents, type ConnectState, type LegalState } from '@/app/setup-actions'

export function ConnectForm({ connected }: { connected: string | null }) {
  const [state, action, pending] = useActionState<ConnectState, FormData>(connectInstagram, {})
  const error = state.error ? <p className="note bad" role="alert">{state.error}</p> : null

  if (state.choose) {
    return (
      <form action={action}>
        {state.choose.length ? (
          <>
            <p>Your token works for more than one account. Which one is this for?</p>
            {state.choose.map((a) => <button key={a.id} className="btn quiet" name="account" value={a.id} disabled={pending}>@{a.username}</button>)}
          </>
        ) : (
          <>
            <p>Both values work, but Meta didn’t say which Instagram account they’re for. Paste the account ID. It’s the long number next to your account in the Meta app.</p>
            <div className="field"><label htmlFor="account">Instagram account ID</label><input id="account" name="account" inputMode="numeric" autoComplete="off" required /></div>
            <button className="btn" disabled={pending}>{pending ? 'Checking…' : 'Connect'}</button>
          </>
        )}
        {error}
      </form>
    )
  }
  return (
    <form action={action}>
      {connected ? <p className="muted">Connected as @{connected}. Only fill these in to change something. An empty box keeps the saved value.</p> : null}
      <div className="field"><label htmlFor="token">Instagram token</label><input id="token" name="token" type="password" autoComplete="off" required={!connected} aria-invalid={state.field === 'token'} /></div>
      <div className="field"><label htmlFor="secret">App secret</label><input id="secret" name="secret" type="password" autoComplete="off" required={!connected} aria-invalid={state.field === 'secret'} /></div>
      {error}
      <button className="btn" disabled={pending}>{pending ? 'Checking with Instagram…' : connected ? 'Check and save' : 'Connect Instagram'}</button>
      <p className="hint">Checked with Meta, then stored encrypted in your own database.</p>
    </form>
  )
}

export function LegalForm({ name, email }: { name: string; email: string }) {
  const [state, action, pending] = useActionState<LegalState, FormData>(saveLegal, {})
  return (
    <form action={action}>
      <div className="field"><label htmlFor="name">Your name or brand</label><input id="name" name="name" defaultValue={name} key={`n${name}`} autoComplete="organization" required /></div>
      <div className="field"><label htmlFor="contact">Public contact email</label><input id="contact" name="email" type="email" defaultValue={email} key={`e${email}`} autoComplete="email" required /></div>
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : name ? 'Save' : 'Create my pages'}</button>
      <p className="hint">Anyone can see these on your privacy page.</p>
    </form>
  )
}

export function EventsButton() {
  const [result, setResult] = useState<boolean | null>(null)
  const [busy, start] = useTransition()
  return (
    <div style={{ display: 'grid', gap: 10, justifyItems: 'start' }}>
      <button type="button" className="btn quiet" disabled={busy} onClick={() => start(async () => setResult((await turnOnEvents()).ok))}>{busy ? 'Asking Instagram…' : 'Turn on events'}</button>
      {result === null ? null : <p className={`note${result ? '' : ' bad'}`} role="status">{result ? 'Events are on. Comment again to test.' : 'Instagram refused. In your Meta app, turn on “Webhook Subscription” next to your account.'}</p>}
    </div>
  )
}

// Watches for Meta's side to happen, then ticks the step by itself. `seen` is what the page already shows,
// so a change is noticed even if it happened while this tab was in the background. Stops after 15 minutes.
export function Waiting({ seen, children }: { seen: string; children: React.ReactNode }) {
  const router = useRouter()
  useEffect(() => {
    let rounds = 0
    const look = async () => {
      if (document.hidden) return
      if (++rounds > 225) return stop()
      const now = await setupPulse().catch(() => '')
      if (now && now !== seen) router.refresh()
    }
    const timer = setInterval(look, 4000)
    const stop = () => { clearInterval(timer); document.removeEventListener('visibilitychange', look) }
    document.addEventListener('visibilitychange', look) // coming back from the Meta tab: look at once
    return stop
  }, [router, seen])
  return <p className="waiting" role="status">{children}</p>
}
