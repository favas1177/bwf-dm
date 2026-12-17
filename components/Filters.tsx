'use client'

import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { toQuery, type Filter } from '@/lib/people'

// Three plain lists. Choosing one filters at once.
export function Filters({ f, rules, reels }: { f: Filter; rules: [string, string][]; reels: [string, string][] }) {
  const router = useRouter(), [busy, start] = useTransition()
  const go = (change: Partial<Filter>) => start(() => router.replace(`/people?${toQuery(f, change)}`, { scroll: false }))
  const cut = (s: string) => (s.length > 60 ? `${s.slice(0, 58)}…` : s)
  return (
    <div className="picks" aria-busy={busy}>
      <label>Keyword<select value={f.rule || ''} onChange={(e) => go({ rule: Number(e.target.value) })}><option value="">All</option>{rules.map(([id, name]) => <option key={id} value={id}>{cut(name)}</option>)}</select></label>
      <label>Reel<select value={f.reel} onChange={(e) => go({ reel: e.target.value })}><option value="">All</option>{reels.map(([id, name]) => <option key={id} value={id}>{cut(name)}</option>)}</select></label>
      <label>When<select value={f.days || ''} onChange={(e) => go({ days: Number(e.target.value) })}><option value="">Any time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
    </div>
  )
}
