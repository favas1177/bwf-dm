'use client'

import { useOptimistic, useState, useTransition } from 'react'
import { setStatus, type Status as Is } from '@/app/actions'
import { Icon } from './Icon'
import { Sheet } from './Sheet'

const SAYS: Record<Is, string> = { live: 'Live', test: 'Testing', off: 'Off' }

// Live, Testing or Off. Tapping it offers the other two, with what each one means.
export function Status({ id, now, name, tester, ended }: { id: number; now: Is; name: string; tester: string; ended?: boolean }) {
  const [is, setIs] = useOptimistic(now), [open, setOpen] = useState(false), [problem, setProblem] = useState(''), [busy, start] = useTransition()
  const pick = (to: Is) => {
    if (to === now) return setOpen(false)
    setProblem('')
    start(async () => { setIs(to); const stop = await setStatus(id, to).catch(() => 'No connection. Try again.'); if (stop) setProblem(stop); else setOpen(false) })
  }
  const choices: [Is, string][] = [['live', 'Everyone gets the DM'], ['test', tester ? `Only @${tester} gets it` : 'Only your second account gets it'], ['off', 'Nobody gets it']]
  return (
    <>
      <button type="button" className={`is is-${ended ? 'off' : is}`} aria-label={`${name}: ${ended ? 'ended' : SAYS[is]}. Change`} onClick={() => setOpen(true)}>{ended ? 'Ended' : SAYS[is]}</button>
      {open ? (
        <Sheet title={name} onClose={() => { setOpen(false); setProblem('') }}>
          <div className="big-ticks" role="radiogroup" aria-label="Who gets the DM">
            {choices.map(([to, hint]) => <button key={to} type="button" role="radio" aria-checked={is === to} disabled={busy} onClick={() => pick(to)}><span className="row-text"><b>{SAYS[to]}</b><small>{hint}</small></span><i aria-hidden="true">{is === to ? <Icon name="check" size={18} /> : null}</i></button>)}
          </div>
          {ended ? <p className="hint">Its end date has passed. Open it to change the date.</p> : null}
          {problem ? <p className="note bad" role="alert">{problem}</p> : null}
        </Sheet>
      ) : null}
    </>
  )
}

// The two big buttons on a testing card.
export function TestActions({ id }: { id: number }) {
  const [problem, setProblem] = useState(''), [busy, start] = useTransition()
  const to = (s: Is) => start(async () => setProblem((await setStatus(id, s).catch(() => 'No connection. Try again.')) ?? ''))
  return (
    <>
      <div className="two"><button type="button" className="btn quiet" disabled={busy} onClick={() => to('off')}>Stop testing</button><button type="button" className="btn" disabled={busy} onClick={() => to('live')}>Go live</button></div>
      {problem ? <p className="note bad" role="alert">{problem}</p> : null}
    </>
  )
}
