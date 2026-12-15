import { dailyCheck } from '@/lib/daily'
import { originOf } from '@/lib/origin'
import { secretKey } from '@/lib/supabase/keys'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

// Vercel calls this every morning (vercel.json).
export async function GET(request: Request) {
  if (!secretKey()) return new Response('Not set up yet', { status: 503 })
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL
  try {
    return new Response(await dailyCheck(site ? `https://${site}` : originOf(request.headers)))
  } catch (e) {
    console.error('Daily check failed:', e instanceof Error ? e.message : e)
    return new Response('Failed', { status: 500 })
  }
}
