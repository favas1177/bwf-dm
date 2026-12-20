'use client'

import { useState, useTransition } from 'react'
import { connectFacebook, disconnectFacebook, type PageState } from '@/app/facebook-actions'

export function PageForm({ connected }: { connected: boolean }) {
  const [token, setToken] = useState(''), [state, setState] = useState<PageState>({}), [busy, start] = useTransition()
  const send = (page = '') => start(async () => { const r = await connectFacebook(token, page).catch(() => ({ error: 'No connection. Try again.' })); setState(r); if (!('error' in r) && !('choose' in r)) setToken('') })
  return (
    <form onSubmit={(e) => { e.preventDefault(); send() }}>
      {state.choose ? (
        <>
          <p>Which Page is this for?</p>
          {state.choose.map((p) => <button key={p.id} type="button" className="btn quiet" disabled={busy} onClick={() => send(p.id)}>{p.name}</button>)}
        </>
      ) : (
        <>
          <div className="field"><label htmlFor="fbtoken">{connected ? 'New Facebook token' : 'Facebook token'}</label><input id="fbtoken" type="password" autoComplete="off" required value={token} onChange={(e) => setToken(e.target.value)} /></div>
          <button className="btn" disabled={busy}>{busy ? 'Checking with Facebook…' : connected ? 'Check and save' : 'Connect my Page'}</button>
          <p className="hint">Checked with Meta, then stored encrypted in your own database.</p>
        </>
      )}
      {state.error ? <p className="note bad" role="alert">{state.error}</p> : null}
    </form>
  )
}

export function Disconnect() {
  const [sure, setSure] = useState(false), [busy, start] = useTransition()
  return sure
    ? <div className="pair"><button type="button" className="btn quiet" onClick={() => setSure(false)}>Keep it</button><button type="button" className="btn" disabled={busy} onClick={() => start(disconnectFacebook)}>{busy ? 'One moment…' : 'Yes, disconnect'}</button></div>
    : <button type="button" className="link" onClick={() => setSure(true)}>Disconnect Facebook</button>
}
