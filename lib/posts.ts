import 'server-only'
import { after } from 'next/server'
import { getConfig, isPageConnected, type Config } from '@/lib/config'
import { createPage, tail } from '@/lib/fb/page'
import { FACEBOOK, pairPosts, type Known, type PagePost } from '@/lib/fb/pair'
import { createGraph, type Graph, type IgMedia } from '@/lib/ig/graph'
import { assignNext, type Reel, type Waiting } from '@/lib/next-reel'
import { getState, setState, supabaseAdmin, type Admin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'

const DAY = 864e5

export const toPostRow = (m: IgMedia) => ({
  media_id: m.id,
  caption: m.caption || null,
  caption_preview: (m.caption || '(no caption)').replace(/\s+/g, ' ').trim().slice(0, 90),
  link: m.permalink ?? null,
  thumbnail_url: m.thumbnail_url || m.media_url || null,
  media_type: m.media_product_type || m.media_type || null,
  posted_at: m.timestamp ?? null,
  synced_at: new Date().toISOString(),
})

export const isStale = (last: string | null, maxAgeMinutes: number, now = Date.now()) => !last || now - Date.parse(last) >= maxAgeMinutes * 60_000

// Pages call this when they open, so no scheduled job is needed. With posts on screen already, the page
// doesn't wait: fresh ones are there on the next visit.
export async function keepPostsFresh(havePosts: boolean) {
  if (havePosts) after(() => syncPostsIfStale())
  else await syncPostsIfStale()
}

// Never throws: problems show on Setup.
export async function syncPostsIfStale(maxAgeMinutes = 10): Promise<{ synced: number } | { skipped: string }> {
  try {
    if (!secretKey()) return { skipped: 'not set up' }
    const db = supabaseAdmin()
    if (!isStale(await getState<string>(db, 'posts_synced_at'), maxAgeMinutes)) return { skipped: 'fresh' }

    const config = await getConfig(db), { igToken, igAccountId } = config
    if (!igToken || !igAccountId) return { skipped: 'not set up' }
    const graph = createGraph(igToken, igAccountId)
    const media = await graph.listMedia(50)
    if (!media.ok) return { skipped: media.message }
    // Older reels that an automation still uses: Instagram's image links expire, so those need refreshing too.
    const { data: used } = await db.from('ig_rules').select('media_id').not('media_id', 'is', null)
    const recent = new Set(media.data.map((m) => m.id))
    const older = [...new Set((used ?? []).map((r) => r.media_id as string))].filter((m) => !recent.has(m)).slice(0, 10)
    const extra = (await Promise.all(older.map((m) => graph.getMedia(m)))).flatMap((r) => (r.ok ? [r.data] : []))

    const posts = [...media.data, ...extra]
    if (posts.length) {
      const { error } = await db.from('ig_posts').upsert(posts.map(toPostRow))
      if (error) return { skipped: error.message }
    }
    const oops = (what: string) => (e: unknown) => console.error(what, e instanceof Error ? e.message : e)
    const pageReels = isPageConnected(config) ? await syncPage(db, config).catch(oops('Facebook posts:')) : undefined
    await attachNext(db, pageReels ?? new Set()).catch(oops('Next reel:'))
    await setState(db, 'posts_synced_at', new Date().toISOString())
    return { synced: posts.length }
  } catch (e) {
    return { skipped: e instanceof Error ? e.message : 'failed' }
  }
}

// Gives waiting automations the reel they waited for.
async function attachNext(db: Admin, pageReels: Set<string>) {
  const { data: waiting, error } = await db.from('ig_rules').select('id, next_since, on_instagram, on_facebook').not('next_since', 'is', null).or('active.eq.true,testing.eq.true')
  if (error || !waiting.length) return // nobody waits, or a database from before this existed
  const since = waiting.map((w) => w.next_since as string).sort((a, b) => Date.parse(a) - Date.parse(b))[0]
  const { data: reels } = await db.from('ig_posts').select('media_id, posted_at, media_type, fb_ids').gt('posted_at', since).order('posted_at').limit(100)
  const { attach, later } = assignNext(waiting as Waiting[], ((reels ?? []) as Reel[]).map((r) => ({ ...r, reel: pageReels.has(r.media_id) })))
  // The others first: then a second run at the same moment can't hand them the reel that's being given away here.
  for (const { id, next_since } of later) await db.from('ig_rules').update({ next_since }).eq('id', id).not('next_since', 'is', null)
  for (const { id, media_id } of attach) await db.from('ig_rules').update({ media_id, next_since: null }).eq('id', id).not('next_since', 'is', null)
}

// A comment on a reel this site hasn't seen, while an automation waits for one: look now, so the first comment is answered too.
export async function meetReel(db: Admin, graph: Pick<Graph, 'getMedia'>, mediaId: string) {
  const { data: waiting, error } = await db.from('ig_rules').select('next_since').not('next_since', 'is', null)
  if (error || !waiting.length || !mediaId) return
  const { data: known } = await db.from('ig_posts').select('media_id').eq('media_id', mediaId).maybeSingle()
  if (known) return
  const media = await graph.getMedia(mediaId)
  if (!media.ok) return
  await db.from('ig_posts').upsert(toPostRow(media.data)) // known from now on, so an old reel is only looked up once
  if (waiting.some((w) => Date.parse(media.data.timestamp ?? '') > Date.parse(w.next_since))) await syncPostsIfStale(0)
}

// Ties each reel to its copy on the Page. Posts that are only on Facebook get a row of their own. Returns which of those are reels.
async function syncPage(db: Admin, config: Config): Promise<Set<string> | undefined> {
  const page = await createPage(config.fbToken, config.fbPageId).listPosts()
  if (!page.ok) return
  const [{ data: rows, error }, { data: rules }] = await Promise.all([
    db.from('ig_posts').select('media_id, caption, posted_at, fb_ids, media_type').order('posted_at', { ascending: false }).limit(1000),
    db.from('ig_rules').select('media_id').not('media_id', 'is', null),
  ])
  if (error) throw new Error(error.message)
  const { pairs, alone } = pairPosts(rows as Known[], page.data), chosen = new Set((rules ?? []).map((r) => r.media_id as string))
  for (let i = 0; i < pairs.length; i += 10) await Promise.all(pairs.slice(i, i + 10).map((p) => db.from('ig_posts').update({ fb_ids: p.fb_ids }).eq('media_id', p.media_id)))
  // An automation made for the Facebook copy now belongs to the one video.
  for (const p of pairs) for (const was of [p.was, ...p.fb_ids].filter((x) => chosen.has(x))) await db.from('ig_rules').update({ media_id: p.media_id }).eq('media_id', was)
  const had = pairs.flatMap((p) => [p.was, ...p.fb_ids])
  const alive = new Set(alone.map((p) => p.id)), merged = (rows as Known[]).filter((r) => r.media_type === FACEBOOK && !alive.has(r.media_id) && alone.some((p) => p.ids.some((i) => r.fb_ids?.includes(i))))
  had.push(...merged.map((r) => r.media_id).filter((m) => !chosen.has(m)))
  if (had.length) await db.from('ig_posts').delete().eq('media_type', FACEBOOK).in('media_id', had) // it stood alone until its reel turned up
  if (alone.length) await db.from('ig_posts').upsert(alone.map(toPageRow))
  return new Set(alone.filter((p) => p.reel).map((p) => p.id))
}

const toPageRow = (p: PagePost) => ({
  ...toPostRow({ id: p.id, caption: p.text, permalink: p.link ?? undefined, media_product_type: FACEBOOK, thumbnail_url: p.picture ?? undefined, timestamp: p.at || undefined }),
  fb_ids: p.ids.length ? p.ids : [tail(p.id)],
})

// Keeps the promise on the privacy page: activity is deleted after 12 months. Runs with the daily check.
export async function pruneOld() {
  const db = supabaseAdmin(), before = (days: number) => new Date(Date.now() - days * DAY).toISOString()
  await Promise.all([
    db.from('ig_dm_log').delete().lt('created_at', before(365)),
    db.from('links').delete().lt('created_at', before(365)),
    db.from('email_asks').delete().lt('created_at', before(8)),
    db.from('processed_events').delete().lt('created_at', before(30)),
  ])
}
