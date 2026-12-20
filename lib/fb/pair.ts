export type PagePost = { id: string; ids: string[]; text: string; at: string; link: string | null; picture: string | null }
export type Known = { media_id: string; caption: string | null; posted_at: string | null; fb_ids: string[] | null; media_type: string | null }

export const FACEBOOK = 'FACEBOOK' // media_type of a post that's only on the Page
const DAY = 864e5

// Only letters and numbers: the two apps treat line breaks, emoji and @names differently.
const words = (s: string | null) => (s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '').slice(0, 80)

// The same reel has a different number on Instagram and on Facebook. This finds which belong together:
// the same caption within a month, or, without captions, posted within ten minutes of each other.
export function pairPosts(known: Known[], page: PagePost[], used: Set<string> = new Set()) {
  const reels = known.filter((k) => k.media_type !== FACEBOOK), taken = new Set(reels.filter((k) => k.fb_ids?.length).map((k) => k.media_id))
  const paired = new Set(reels.flatMap((k) => k.fb_ids ?? []))
  const pairs: { media_id: string; fb_ids: string[]; was: string }[] = [], alone: PagePost[] = []
  for (const p of page) {
    if (p.ids.some((i) => paired.has(i))) continue
    if (used.has(p.id)) { alone.push(p); continue } // an automation points at it already, so it stays as it is
    const text = words(p.text)
    const best = reels.filter((k) => !taken.has(k.media_id) && k.posted_at && p.at)
      .map((k) => ({ k, gap: Math.abs(Date.parse(k.posted_at!) - Date.parse(p.at)) }))
      .filter(({ k, gap }) => (text ? words(k.caption) === text && gap < 30 * DAY : !words(k.caption) && gap < 10 * 60_000))
      .sort((a, b) => a.gap - b.gap)[0]
    if (!best) { alone.push(p); continue }
    taken.add(best.k.media_id)
    pairs.push({ media_id: best.k.media_id, fb_ids: p.ids, was: p.id })
  }
  return { pairs, alone }
}
