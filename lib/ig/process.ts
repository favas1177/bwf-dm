import 'server-only'
import type { Config } from '@/lib/config'
import { syncPostsIfStale } from '@/lib/posts'
import { setState, supabaseAdmin } from '@/lib/supabase/admin'
import { handleComment, handleMessage, handlePostback } from './handlers'
import type { LastMessage } from '@/lib/setup'
import type { IgEvent } from './normalize'
import { getRuntime } from './runtime'

const MINUTE = 60_000
let noted = 0, synced = 0 // per server instance: saves the database a write for every event on a busy day

// Runs after Meta got its answer, so nothing here may throw.
export async function processEvents(events: IgEvent[], origin: string, config: Config, silent: 'dm' | 'story' | null = null) {
  try {
    if (Date.now() - noted > MINUTE) {
      noted = Date.now()
      await setState(supabaseAdmin(), 'last_webhook_at', new Date().toISOString())
    }
    if (silent) await setState(supabaseAdmin(), 'last_message', { at: new Date().toISOString(), on: silent, result: 'no words' } satisfies LastMessage)
    if (!events.length) return // an echo of our own message, for example
    const deps = await getRuntime(origin, config)
    if (!deps) return

    for (const e of events) {
      try {
        if (e.kind === 'comment') await handleComment(e, deps)
        else if (e.kind === 'message') {
          const heard = await handleMessage(e, deps)
          const { result, keyword } = heard
          if (result !== 'skipped') await setState(deps.admin, 'last_message', { at: new Date().toISOString(), on: e.on, result, keyword } satisfies LastMessage)
        }
        else await handlePostback(e, deps)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unknown error'
        console.error('Event failed:', message)
        await deps.db.log({ event: 'error', status: 'failed', ig_user_id: e.kind === 'comment' ? e.fromId : e.senderId, detail: JSON.stringify({ message }) }).catch(() => {})
      }
    }

    // Comments often mean a new reel, so keep the list in the dashboard fresh.
    if (events.some((e) => e.kind === 'comment') && Date.now() - synced > 15 * MINUTE) {
      synced = Date.now()
      await syncPostsIfStale(15)
    }
  } catch (err) {
    console.error('Webhook processing failed:', err instanceof Error ? err.message : err)
  }
}
