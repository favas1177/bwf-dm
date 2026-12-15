import { change } from '@/lib/report'

export function Change({ now, before, days, lessIsBetter, short }: { now: number; before: number; days: number; lessIsBetter?: boolean; short?: boolean }) {
  const c = change(now, before)
  if (!c) return null
  const worse = c.up !== null && c.up === Boolean(lessIsBetter)
  return <p className={`change${worse && lessIsBetter ? ' worse' : ''}`}>{short && c.up !== null ? c.text : <>{c.text} {c.up === null ? '' : 'than '}the {days} days before</>}</p>
}
