import 'server-only'
import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { getConfig, type Config } from '@/lib/config'
import { looksSigned, verifySignature } from '@/lib/ig/signature'
import { originOf } from '@/lib/origin'
import { setState, supabaseAdmin } from '@/lib/supabase/admin'

// Instagram and Facebook events come to different addresses, but arrive and are checked the same way.
type Door = { verified: string; badSignature: string; ready: (c: Config) => boolean; work: (body: unknown, origin: string, config: Config) => Promise<void> }

const same = (a: string, b: string) => a.length > 0 && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const note = (key: string) => after(() => setState(supabaseAdmin(), key, new Date().toISOString()).catch(() => {}))

export function webhook(door: Door) {
  let lastBadNote = 0
  return {
    // Meta calls this once when the webhook is saved. It also ticks the step on the Setup page.
    async GET(request: Request) {
      const q = new URL(request.url).searchParams
      if (q.get('hub.mode') === 'subscribe' && same((await getConfig()).verifyToken, q.get('hub.verify_token') ?? '')) {
        note(door.verified)
        return new Response(q.get('hub.challenge') ?? '', { headers: { 'Content-Type': 'text/plain' } })
      }
      return new Response('Forbidden', { status: 403 })
    },
    // Comments, messages and button taps. Meta gets its answer at once, the work happens after.
    async POST(request: Request) {
      const signature = request.headers.get('x-hub-signature-256')
      if (!looksSigned(signature)) return new Response('Unsigned', { status: 401 })
      const [raw, config] = await Promise.all([request.text(), getConfig()])
      if (!door.ready(config)) return new Response('Not set up yet', { status: 503 })
      if (!verifySignature(raw, signature, config.appSecret)) {
        // Remember it for the Setup page, at most once a minute.
        if (Date.now() - lastBadNote > 60_000) {
          lastBadNote = Date.now()
          note(door.badSignature)
        }
        return new Response('Bad signature', { status: 401 })
      }
      let body: unknown = null
      try { body = JSON.parse(raw) } catch { /* signed but not JSON: nothing to do */ }
      after(() => door.work(body, originOf(request.headers), config))
      return new Response('OK')
    },
  }
}
