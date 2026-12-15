import { timingSafeEqual } from 'node:crypto'
import { after } from 'next/server'
import { getConfig, isConnected } from '@/lib/config'
import { normalizeEvents, wordless } from '@/lib/ig/normalize'
import { processEvents } from '@/lib/ig/process'
import { looksSigned, verifySignature } from '@/lib/ig/signature'
import { originOf } from '@/lib/origin'
import { setState, supabaseAdmin } from '@/lib/supabase/admin'

export const maxDuration = 60

const same = (a: string, b: string) => a.length > 0 && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b))
const note = (key: string) => after(() => setState(supabaseAdmin(), key, new Date().toISOString()).catch(() => {}))

// Meta calls this once when you save the webhook. It also ticks the step on the Setup page.
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams
  if (q.get('hub.mode') === 'subscribe' && same((await getConfig()).verifyToken, q.get('hub.verify_token') ?? '')) {
    note('webhook_verified_at')
    return new Response(q.get('hub.challenge') ?? '', { headers: { 'Content-Type': 'text/plain' } })
  }
  return new Response('Forbidden', { status: 403 })
}

let lastBadNote = 0

// Comments, messages and button taps. Meta gets its answer at once, the work happens after.
export async function POST(request: Request) {
  const signature = request.headers.get('x-hub-signature-256')
  if (!looksSigned(signature)) return new Response('Unsigned', { status: 401 })
  const [raw, config] = await Promise.all([request.text(), getConfig()])
  if (!isConnected(config)) return new Response('Not set up yet', { status: 503 })
  if (!verifySignature(raw, signature, config.appSecret)) {
    // Remember it for the Setup page, at most once a minute.
    if (Date.now() - lastBadNote > 60_000) {
      lastBadNote = Date.now()
      note('last_bad_signature_at')
    }
    return new Response('Bad signature', { status: 401 })
  }
  let body: unknown = null
  try { body = JSON.parse(raw) } catch { /* signed but not JSON: nothing to do */ }
  after(() => processEvents(normalizeEvents(body), originOf(request.headers), config, wordless(body)))
  return new Response('OK')
}
