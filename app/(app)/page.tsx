import { headers } from 'next/headers'
import Link from 'next/link'
import { ActiveSwitch } from '@/components/ActiveSwitch'
import { Change } from '@/components/Change'
import { DayColumns } from '@/components/Columns'
import { Thumb } from '@/components/Thumb'
import { titleOf, whichKeyword } from '@/lib/ig/match'
import { keepPostsFresh } from '@/lib/posts'
import { funnel, totals } from '@/lib/report'
import { getReport } from '@/lib/stats'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import { zoneOf } from '@/lib/zone'
import { count, isDm, type Post, type Rule, type Stat } from '@/lib/types'

const DAYS = 30

function whereItWorks(r: Rule, post?: Post) {
  const places = []
  if (r.on_comment !== false) places.push(r.media_id ? `comments on “${post?.caption_preview ?? 'one post'}”` : 'comments on any post')
  if (r.on_story) places.push('story replies')
  if (r.on_dm) places.push('DMs')
  const text = places.join(', ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// How far people get: a thin bar with its share beside it.
function Share({ label, part, whole }: { label: string; part: number; whole: number }) {
  const pct = whole ? Math.round((part / whole) * 100) : 0
  return (
    <div className="share">
      <span>{label}</span><b>{whole ? `${pct}%` : '–'}</b>
      <i aria-hidden="true"><i style={{ width: `${pct}%` }} /></i>
    </div>
  )
}

function Automation({ r, post, by }: { r: Rule; post?: Post; by: Stat[] }) {
  const f = funnel(by.filter((s) => s.rule_id === r.id), [r])
  return (
    <article className={`auto${r.active ? '' : ' off'}`}>
      <Link href={`/rules/${r.id}`} className="go"><span className="sr-only">Edit {titleOf(r.keyword)}</span></Link>
      <Thumb post={post} any={r.media_id ? undefined : 'Any post'} />
      <div className="what">
        <h3>{titleOf(r.keyword)}</h3>
        <p>{whereItWorks(r, post)}</p>
      </div>
      <p className="total"><b>{f.sent.toLocaleString('en-IN')}</b> {f.sent === 1 ? 'DM' : 'DMs'}</p>
      <div className="shares">
        {r.button_label ? <Share label="Got the link" part={f.got} whole={f.sent} /> : null}
        {r.track_clicks ? <Share label="Opened it" part={f.opened} whole={f.sent} /> : null}
      </div>
      <ActiveSwitch id={r.id} active={r.active} keyword={titleOf(r.keyword)} />
    </article>
  )
}

export default async function HomePage() {
  const supabase = await supabaseServer(), zone = zoneOf(await headers())
  const admin = secretKey() ? supabaseAdmin() : null
  const [{ data: ruleRows }, { data: postRows }, report, working, problem] = await Promise.all([
    supabase.from('ig_rules').select('*').order('active', { ascending: false }).order('priority').order('id'),
    supabase.from('ig_posts').select('media_id, caption_preview, thumbnail_url, posted_at').order('posted_at', { ascending: false }),
    getReport(DAYS, zone),
    admin && getState(admin, 'last_webhook_at').catch(() => null),
    admin && getState<string>(admin, 'problem').catch(() => null),
  ])
  const rules = (ruleRows as Rule[] | null) ?? [], list = (postRows as Post[] | null) ?? []
  await keepPostsFresh(list.length > 0)
  const posts = new Map(list.map((p) => [p.media_id, p]))
  const period = report.daily && totals(report.daily, DAYS, zone)
  const sent = period ? period.now.dms : count(report.by, (s) => isDm(s.event))

  const newest = list[0]
  const own = newest ? rules.filter((r) => r.active && r.on_comment !== false && r.media_id === newest.media_id) : []
  const anywhere = rules.filter((r) => r.active && r.on_comment !== false && !r.media_id)
  const newestSent = newest ? count(report.by, (s) => s.media_id === newest.media_id && s.event === 'comment_dm') : 0

  if (!rules.length) {
    return (
      <>
        <h1 className="sr-only">Home</h1>
        {working ? null : <p className="note">Instagram isn’t sending comments here yet. <Link href="/setup">Finish setup</Link></p>}
        <div className="start">
          <h2>Pick a word.<br />Send a link.</h2>
          <p>When someone comments your keyword, they get a DM from you with whatever you want to share.</p>
          <Link className="btn" href="/rules/new">Create your first automation</Link>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="sr-only">Home</h1>
      {working ? null : <p className="note">Instagram isn’t sending comments here yet. <Link href="/setup">Finish setup</Link></p>}
      {working && problem ? <p className="note bad">{problem} <Link href={problem.includes('Analytics') ? '/activity?show=failed#latest' : '/setup'}>{problem.includes('Analytics') ? 'See what failed' : 'Open setup'}</Link></p> : null}

      <div className={`overview${newest ? '' : ' alone'}`}>
        <section className="hero" aria-label={`Last ${DAYS} days`}>
          <p className="big">{sent.toLocaleString('en-IN')}</p>
          <p className="big-label">{sent === 1 ? 'DM' : 'DMs'} sent in the last {DAYS} days</p>
          {period ? <Change now={period.now.dms} before={period.before.dms} days={DAYS} /> : null}
          {period && sent ? <DayColumns days={period.days} height={150} /> : null}
          {sent ? null : <p className="muted">Comment one of your keywords from another account to see the first one arrive.</p>}
        </section>

        {newest ? (
          <section className="newest" aria-label="Your newest reel">
            <Thumb post={newest} />
            <div>
              <h2>Your newest reel</h2>
              <p className="text">{newest.caption_preview}</p>
              {own.length ? (
                <>
                  <p><b>{newestSent.toLocaleString('en-IN')}</b> {newestSent === 1 ? 'DM' : 'DMs'} so far</p>
                  <div className="tags">{own.map((r) => <Link key={r.id} href={`/rules/${r.id}`}>{titleOf(r.keyword)}</Link>)}</div>
                </>
              ) : (
                <>
                  <p className="muted">{anywhere.length ? `No keyword of its own yet. “${whichKeyword('', anywhere[0].keyword)}” still works here.` : 'No keyword yet, so comments get no DM.'}</p>
                  <Link className="btn" href={`/rules/new?media=${newest.media_id}`}>Add a keyword</Link>
                </>
              )}
            </div>
          </section>
        ) : null}
      </div>

      <section>
        <header className="part">
          <h2>Automations</h2>
          <Link className="btn quiet" href="/rules/new">New automation</Link>
        </header>
        <div className="autos">
          {rules.map((r) => <Automation key={r.id} r={r} post={r.media_id ? posts.get(r.media_id) : undefined} by={report.by} />)}
        </div>
      </section>
    </>
  )
}
