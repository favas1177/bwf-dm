import { isPageConnected } from '@/lib/config'
import { pageEvents } from '@/lib/fb/events'
import { processPageEvents } from '@/lib/fb/process'
import { webhook } from '@/lib/webhook'

export const maxDuration = 60

export const { GET, POST } = webhook({
  verified: 'fb_verified_at', badSignature: 'fb_bad_signature_at', ready: isPageConnected,
  work: (body, origin, config) => processPageEvents(pageEvents(body), origin, config),
})
