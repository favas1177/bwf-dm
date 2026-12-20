import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteRule } from '@/app/actions'
import { Status } from '@/components/Status'
import { CatchUp } from '@/components/CatchUp'
import { DeleteRule } from '@/components/DeleteRule'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { Thumb } from '@/components/Thumb'
import { askName, asksOf } from '@/lib/ig/ask'
import { choicesOf, hasEnded } from '@/lib/ig/choices'
import { titleOf } from '@/lib/ig/match'
import { isWaiting, reelLabel } from '@/lib/next-reel'
import { tally, type RuleReport } from '@/lib/report'
import { isOwner } from '@/lib/owner'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import type { Post, Rule } from '@/lib/types'

export const metadata: Metadata = { title: 'Results' }
export const maxDuration = 60 // catch-up reads and sends from this page

const DAYS = 365
const n = (v: number) => v.toLocaleString('en-IN')

export default async function ResultsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id)
  if (!Number.isSafeInteger(id) || id < 1) notFound()
  const supabase = await supabaseServer()
  const [{ data }, { data: report, error }] = await Promise.all([
    supabase.from('ig_rules').select('*').eq('id', id).maybeSingle(),
    supabase.rpc('rule_report', { rule: id, days: DAYS }),
  ])
  if (!data) notFound()
  const rule = data as Rule, numbers = error ? null : (report as RuleReport), choices = choicesOf(rule), ended = hasEnded(rule), asks = asksOf(rule)
  const tester = secretKey() && (await isOwner()) === true ? await getState<string>(supabaseAdmin(), 'tester').catch(() => null) : null
  const { data: post } = rule.media_id ? await supabase.from('ig_posts').select('media_id, caption_preview, thumbnail_url').eq('media_id', rule.media_id).maybeSingle() : { data: null }
  const bars = numbers ? tally(choices.map((c) => c.title), numbers) : []

  return (
    <div className="results focus">
      <Glow />
      <header>
        <Link className="round" href="/" aria-label="Back to Home"><Icon name="back" /></Link><h1 className="sr-only">Results</h1><span style={{ flex: 1 }} />
        <Link className="round" href={`/rules/${id}/share`} aria-label="Share as a recipe"><Icon name="share" size={20} /></Link>
      </header>
      <div className="who">
        {rule.on_comment !== false ? <Thumb post={post as Post | null} any={reelLabel(rule)} /> : <span className="thumb chat"><Icon name="home" size={28} /></span>}
        <div><h2>{titleOf(rule.keyword)}</h2><Status id={id} now={rule.active ? 'live' : rule.testing ? 'test' : 'off'} name={titleOf(rule.keyword)} tester={tester ?? ''} ended={ended} /></div>
      </div>

      {numbers ? (
        <>
          <dl className="card trio">
            <div><dt>got the DM</dt><dd>{n(numbers.got)}</dd></div>
            {choices.length ? <div><dt>chose</dt><dd>{n(numbers.chose)}</dd></div> : rule.button_label ? <div><dt>got the link</dt><dd>{n(numbers.sent)}</dd></div> : null}
            {rule.track_clicks ? <div><dt>opened it</dt><dd>{n(numbers.opened)}</dd></div> : null}
            {asks.length ? <div><dt>answered</dt><dd>{n(numbers.emails)}</dd></div> : null}
          </dl>
          {choices.length ? (
            <section>
              <h2>{numbers.chose ? `What ${n(numbers.chose)} ${numbers.chose === 1 ? 'person' : 'people'} chose` : 'What people choose'}</h2>
              <ul className="fills">
                {bars.map((b) => <li key={b.title}><i style={{ width: `${b.share}%` }} /><b>{b.title}{b.gone ? <small> (removed)</small> : null}</b>{rule.track_clicks ? <small>{n(b.opened)} opened</small> : null}<strong>{n(b.chose)}</strong></li>)}
              </ul>
            </section>
          ) : null}
        </>
      ) : <p className="note">Results need a small database update. Run supabase/setup.sql again in the Supabase SQL editor.</p>}

      {asks.length ? <Link className="card row" href={`/people?rule=${id}&kind=${asks[0].kind}`}><span className="tile"><Icon name="people" size={20} /></span><span className="row-text"><b>See their answers</b><small>{asks.map(askName).join(', ')}</small></span><Icon name="next" size={19} /></Link> : null}
      {rule.active && !ended && rule.on_comment !== false && rule.on_instagram !== false && !isWaiting(rule) ? <div className="card pad"><CatchUp ruleId={id} /></div> : null}
      <DeleteRule id={id} name={titleOf(rule.keyword)} action={deleteRule} />
      <div className="feet"><Link className="btn" href={`/rules/${id}`}>Open the editor</Link></div>
    </div>
  )
}
