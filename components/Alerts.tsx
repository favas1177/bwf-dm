'use client'

import { useState, useTransition } from 'react'
import { startAlerts, stopAlerts, testAlert } from '@/app/setup-actions'
import { CopyField } from './CopyField'

export function Alerts({ saved }: { saved: string }) {
  const [topic, setTopic] = useState(saved)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, start] = useTransition()

  return (
    <section className="stack">
      <h2>Phone alerts</h2>
      <p className="muted">BWF-DM checks itself every morning. If your token stops working or most messages fail, your phone tells you.</p>
      {topic ? (
        <>
          <ol className="todo">
            <li><span>Install the free <a href="https://ntfy.sh" target="_blank" rel="noreferrer">ntfy</a> app. It needs no account.</span></li>
            <li><span>Tap <b>+</b> and subscribe to this topic. Keep it to yourself: anyone who knows it can read the alerts.</span></li>
          </ol>
          <div style={{ width: '100%' }}><CopyField label="Topic" value={topic} /></div>
          <div className="pair">
            <button type="button" className="btn" disabled={busy} onClick={() => start(async () => setNote((await testAlert()) ? { ok: true, text: 'Sent. Your phone should buzz in a few seconds.' } : { ok: false, text: 'It didn’t go out. Wait a minute and try again.' }))}>Send a test</button>
            <button type="button" className="btn quiet" disabled={busy} onClick={() => start(async () => { await stopAlerts(); setTopic(''); setNote(null) })}>Turn off</button>
          </div>
          {note ? <p className={`note${note.ok ? '' : ' bad'}`} role="status">{note.text}</p> : null}
        </>
      ) : (
        <button type="button" className="btn quiet" disabled={busy} onClick={() => start(async () => setTopic(await startAlerts()))}>{busy ? 'One moment…' : 'Turn on alerts'}</button>
      )}
    </section>
  )
}
