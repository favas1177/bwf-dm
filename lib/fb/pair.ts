export type PagePost = { id: string; ids: string[]; text: string; at: string; link: string | null; picture: string | null; reel?: boolean }
export type Known = { media_id: string; caption: string | null; posted_at: string | null; fb_ids: string[] | null; media_type: string | null }

export const FACEBOOK = 'FACEBOOK' // media_type of a post that's only on the Page
const MINUTE = 6e4, MONTH = 30 * 864e5

// Which apps a video is on, for the tags and the picker.
export const appsOf = (p: { media_type?: string | null; fb_ids?: string[] | null }) => ({ instagram: p.media_type !== FACEBOOK, facebook: p.media_type === FACEBOOK || Boolean(p.fb_ids?.length) })

// Only letters and numbers: the two apps treat line breaks, emoji and @names differently.
const words = (s: string | null) => (s ?? '').normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}]+/gu, '')
// The same caption, or one that was cut short on the other app.
function sameText(a: string, b: string) {
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  return short !== '' && (short === long || (short.length >= 15 && long.startsWith(short)))
}

// The same reel has a different number on Instagram and on Facebook. This finds which belong together: first by
// caption, then, for what's left, by time, because sharing to both apps posts them within minutes of each other.
export function pairPosts(known: Known[], page: PagePost[]) {
  const reels = known.filter((k) => k.media_type !== FACEBOOK).map((k) => ({ ...k, text: words(k.caption), time: Date.parse(k.posted_at ?? '') }))
  const taken = new Set(reels.filter((k) => k.fb_ids?.length).map((k) => k.media_id)), paired = new Set(reels.flatMap((k) => k.fb_ids ?? []))
  const pairs: { media_id: string; fb_ids: string[]; was: string }[] = []
  let left = page.filter((p) => !p.ids.some((i) => paired.has(i))).map((p) => ({ p, text: words(p.text), time: Date.parse(p.at) }))

  const pass = (fits: (k: (typeof reels)[number], p: (typeof left)[number], gap: number) => boolean) => {
    // Closest in time first, over all of them, so a repeated caption goes to the right one.
    const options = left.flatMap((p) => reels.map((k) => ({ p, k, gap: Math.abs(k.time - p.time) }))).filter(({ p, k, gap }) => !taken.has(k.media_id) && fits(k, p, gap)).sort((a, b) => a.gap - b.gap)
    const done = new Set<string>()
    for (const { p, k } of options) {
      if (taken.has(k.media_id) || done.has(p.p.id)) continue
      taken.add(k.media_id); done.add(p.p.id)
      pairs.push({ media_id: k.media_id, fb_ids: p.p.ids, was: p.p.id })
    }
    left = left.filter((p) => !done.has(p.p.id))
  }
  pass((k, p, gap) => gap < MONTH && sameText(k.text, p.text))
  pass((k, p, gap) => gap < (k.text && p.text ? 3 : 10) * MINUTE)
  return { pairs, alone: left.map(({ p }) => p) }
}

// The Page lists a reel twice: as a post and as a video, each with its own number and sometimes its own text.
export function mergePage(posts: PagePost[], reels: PagePost[]): PagePost[] {
  const out = posts.map((p) => ({ ...p }))
  for (const r of reels) {
    const twin = out.find((p) => p.ids.some((i) => r.ids.includes(i))) ?? out.find((p) => Math.abs(Date.parse(p.at) - Date.parse(r.at)) < 2 * MINUTE && (!p.text || !r.text || sameText(words(p.text), words(r.text))))
    if (!twin) { out.push(r); continue }
    twin.ids = [...new Set([...twin.ids, ...r.ids])]
    twin.reel = true; twin.text ||= r.text; twin.picture ??= r.picture; twin.link ??= r.link
  }
  return out
}
