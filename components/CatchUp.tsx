'use client'

import { useState, useTransition } from 'react'
import { findMissed, sendMissed, type Missed } from '@/app/catchup-actions'

const BATCH = 5

export function CatchUp({ ruleId }: { ruleId: number }) {
  const [missed, setMissed] = useState<Missed | null>(null)
  const [tried, setTried] = useState(0)
  const [sent, setSent] = useState(0)
  const [note, setNote] = useState('')
  const [finished, setFinished] = useState(false)
  const [busy, start] = useTransition()

  const look = () => start(async () => {
    setNote(''); setTried(0); setSent(0); setFinished(false)
    setMissed(await findMissed(ruleId))
  })

  const send = () => start(async () => {
    const items = missed!.items
    let done = 0, ok = 0
    while (done < items.length) {
      const r = await sendMissed(ruleId, items.slice(done, done + BATCH))
      ok += r.sent
      setSent(ok)
      if (r.error || r.limited) {
        setNote(r.error ?? 'Instagram asked for a break. Wait an hour, then check again to send the rest.')
        break
      }
      done = Math.min(done + BATCH, items.length)
      setTried(done)
    }
    setFinished(true)
  })

  const total = missed?.items.length ?? 0
  return (
    <section className="catch" aria-live="polite">
      <h2>Catch up on missed comments</h2>
      <p className="muted">Finds people who wrote your keyword on Instagram in the last 7 days and never got a DM. Nothing is sent until you say so.</p>

      {missed && !missed.error && !finished ? (
        total ? (
          <>
            <p><strong>{total === 1 ? '1 person is waiting.' : `${total} people are waiting.`}</strong> {missed.more ? `I read the newest ${missed.checked} comments, so there may be more.` : null}</p>
            <p className="people">{missed.items.slice(0, 12).map((m) => <span key={m.commentId}>{m.username ? `@${m.username}` : 'Someone'}</span>)}{total > 12 ? <span>and {total - 12} more</span> : null}</p>
          </>
        ) : <p>Nobody was missed. I checked {missed.checked === 1 ? '1 comment' : `${missed.checked} comments`}.</p>
      ) : null}
      {missed?.error ? <p className="note bad">{missed.error}</p> : null}
      {finished ? <p><strong>{sent === 1 ? '1 DM sent.' : `${sent} DMs sent.`}</strong> {tried === total && sent < total ? 'Analytics shows why the others didn’t go out.' : null}</p> : null}
      {note ? <p className="note">{note}</p> : null}

      {busy && total && !finished ? <><progress value={tried} max={total} /><p className="hint">Sending. Keep this page open.</p></> : null}
      {total && !finished
        ? <button type="button" className="btn" onClick={send} disabled={busy}>{busy ? `Sent ${sent} of ${total}` : total === 1 ? 'Send 1 DM' : `Send ${total} DMs`}</button>
        : <button type="button" className="btn quiet" onClick={look} disabled={busy}>{busy ? 'Reading comments…' : missed ? 'Check again' : 'Check for missed comments'}</button>}
    </section>
  )
}
