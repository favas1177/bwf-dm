import { csv } from '@/lib/csv'
import { supabaseServer } from '@/lib/supabase/server'
import type { Contact } from '@/lib/types'

const PAGE = 1000

// Row-level security applies here too: anyone but the owner gets an empty file.
export async function GET() {
  const supabase = await supabaseServer()
  const rows: (string | null)[][] = [['email', 'instagram', 'keyword', 'date']]
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('contacts').select('*').order('id').range(from, from + PAGE - 1)
    if (error) return new Response('Could not read the emails. Try again.', { status: 500 })
    for (const c of data as Contact[]) rows.push([c.email, c.username, c.keyword, c.created_at.slice(0, 10)])
    if (data.length < PAGE) break
  }
  return new Response(csv(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="bwf-dm-emails-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
  })
}
