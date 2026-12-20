import { after } from 'next/server'
import { whichKeyword } from '@/lib/ig/match'
import { isRobot } from '@/lib/robots'
import { supabaseAdmin } from '@/lib/supabase/admin'

export const dynamic = 'force-dynamic'

const gone = () => new Response('<!doctype html><meta name="viewport" content="width=device-width"><title>Link not found</title><body style="font:18px system-ui;background:#0a0a0a;color:#f2f0eb;padding:15vh 24px"><h1 style="font-size:28px">This link doesn’t work any more</h1><p>Comment the keyword again to get a new one.</p>', { status: 404, headers: { 'Content-Type': 'text/html; charset=utf-8' } })

// A counted link from a DM. Sends the person on at once; the counting happens after.
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  if (!/^[\w-]{8,24}$/.test(code)) return gone()
  const db = supabaseAdmin()
  const { data: link } = await db.from('links').select('*').eq('code', code).maybeSingle()
  if (!link || !/^https?:\/\//i.test(link.url)) return gone()

  if (!link.clicked_at && !isRobot(request.headers.get('user-agent'))) {
    after(async () => {
      // Only the first open counts. "is null" keeps two quick taps from both counting.
      const { data: first } = await db.from('links').update({ clicked_at: new Date().toISOString() }).eq('code', code).is('clicked_at', null).select('code')
      if (!first?.length) return
      const [{ data: rule }, { data: seen }] = await Promise.all([
        db.from('ig_rules').select('*').eq('id', link.rule_id).maybeSingle(),
        db.from('ig_dm_log').select('*').eq('ig_user_id', link.ig_user_id ?? '').not('username', 'is', null).order('created_at', { ascending: false }).limit(1),
      ])
      if (rule?.testing && !rule.active) return // the owner trying it out
      await db.from('ig_dm_log').insert({ event: 'link_click', status: 'opened', ...(link.choice ? { detail: link.choice } : {}), ig_user_id: link.ig_user_id, username: seen?.[0]?.username, ...(seen?.[0]?.network ? { network: seen[0].network } : {}), rule_id: link.rule_id, keyword: rule && whichKeyword('', rule.keyword), media_id: rule?.media_id })
    })
  }
  return new Response(null, { status: 302, headers: { Location: link.url, 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}
