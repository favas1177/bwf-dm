import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { refreshPosts } from '@/app/actions'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { Tags, Thumb } from '@/components/Thumb'
import { appsOf, FACEBOOK } from '@/lib/fb/pair'
import { titleOf } from '@/lib/ig/match'
import { keepPostsFresh } from '@/lib/posts'
import { getReport } from '@/lib/stats'
import { supabaseServer } from '@/lib/supabase/server'
import { zoneOf } from '@/lib/zone'
import { count, type Post, type Rule } from '@/lib/types'

export const metadata: Metadata = { title: 'Posts' }

const VIEWS = [
  { key: 'newest', label: 'Newest' },
  { key: 'top', label: 'Most DMs' },
  { key: 'without', label: 'No keyword yet' },
]

export default async function PostsPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const asked = (await searchParams).view
  const view = VIEWS.some((v) => v.key === asked) ? asked : 'newest'
  const supabase = await supabaseServer(), zone = zoneOf(await headers())
  const read = () => supabase.from('ig_posts').select('*').order('posted_at', { ascending: false }).limit(60)
  const [first, { data: ruleRows }, report] = await Promise.all([
    read(),
    supabase.from('ig_rules').select('id, keyword, media_id, on_comment').eq('active', true),
    getReport(365, zone),
  ])
  await keepPostsFresh(Boolean(first.data?.length))
  const all = ((first.data?.length ? first.data : (await read()).data) ?? []) as Post[]
  const rules = ((ruleRows as Pick<Rule, 'id' | 'keyword' | 'media_id' | 'on_comment'>[] | null) ?? []).filter((r) => r.on_comment !== false)
  const everywhere = rules.filter((r) => !r.media_id)

  const cards = all.map((post) => ({
    post,
    own: rules.filter((r) => r.media_id === post.media_id),
    sent: count(report.by, (s) => s.media_id === post.media_id && s.event === 'comment_dm'),
  }))
  const paged = all.some((p) => appsOf(p).facebook) // tags only help once a Page is connected
  const without = cards.filter((c) => !c.own.length)
  const shown = view === 'top' ? cards.filter((c) => c.sent).sort((a, b) => b.sent - a.sent) : view === 'without' ? without : cards

  return (
    <>
      <Glow />
      <header className="head">
        <div>
          <h1>Posts</h1>
          {all.length ? <p>{everywhere.length
            ? <>Work on every reel: {everywhere.map((r, i) => <span key={r.id}>{i ? ', ' : ''}<Link href={`/rules/${r.id}`}>{titleOf(r.keyword)}</Link></span>)}</>
            : `${all.length - without.length} of ${all.length} reels send a DM`}</p> : null}
        </div>
        <form action={refreshPosts}><button className="link" type="submit">Refresh</button></form>
      </header>

      {all.length === 0 ? (
        <div className="empty">
          <h2>No posts yet</h2>
          <p>Your reels show up here once Instagram is connected.</p>
          <Link className="btn" href="/setup">Open setup</Link>
        </div>
      ) : (
        <>
          <nav className="words" aria-label="Show">
            {VIEWS.map((v) => <Link key={v.key} href={v.key === 'newest' ? '/posts' : `/posts?view=${v.key}`} aria-current={v.key === view ? 'true' : undefined}>{v.label}</Link>)}
          </nav>
          {shown.length ? (
            <div className="wall">
              {shown.map(({ post: p, own, sent }) => (
                <article key={p.media_id} className="reel">
                  <Link className="pic" href={own.length ? `/rules/${own[0].id}` : `/rules/new?media=${p.media_id}`} aria-label={`${own.length ? `Open ${titleOf(own[0].keyword)}` : 'Add a keyword'}: ${p.caption_preview ?? 'a reel'}`}>
                    <Thumb post={p} />
                    {paged ? <Tags post={p} /> : null}
                    {own.length ? <span className="word">{titleOf(own[0].keyword)}{own.length > 1 ? ` +${own.length - 1}` : ''}</span> : <span className="plus"><Icon name="plus" size={18} /></span>}
                    {sent ? <span className="sent">{sent.toLocaleString('en-IN')}</span> : null}
                  </Link>
                  <p className="text">{p.caption_preview}</p>
                  <p className="hint">{p.posted_at ? new Date(p.posted_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: zone }) : ''}{p.link ? <a href={p.link} target="_blank" rel="noreferrer">{p.media_type === FACEBOOK ? 'Facebook' : 'Instagram'}</a> : p.media_type === FACEBOOK ? <span>Facebook</span> : null}</p>
                </article>
              ))}
            </div>
          ) : (
            <div className="empty">
              <h2>{view === 'top' ? 'No DMs from comments yet' : 'Every reel has a keyword'}</h2>
              <p>{view === 'top' ? 'Once people comment your keywords, your best reels line up here.' : 'Nothing left to do here.'}</p>
            </div>
          )}
        </>
      )}
    </>
  )
}
