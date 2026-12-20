import { isConnected } from '@/lib/config'
import { normalizeEvents, wordless } from '@/lib/ig/normalize'
import { processEvents } from '@/lib/ig/process'
import { webhook } from '@/lib/webhook'

export const maxDuration = 60

export const { GET, POST } = webhook({
  verified: 'webhook_verified_at', badSignature: 'last_bad_signature_at', ready: isConnected,
  // Page events belong to ./facebook. Their people and posts have other numbers, so they must not be taken for Instagram ones.
  work: async (body, origin, config) => { if ((body as { object?: string } | null)?.object !== 'page') await processEvents(normalizeEvents(body), origin, config, wordless(body)) },
})
