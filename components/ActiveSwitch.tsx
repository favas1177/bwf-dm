'use client'

import { useOptimistic, useTransition } from 'react'
import { setRuleActive } from '@/app/actions'

export function ActiveSwitch({ id, active, keyword }: { id: number; active: boolean; keyword: string }) {
  const [on, setOn] = useOptimistic(active)
  const [pending, start] = useTransition()
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={`${keyword} is ${on ? 'live' : 'paused'}`} className="switch" disabled={pending}
      onClick={() => start(async () => { setOn(!on); await setRuleActive(id, !on) })}>
      <i aria-hidden="true" /><em style={{ fontStyle: 'normal' }}>{on ? 'Live' : 'Paused'}</em>
    </button>
  )
}
