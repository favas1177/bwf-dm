import 'server-only'
import type { Config } from '@/lib/config'
import { runEvent } from '@/lib/ig/process'
import { isMe, type Deps } from '@/lib/ig/handlers'
import { supabaseDb } from '@/lib/ig/db'
import { syncPostsIfStale } from '@/lib/posts'
import { getState, setState, supabaseAdmin, type Admin } from '@/lib/supabase/admin'
import type { PageEvent } from './events'
import { createPage } from './page'

export type SavedPage = { id: string; name: string; canReply: boolean; expires: number; auto: boolean } // auto: Meta took our address by itself

// The number this site knows the post by: the Instagram reel's when it's the same one.
async function ownId(db: Admin, postIds: string[]): Promise<string | null> {
  if (!postIds.length) return null
  const { data, error } = await db.from('ig_posts').select('media_id').overlaps('fb_ids', postIds).limit(1)
  if (error) throw new Error(error.message)
  return (data?.[0]?.media_id as string) ?? null
}

// Runs after Meta got its answer, so nothing here may throw.
export async function processPageEvents(events: PageEvent[], origin: string, config: Config) {
  if (!events.length) return // likes, shares and the like: most of what a Page sends
  try {
    const admin = supabaseAdmin(), page = await getState<SavedPage>(admin, 'fb_page')
    const account = { id: config.fbPageId, username: '' }
    const deps: Deps = { origin, account, db: supabaseDb(admin, 'facebook'), graph: createPage(config.fbToken, config.fbPageId, page?.canReply !== false) }
    const fromOthers = events.filter((e) => e.kind !== 'comment' || !isMe(e, account)) // our own public replies come back as comments
    if (fromOthers.some((e) => e.kind === 'comment')) await setState(admin, 'fb_last_comment_at', new Date().toISOString())

    for (const e of fromOthers) {
      if (e.kind === 'comment') {
        let known = await ownId(admin, e.postIds)
        if (!known) { await syncPostsIfStale(2); known = await ownId(admin, e.postIds) } // a post from a moment ago
        e.mediaId = known ?? e.mediaId
      }
      await runEvent(e, deps)
    }
  } catch (err) {
    console.error('Facebook events failed:', err instanceof Error ? err.message : err)
  }
}
