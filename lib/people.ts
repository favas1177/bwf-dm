import { KINDS } from '@/lib/ig/ask'
import type { Ask } from '@/lib/types'

// The filters on the People page and its download, read from the address. Anything odd counts as "all".
export type Filter = { kind: Ask['kind']; label: string; rule: number; reel: string; days: number }
type Query = Record<string, string | string[] | undefined>

export function readFilter(q: Query): Filter {
  const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string).slice(0, 80) : '')
  const kind = KINDS.find((k) => k === one('kind')) ?? 'email'
  return { kind, label: kind === 'other' ? one('label') : '', rule: /^\d{1,12}$/.test(one('rule')) ? Number(one('rule')) : 0, reel: /^[\d_]{1,50}$/.test(one('reel')) ? one('reel') : '', days: [7, 30, 90].find((d) => String(d) === one('days')) ?? 0 }
}

export function toQuery(f: Filter, change: Partial<Filter> = {}): string {
  const { kind, label, rule, reel, days } = { ...f, ...change }
  return new URLSearchParams({ kind, ...(kind === 'other' && label ? { label } : {}), ...(rule ? { rule: String(rule) } : {}), ...(reel ? { reel } : {}), ...(days ? { days: String(days) } : {}) }).toString()
}

type Narrowable = { eq(column: string, value: unknown): Narrowable; gte(column: string, value: unknown): Narrowable }
// Supabase's own query types are too deep to pass around, so only the two calls used here are named.
export function narrow<T>(query: T, f: Filter, now = Date.now()): T {
  let q = (query as unknown as Narrowable).eq('kind', f.kind)
  if (f.label) q = q.eq('label', f.label)
  if (f.rule) q = q.eq('rule_id', f.rule)
  if (f.reel) q = q.eq('media_id', f.reel)
  if (f.days) q = q.gte('created_at', new Date(now - f.days * 864e5).toISOString())
  return q as unknown as T
}
