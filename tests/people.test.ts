import { expect, test } from 'vitest'
import { narrow, readFilter, toQuery } from '@/lib/people'

test('filters survive the round trip, and odd ones count as all', () => {
  const f = readFilter({ kind: 'other', label: 'City', rule: '4', reel: '179', days: '30' })
  expect(f).toEqual({ kind: 'other', label: 'City', rule: 4, reel: '179', days: 30 })
  expect(readFilter(Object.fromEntries(new URLSearchParams(toQuery(f))))).toEqual(f)
  expect(readFilter({ kind: 'x', rule: '1;drop', reel: 'a', days: '8', label: 'City' })).toEqual({ kind: 'email', label: '', rule: 0, reel: '', days: 0 })
})
test('only the chosen filters reach the database', () => {
  const asked: unknown[][] = [], q = { eq: (...a: unknown[]) => (asked.push(a), q), gte: (...a: unknown[]) => (asked.push(a), q) }
  narrow(q, readFilter({ kind: 'phone', rule: '4' }))
  expect(asked).toEqual([['kind', 'phone'], ['rule_id', 4]])
})
