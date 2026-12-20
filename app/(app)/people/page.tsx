import type { Metadata } from 'next'
import Link from 'next/link'
import { deleteAnswer } from '@/app/actions'
import { DeleteAnswer } from '@/components/DeleteAnswer'
import { Filters } from '@/components/Filters'
import { Glow } from '@/components/Glow'
import { Thumb } from '@/components/Thumb'
import { titleOf } from '@/lib/ig/match'
import { personOf } from '@/lib/ig/network'
import { narrow, readFilter, toQuery } from '@/lib/people'
import { supabaseServer } from '@/lib/supabase/server'
import { timeAgo, type Answer, type Post, type Rule } from '@/lib/types'

export const metadata: Metadata = { title: 'People' }

const TABS = [{ kind: 'email', label: 'Emails', one: 'email', many: 'emails' }, { kind: 'phone', label: 'Phone numbers', one: 'phone number', many: 'phone numbers' }, { kind: 'other', label: 'Other', one: 'answer', many: 'answers' }] as const
const SHOWN = 200

function Person({ of }: { of: Answer }) {
  const { name, link } = personOf(of)
  return link ? <a href={link} target="_blank" rel="noreferrer">{name}</a> : <>{name}{of.network === 'facebook' && of.username ? ' on Facebook' : ''}</>
}

export default async function PeoplePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const f = readFilter(await searchParams), supabase = await supabaseServer()
  const count = (kind: Answer['kind']) => narrow(supabase.from('answers').select('id', { count: 'exact', head: true }), { ...f, kind, label: '' })
  const [list, ...counts] = await Promise.all([narrow(supabase.from('answers').select('*', { count: 'exact' }), f).order('created_at', { ascending: false }).limit(SHOWN), ...TABS.map((t) => count(t.kind))])
  const [{ data: rules }, { data: reels }, { data: labels }] = await Promise.all([
    supabase.from('ig_rules').select('id, keyword').order('id', { ascending: false }),
    supabase.from('ig_posts').select('media_id, caption_preview, thumbnail_url').order('posted_at', { ascending: false }),
    f.kind === 'other' ? supabase.from('answers').select('label').eq('kind', 'other').order('created_at', { ascending: false }).limit(1000) : { data: [] },
  ])
  const people = (list.data as Answer[] | null) ?? [], total = list.count ?? people.length, tab = TABS.find((t) => t.kind === f.kind)!
  const posts = new Map(((reels as Post[] | null) ?? []).map((p) => [p.media_id, p])), questions = [...new Set((labels ?? []).map((l) => l.label as string))]
  const filtered = Boolean(f.rule || f.reel || f.days || f.label)

  return (
    <>
      <Glow />
      <header className="head"><div><h1>People</h1><p>What people gave you to get your links</p></div></header>
      <nav className="kinds" aria-label="Kind">
        {TABS.map((t, i) => <Link key={t.kind} href={`/people?${toQuery(f, { kind: t.kind, label: '' })}`} scroll={false} aria-current={t === tab ? 'true' : undefined}><b>{(counts[i].count ?? 0).toLocaleString('en-IN')}</b>{t.label}</Link>)}
      </nav>
      {list.error ? <p className="note">This page needs a small database update. Run supabase/setup.sql again in the Supabase SQL editor. Nothing is lost: emails people gave you move here by themselves.</p> : (
        <>
          {questions.length > 1 ? <nav className="filters" aria-label="Question"><Link href={`/people?${toQuery(f, { label: '' })}`} scroll={false} aria-current={f.label ? undefined : 'true'}>All</Link>{questions.map((q) => <Link key={q} href={`/people?${toQuery(f, { label: q })}`} scroll={false} aria-current={q === f.label ? 'true' : undefined}>{q}</Link>)}</nav> : null}
          <Filters f={f} rules={((rules as Pick<Rule, 'id' | 'keyword'>[] | null) ?? []).map((r) => [String(r.id), titleOf(r.keyword)])} reels={[...posts.values()].map((p) => [p.media_id, p.caption_preview ?? 'A reel without a caption'])} />
          {people.length ? (
            <>
              <header className="part"><h2>{total.toLocaleString('en-IN')} {total === 1 ? tab.one : tab.many}</h2><a className="btn small quiet" href={`/people/csv?${toQuery(f)}`} download>Download</a></header>
              <ul className="card rows gave">
                {people.map((a) => (
                  <li key={a.id}>
                    <Thumb post={a.media_id ? posts.get(a.media_id) : null} />
                    <div>
                      {a.kind === 'phone' ? <a href={`tel:${a.value}`}><b>{a.value}</b></a> : a.kind === 'email' ? <a href={`mailto:${a.value}`}><b>{a.value}</b></a> : <b>{a.value}</b>}
                      <small>{a.kind === 'other' && !f.label ? `${a.label}. ` : ''}<Person of={a} />{a.keyword ? ` from “${a.keyword}”` : ''}, {timeAgo(a.created_at)}</small>
                    </div>
                    <DeleteAnswer id={a.id} value={a.value} action={deleteAnswer} />
                  </li>
                ))}
              </ul>
              {total > people.length ? <p className="hint">The newest {people.length} are shown. The download has all {total.toLocaleString('en-IN')}.</p> : null}
            </>
          ) : (
            <div className="empty">
              <h2>{filtered ? 'Nothing matches' : `No ${tab.many} yet`}</h2>
              <p>{filtered ? 'Try another keyword, reel or time.' : 'Open an automation and tap “Ask for something first”. People answer in the chat, then get your link.'}</p>
              <Link className="btn" href={filtered ? `/people?kind=${f.kind}` : '/'}>{filtered ? 'Show all' : 'Open automations'}</Link>
            </div>
          )}
        </>
      )}
    </>
  )
}
