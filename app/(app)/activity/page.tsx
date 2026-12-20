import type { Metadata } from 'next'
import { headers } from 'next/headers'
import Link from 'next/link'
import { Thumb } from '@/components/Thumb'
import { Change } from '@/components/Change'
import { Columns, DayColumns } from '@/components/Columns'
import { Glow } from '@/components/Glow'
import { funnel, hourName, peakHour, ranked, totals } from '@/lib/report'
import { getReport } from '@/lib/stats'
import { personOf } from '@/lib/ig/network'
import { titleOf } from '@/lib/ig/match'
import { supabaseServer } from '@/lib/supabase/server'
import { zoneOf } from '@/lib/zone'
import { count, isDm, timeAgo, type LogRow, type Post, type Rule } from '@/lib/types'

export const metadata: Metadata = { title: 'Analytics' }

const FILTERS: { key: string; label: string; events?: string[] }[] = [
  { key: 'all', label: 'Everything' },
  { key: 'dms', label: 'DMs sent', events: ['comment_dm', 'keyword_dm'] },
  { key: 'links', label: 'Links sent', events: ['file_delivered'] },
  { key: 'choices', label: 'Choices', events: ['choice'] },
  { key: 'opened', label: 'Opened', events: ['link_click'] },
  { key: 'answers', label: 'Answers', events: ['email_ask', 'email_saved', 'ask', 'answer'] },
  { key: 'follow', label: 'Asked to follow', events: ['follow_gate'] },
  { key: 'failed', label: 'Failed', events: ['error'] },
]

function describe(r: LogRow) {
  const who = personOf(r).name
  const kw = <b>{r.keyword}</b>
  switch (r.event) {
    case 'comment_dm': return <>{who} commented {kw}{r.network === 'facebook' && r.username ? ' on Facebook' : ''} and got the DM</>
    case 'keyword_dm': return <>{who} {r.detail === 'story' ? 'replied to your story with' : 'messaged you'} {kw} and got the DM</>
    case 'file_delivered': return <>{who} tapped the button for {kw} and got the link</>
    case 'link_click': return <>{who} opened the link from {kw}</>
    case 'repeat': return <>{who} commented {kw} again. They already got today’s DM</>
    case 'choice': return <>{who} chose <b>{r.detail}</b> from {kw}</>
    case 'ended': return <>{who} wrote {kw} after it ended, and got the closing message</>
    case 'test': return <>Your test account tried {kw}</>
    case 'email_ask': return <>{who} wanted {kw}, so was asked for their email</>
    case 'email_saved': return <>{who} gave you their email for {kw}</>
    case 'ask': return <>{who} wanted {kw}, so was asked for their {r.detail?.toLowerCase()}</>
    case 'answer': return <>{who} gave you their {r.detail?.toLowerCase()} for {kw}</>
    case 'follow_gate': return <>{who} wanted {kw} but doesn’t follow you yet, so was asked to</>
    case 'error': return <b>{r.username ? `A message to ${who} didn’t go out` : 'A message didn’t go out'}</b>
    default: return <>{r.event}</>
  }
}

function reason(detail: string | null) {
  try { return (JSON.parse(detail ?? '') as { message?: string }).message ?? null } catch { return detail?.match(/message[\\"]+:[\\"]+([^"\\]+)/)?.[1] ?? null }
}

function dayLabel(iso: string, timeZone: string) {
  const day = (d: Date) => d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', timeZone })
  const label = day(new Date(iso))
  return label === day(new Date()) ? 'Today' : label === day(new Date(Date.now() - 864e5)) ? 'Yesterday' : label
}

const PERIODS = [7, 30, 90]

function Bars({ rows }: { rows: { key: string | number; label: string; href?: string; total: number; post?: Post; any?: boolean }[] }) {
  const top = Math.max(...rows.map((r) => r.total))
  return (
    <ol className="bars">
      {rows.map((r) => (
        <li key={r.key} className={r.post || r.any ? 'pic' : undefined}>
          {r.post || r.any ? <Thumb post={r.post} /> : null}
          <div>
            <p>{r.href ? <Link href={r.href}>{r.label}</Link> : r.label}</p>
            <div className="bar"><i style={{ width: `${(r.total / top) * 100}%` }} /><b>{r.total.toLocaleString('en-IN')}</b></div>
          </div>
        </li>
      ))}
    </ol>
  )
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ show?: string; days?: string }> }) {
  const { show, days: asked } = await searchParams
  const days = PERIODS.find((d) => String(d) === asked) ?? 30
  const filter = FILTERS.find((f) => f.key === show) ?? FILTERS[0]
  const link = (d: number, f: string) => {
    const q = new URLSearchParams({ ...(d === 30 ? {} : { days: String(d) }), ...(f === 'all' ? {} : { show: f }) }).toString()
    return `/activity${q ? `?${q}` : ''}`
  }
  const supabase = await supabaseServer(), zone = zoneOf(await headers())
  let feed = supabase.from('ig_dm_log').select('*').order('created_at', { ascending: false }).limit(50)
  if (filter.events) feed = feed.in('event', filter.events)

  const [{ data: logRows }, report, { data: postRows }, { data: ruleRows }] = await Promise.all([
    feed, getReport(days, zone),
    supabase.from('ig_posts').select('media_id, thumbnail_url, caption_preview'),
    supabase.from('ig_rules').select('id, keyword, button_label, track_clicks, active'),
  ])
  const posts = new Map(((postRows as Post[] | null) ?? []).map((p) => [p.media_id, p]))
  const rules = (ruleRows as Pick<Rule, 'id' | 'keyword' | 'button_label' | 'track_clicks' | 'active'>[] | null) ?? []
  const period = report.daily && totals(report.daily, days, zone)
  const now = period?.now ?? { dms: count(report.by, (s) => isDm(s.event)), links: count(report.by, (s) => s.event === 'file_delivered'), opened: count(report.by, (s) => s.event === 'link_click'), emails: count(report.by, (s) => s.event === 'email_saved' || s.event === 'answer'), failed: count(report.by, (s) => s.event === 'error') }
  const before = period?.before
  const f = funnel(report.by, rules)
  const topRules = ranked(report.by, 'rule_id', 5), topPosts = ranked(report.by, 'media_id', 5)
  const peak = peakHour(report.hours)
  const steps = [{ key: 'sent', label: 'Got the DM', total: f.sent }, { key: 'got', label: 'Got the link', total: f.got }, { key: 'opened', label: 'Opened it', total: f.opened }]

  const groups: { label: string; rows: LogRow[] }[] = []
  for (const r of (logRows as LogRow[] | null) ?? []) {
    const label = dayLabel(r.created_at, zone), last = groups.at(-1)
    if (last?.label === label) last.rows.push(r)
    else groups.push({ label, rows: [r] })
  }

  return (
    <>
      <Glow />
      <header className="head">
        <h1>Analytics</h1>
        <nav className="seg" aria-label="Period">
          {PERIODS.map((d) => <Link key={d} href={link(d, filter.key)} scroll={false} aria-current={d === days ? 'true' : undefined}>{d} days</Link>)}
        </nav>
      </header>

      <dl className="figures">
        <div><dt>DMs sent</dt><dd>{now.dms.toLocaleString('en-IN')}</dd>{before ? <Change now={now.dms} before={before.dms} days={days} /> : null}</div>
        <div><dt>Links opened</dt><dd>{now.opened.toLocaleString('en-IN')}</dd>{before ? <Change now={now.opened} before={before.opened} days={days} short /> : null}</div>
        <div><dt><Link href="/people">Answers</Link></dt><dd>{now.emails.toLocaleString('en-IN')}</dd>{before ? <Change now={now.emails} before={before.emails} days={days} short /> : null}</div>
        <div><dt>{now.failed ? <Link href={`${link(days, 'failed')}#latest`}>Failed</Link> : 'Failed'}</dt><dd>{now.failed.toLocaleString('en-IN')}</dd>{before ? <Change now={now.failed} before={before.failed} days={days} short lessIsBetter /> : null}</div>
      </dl>

      {now.dms ? (
        <div className="panels">
          {period ? <section className="panel wide"><h2>DMs sent per {days > 31 ? 'week' : 'day'}</h2><DayColumns days={period.days} height={200} /></section>
            : <p className="note wide">Daily charts need a small database update. Run supabase/setup.sql again in the Supabase SQL editor.</p>}

          <section className="panel">
            <h2>How far people get</h2>
            <ol className="bars steps-down">
              {steps.map((s) => (
                <li key={s.key}><div><p>{s.label}</p><div className="bar"><i style={{ width: `${(s.total / f.sent) * 100}%` }} /><b>{Math.round((s.total / f.sent) * 100)}%</b></div></div><span className="sr-only">{s.total} people</span></li>
              ))}
            </ol>
            {f.uncounted ? <p className="hint">Opens are only counted for automations with “Count who opens it” switched on.</p> : null}
          </section>

          <section className="panel">
            <h2>Best keywords</h2>
            <Bars rows={topRules.map((t) => { const r = rules.find((x) => x.id === t.key); return { ...t, label: r ? titleOf(r.keyword) : 'Deleted automation', href: r ? `/rules/${r.id}/results` : undefined } })} />
          </section>

          {topPosts.length ? (
            <section className="panel">
              <h2>Best reels</h2>
              <Bars rows={topPosts.map((t) => ({ ...t, label: posts.get(String(t.key))?.caption_preview ?? 'An older post', post: posts.get(String(t.key)), any: true }))} />
            </section>
          ) : null}

          {report.hours.length ? (
            <section className="panel">
              <h2>{peak === null ? 'When people write' : `Busiest around ${hourName(peak)}`}</h2>
              <Columns title="DMs sent by hour of the day" unit={['DM', 'DMs']} height={140} data={Array.from({ length: 24 }, (_, h) => ({ key: String(h), value: report.hours.find((x) => x.hour === h)?.total ?? 0, name: `${hourName(h)} to ${hourName((h + 1) % 24)}`, tick: h % 6 === 0 ? hourName(h) : undefined }))} />
            </section>
          ) : null}
        </div>
      ) : <div className="empty"><h2>No DMs in the last {days} days</h2><p>Charts appear as soon as someone uses one of your keywords.</p></div>}

      <section id="latest">
        <header className="part"><h2>Latest</h2></header>
        <nav className="filters" aria-label="Show">
          {FILTERS.map((x) => <Link key={x.key} href={link(days, x.key)} scroll={false} aria-current={x === filter ? 'true' : undefined}>{x.label}</Link>)}
        </nav>
        {groups.length === 0 ? <p className="muted">Nothing here yet.</p> : groups.map((g) => (
          <section key={g.label}>
            <h3 className="day">{g.label}</h3>
            <ul className="feed">
              {g.rows.map((r) => (
                <li key={r.id}>
                  {r.event === 'error' ? <div className="oops" aria-hidden="true">!</div> : <Thumb post={r.media_id ? posts.get(r.media_id) : null} />}
                  <div>
                    {describe(r)}
                    {r.event === 'error' ? <details><summary>{reason(r.detail) ?? 'Show details'}</summary><pre>{r.detail}</pre></details> : null}
                  </div>
                  <time dateTime={r.created_at}>{timeAgo(r.created_at)}</time>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </section>
    </>
  )
}
