import { appsOf, FACEBOOK } from '@/lib/fb/pair'
import type { Rule } from '@/lib/types'

// "My next reel": an automation that waits. The first reel posted after `next_since` gets it.
export const NEXT = 'next' // what the editor says instead of a reel's number
export type Waiting = Pick<Rule, 'id' | 'next_since' | 'on_instagram' | 'on_facebook'>
export type Reel = { media_id: string; posted_at: string | null; media_type?: string | null; fb_ids?: string[] | null; reel?: boolean } // reel: a Facebook one, not a photo

export const isWaiting = (r: { next_since?: string | null; media_id?: string | null }) => Boolean(r.next_since) && !r.media_id
// What its picture says when there's no single reel behind it.
export const reelLabel = (r: { next_since?: string | null; media_id?: string | null }) => (r.media_id ? undefined : isWaiting(r) ? 'Next reel' : 'Any reel')

// One made for both apps waits for the Instagram reel: its Facebook copy joins that one later.
const fits = (w: Waiting, r: Reel) => (w.on_instagram !== false ? r.media_type === 'REELS' : appsOf(r).facebook && (r.media_type !== FACEBOOK || r.reel === true))
const meet = (a: Waiting, b: Waiting) => (a.on_instagram !== false && b.on_instagram !== false) || (a.on_facebook && b.on_facebook)

// Who gets which reel. The one that waited longest goes first, and the others on that app wait for a later reel.
export function assignNext(waiting: Waiting[], reels: Reel[]) {
  const line = waiting.filter((w) => w.next_since).map((w) => ({ ...w, since: Date.parse(w.next_since!) })).sort((a, b) => a.since - b.since || a.id - b.id)
  const posted = reels.filter((r) => r.posted_at).sort((a, b) => Date.parse(a.posted_at!) - Date.parse(b.posted_at!))
  const attach: { id: number; media_id: string }[] = [], later = new Map<number, string>()
  for (const [i, w] of line.entries()) {
    const reel = posted.find((r) => Date.parse(r.posted_at!) > w.since && fits(w, r))
    if (!reel) continue
    attach.push({ id: w.id, media_id: reel.media_id })
    later.delete(w.id)
    for (const other of line.slice(i + 1)) {
      const at = Date.parse(reel.posted_at!)
      if (meet(w, other) && other.since < at) { other.since = at; later.set(other.id, new Date(at).toISOString()) }
    }
  }
  return { attach, later: [...later].map(([id, next_since]) => ({ id, next_since })) }
}
