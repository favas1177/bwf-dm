import { headers } from 'next/headers'
import Link from 'next/link'
import { ActiveSwitch } from '@/components/ActiveSwitch'
import { Change } from '@/components/Change'
import { DayColumns } from '@/components/Columns'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { Thumb } from '@/components/Thumb'
import { choicesOf, hasEnded } from '@/lib/ig/choices'
import { titleOf } from '@/lib/ig/match'
import { keepPostsFresh } from '@/lib/posts'
import { totals } from '@/lib/report'
import { getReport } from '@/lib/stats'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import { toneOf } from '@/lib/tone'
import { zoneOf } from '@/lib/zone'
import { count, isDm, type Post, type Rule } from '@/lib/types'

const DAYS = 7
const PLACES = [
  { key: '', label: 'All', test: () => true },
  { key: 'comments', label: 'Comments', test: (r: Rule) => r.on_comment !== false },
  { key: 'stories', label: 'Stories', test: (r: Rule) => r.on_story },
  { key: 'dms', label: 'DMs', test: (r: Rule) => r.on_dm },
]

function whatItDoes(r: Rule) {
  const choices = choicesOf(r).map((c) => c.title)
  const what = choices.length ? `Asks ${choices.slice(0, -1).join(', ')} or ${choices.at(-1)}` : r.ask_email ? 'Collects emails' : r.require_follow ? 'Followers first' : 'Sends your link'
  return hasEnded(r) ? 'Ended' : !r.active && r.testing ? 'Testing with your second account' : r.on_comment === false ? `${what} in ${r.on_dm ? 'DMs' : 'stories'}` : what
}

export default async function HomePage({ searchParams }: { searchParams: Promise<{ in?: string }> }) {
  const asked = (await searchParams).in, place = PLACES.find((p) => p.key === asked) ?? PLACES[0]
  const supabase = await supabaseServer(), zone = zoneOf(await headers())
  const admin = secretKey() ? supabaseAdmin() : null
  const [{ data: ruleRows }, { data: postRows }, report, working, problem] = await Promise.all([
    supabase.from('ig_rules').select('*').order('active', { ascending: false }).order('priority').order('id', { ascending: false }),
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
  const dmsOf = (id: number) => count(report.by, (s) => s.rule_id === id && isDm(s.event))
  const best = [...rules].sort((a, b) => dmsOf(b.id) - dmsOf(a.id))[0]
  const setup = working ? null : <p className="note">Instagram isn’t sending comments here yet. <Link href="/setup">Finish setup</Link></p>

  if (!rules.length) {
    return (
      <div className="first">
        <Glow tone={toneOf(0)} />
        {setup}
        <h1>Pick a word.<br />Send a link.</h1>
        <p>When someone comments your keyword, they get a DM from you with whatever you want to share.</p>
        <Link className="btn" href="/rules/new">Create your first automation</Link>
      </div>
    )
  }

  const shown = rules.filter(place.test)
  const newest = list[0]
  const uncovered = newest && !rules.some((r) => r.active && r.on_comment !== false && (!r.media_id || r.media_id === newest.media_id))

  return (
    <div className="home">
      <Glow tone={toneOf(best.id)} cover={best.media_id ? posts.get(best.media_id)?.thumbnail_url : undefined} />
      <section className="hero">
        <h1><small>{sent === 1 ? 'DM' : 'DMs'} this week</small>{sent.toLocaleString('en-IN')}</h1>
        {period ? <Change now={period.now.dms} before={period.before.dms} days={DAYS} /> : null}
        {period && sent ? <DayColumns days={period.days} height={128} /> : sent ? null : <p className="muted">Write one of your keywords from another account to see the first one arrive.</p>}
      </section>

      <section className="list">
        {setup}
        {working && problem ? <p className="note bad">{problem} <Link href={problem.includes('Analytics') ? '/activity?show=failed#latest' : '/setup'}>{problem.includes('Analytics') ? 'See what failed' : 'Open setup'}</Link></p> : null}
        {uncovered ? <p className="note">Your newest reel has no keyword yet. <Link href={`/rules/new?media=${newest.media_id}`}>Add one</Link></p> : null}
        <nav className="words" aria-label="Show">{PLACES.map((p) => <Link key={p.key} href={p.key ? `/?in=${p.key}` : '/'} scroll={false} aria-current={p === place ? 'true' : undefined}>{p.label}</Link>)}</nav>
        {shown.length ? (
          <div className="card autos">
            {shown.map((r) => {
              const dms = dmsOf(r.id), ended = hasEnded(r)
              return (
                <article key={r.id} className={r.active && !ended ? undefined : 'off'}>
                  {r.on_comment !== false ? <Thumb post={r.media_id ? posts.get(r.media_id) : undefined} any={r.media_id ? undefined : 'Any'} /> : <span className="thumb chat"><Icon name="home" /></span>}
                  <div><h2><Link href={r.active || ended ? `/rules/${r.id}/results` : `/rules/${r.id}`}>{titleOf(r.keyword)}</Link></h2><p>{whatItDoes(r)}</p></div>
                  <b><span className="sr-only">DMs this week: </span>{dms.toLocaleString('en-IN')}</b>
                  <ActiveSwitch id={r.id} active={r.active} keyword={titleOf(r.keyword)} />
                </article>
              )
            })}
          </div>
        ) : <p className="muted pad">No automation listens here yet. <Link href="/rules/new">Make one</Link></p>}
      </section>
    </div>
  )
}
