import type { Metadata } from 'next'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { RuleEditor } from '@/components/RuleEditor'
import type { IgAccount } from '@/lib/ig/graph'
import { originOf } from '@/lib/origin'
import { keepPostsFresh } from '@/lib/posts'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import type { Post, Rule } from '@/lib/types'

export const metadata: Metadata = { title: 'Automation' }
export const maxDuration = 60 // catch-up reads and sends from this page

export default async function RulePage({ params, searchParams }: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ saved?: string; media?: string }>
}) {
  const { id } = await params
  const { saved, media } = await searchParams
  if (id !== 'new' && !/^\d+$/.test(id)) notFound()
  const supabase = await supabaseServer()
  const [{ data: posts }, { data: rule }, account] = await Promise.all([
    supabase.from('ig_posts').select('media_id, caption_preview, thumbnail_url').order('posted_at', { ascending: false }).limit(50),
    id === 'new' ? { data: null } : supabase.from('ig_rules').select('*').eq('id', Number(id)).maybeSingle(),
    secretKey() ? getState<IgAccount>(supabaseAdmin(), 'account').catch(() => null) : null,
  ])
  if (id !== 'new' && !rule) notFound()
  await keepPostsFresh(Boolean(posts?.length))

  return <RuleEditor key={id} rule={rule as Rule | null} posts={(posts as Post[] | null) ?? []} justSaved={saved === '1'} initialMedia={media ?? ''} username={account?.username ?? ''} host={new URL(originOf(await headers())).host} />
}
