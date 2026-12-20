import { csv } from '@/lib/csv'
import { narrow, readFilter } from '@/lib/people'
import { supabaseServer } from '@/lib/supabase/server'
import type { Answer } from '@/lib/types'

const PAGE = 1000

// The list as it's filtered on the page. Row-level security applies here too: anyone but the owner gets an empty file.
export async function GET(request: Request) {
  const f = readFilter(Object.fromEntries(new URL(request.url).searchParams)), supabase = await supabaseServer()
  const { data: posts } = await supabase.from('ig_posts').select('media_id, link')
  const links = new Map((posts ?? []).map((p) => [p.media_id as string, p.link as string | null]))
  const rows: (string | null)[][] = [[f.kind === 'other' ? 'answer' : f.kind, ...(f.kind === 'other' ? ['question'] : []), 'instagram', 'facebook', 'keyword', 'reel', 'date']]
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await narrow(supabase.from('answers').select('*'), f).order('id').range(from, from + PAGE - 1)
    if (error) return new Response('Could not read the list. Try again.', { status: 500 })
    for (const a of data as Answer[]) rows.push([a.value, ...(f.kind === 'other' ? [a.label] : []), ...(a.network === 'facebook' ? [null, a.username ?? 'Name hidden'] : [a.username, null]), a.keyword, (a.media_id && links.get(a.media_id)) || null, a.created_at.slice(0, 10)])
    if (data.length < PAGE) break
  }
  return new Response(csv(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bwf-dm-${f.kind}-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
  })
}
