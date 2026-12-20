import 'server-only'
import type { Config } from '@/lib/config'
import { runEvent } from '@/lib/ig/process'
import { isMe, type Deps, type Outcome } from '@/lib/ig/handlers'
import { supabaseDb } from '@/lib/ig/db'
import { syncPostsIfStale } from '@/lib/posts'
import { getState, setState, supabaseAdmin, type Admin } from '@/lib/supabase/admin'
import type { PageEvent } from './events'
import { createPage } from './page'

export type SavedPage = { id: string; name: string; canReply: boolean; expires: number; auto: boolean } // auto: Meta took our address by itself

// What became of the newest Facebook comment, for the Facebook page. Never holds its text or who wrote it.
export type LastComment = { at: string; result: Outcome; known: boolean }

// The number this site knows the post by: the Instagram reel's when it's the same one.
async function ownId(db: Admin, ids: string[]): Promise<string | null> {
  if (!ids.length) return null
  const { data, error } = await db.from('ig_posts').select('media_id').overlaps('fb_ids', ids).limit(1)
  if (error) throw new Error(error.message)
  return (data?.[0]?.media_id as string) ?? null
}

// Facebook can use a number for a reel that none of its lists mention. Its posting time gives it away.
async function byTime(db: Admin, page: ReturnType<typeof createPage>, e: { mediaId: string; postIds: string[] }): Promise<string | null> {
  for (const id of [e.mediaId, ...e.postIds].filter(Boolean)) {
    const post = await page.getPost(id), at = post.ok ? Date.parse(post.data.created_time ?? '') : NaN
    if (Number.isNaN(at)) continue
    const { data } = await db.from('ig_posts').select('media_id, posted_at, fb_ids').gte('posted_at', new Date(at - 18e4).toISOString()).lte('posted_at', new Date(at + 18e4).toISOString())
    const best = (data ?? []).sort((a, b) => Math.abs(Date.parse(a.posted_at) - at) - Math.abs(Date.parse(b.posted_at) - at))[0]
    if (!best) return null
    await db.from('ig_posts').update({ fb_ids: [...new Set([...(best.fb_ids ?? []), ...e.postIds])] }).eq('media_id', best.media_id) // known from now on
    return best.media_id as string
  }
  return null
}

// Posted after the last look at the lists? Then look again now, instead of in a minute or two.
async function isNews(db: Admin, page: ReturnType<typeof createPage>, postId: string) {
  const [post, last] = await Promise.all([page.getPost(postId), getState<string>(db, 'posts_synced_at')])
  return post.ok && Date.parse(post.data.created_time ?? '') > Date.parse(last ?? '') - 6e4
}

// Runs after Meta got its answer, so nothing here may throw.
export async function processPageEvents(events: PageEvent[], origin: string, config: Config) {
  if (!events.length) return // likes, shares and the like: most of what a Page sends
  try {
    const admin = supabaseAdmin(), page = await getState<SavedPage>(admin, 'fb_page')
    const account = { id: config.fbPageId, username: '' }, graph = createPage(config.fbToken, config.fbPageId, page?.canReply !== false)
    const deps: Deps = { origin, account, db: supabaseDb(admin, 'facebook'), graph }
    const fromOthers = events.filter((e) => e.kind !== 'comment' || !isMe(e, account)) // our own public replies come back as comments

    for (const e of fromOthers) {
      if (e.kind !== 'comment') { await runEvent(e, deps); continue }
      let known = await ownId(admin, e.postIds)
      if (!known) { await syncPostsIfStale((await isNews(admin, graph, e.mediaId)) ? 0 : 2); known = (await ownId(admin, e.postIds)) ?? (await byTime(admin, graph, e)) } // a post from a moment ago
      e.mediaId = known ?? e.mediaId
      const result = await runEvent(e, deps)
      await setState(admin, 'fb_last_comment', { at: new Date().toISOString(), result: typeof result === 'string' ? result : 'failed', known: Boolean(known) } satisfies LastComment)
    }
  } catch (err) {
    console.error('Facebook events failed:', err instanceof Error ? err.message : err)
  }
}
