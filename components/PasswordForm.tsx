'use client'

import { useActionState } from 'react'
import { savePassword, type AuthState } from '@/app/auth-actions'

export function PasswordForm() {
  const [state, action, pending] = useActionState<AuthState, FormData>(savePassword, {})
  return (
    <form className="stack" action={action}>
      <h2>Change your password</h2>
      <div className="field"><label htmlFor="pw">New password</label><input id="pw" name="password" type="password" autoComplete="new-password" minLength={10} required /></div>
      <div className="field"><label htmlFor="pw2">Type it again</label><input id="pw2" name="again" type="password" autoComplete="new-password" required /></div>
      {state.error || state.done ? <p className={`note${state.error ? ' bad' : ''}`} role="status">{state.error ?? state.done}</p> : null}
      <button className="btn" disabled={pending}>{pending ? 'Saving…' : 'Save password'}</button>
    </form>
  )
}
