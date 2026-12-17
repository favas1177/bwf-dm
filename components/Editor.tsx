'use client'

import Link from 'next/link'
import { startTransition, useActionState, useEffect, useState } from 'react'
import { saveRule, saveTester, type SaveState } from '@/app/actions'
import type { Draft } from '@/lib/draft'
import { toForm } from '@/lib/draft'
import { MAX_CHOICES } from '@/lib/ig/choices'
import { keywordsOf, titleOf } from '@/lib/ig/match'
import type { Choice, Post } from '@/lib/types'
import { Glow } from './Glow'
import { Icon } from './Icon'
import { Sheet, Toggle } from './Sheet'
import { Thumb } from './Thumb'

export type EditorProps = {
  id?: number; start: Draft; active?: boolean; posts: Post[]; username: string; tester: string; tone: string
  from?: string // whose recipe this is
  list?: React.ReactNode // the other automations, shown beside the chat on a wide screen
}
type Open = '' | 'where' | 'reply' | 'choice' | 'extras' | 'test'

const NOTHING: SaveState = {} // one object, so the first render isn't mistaken for news
const domain = (url: string) => url.replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]
const pad = (n: number) => String(n).padStart(2, '0')
// The date field speaks local time, the database doesn't.
const toLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const inAWeek = () => { const d = new Date(Date.now() + 7 * 864e5); d.setHours(21, 0, 0, 0); return d.toISOString() }

const Say = ({ value, set, label, placeholder, max, mine }: { value: string; set: (v: string) => void; label: string; placeholder: string; max?: number; mine?: boolean }) =>
  <textarea className={mine ? 'bub mine' : 'bub'} aria-label={label} placeholder={placeholder} value={value} maxLength={max} rows={1} onChange={(e) => set(e.target.value)} />

export function Editor({ id, start, active = false, posts, username, tester: savedTester, tone, from, list }: EditorProps) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveRule, NOTHING)
  const [v, setV] = useState(start)
  const [open, setOpen] = useState<Open>('')
  const [picked, setPicked] = useState(0)
  const [tester, setTester] = useState(savedTester)
  const [seen, setSeen] = useState(NOTHING) // the last answer that was acted on
  const [changed, setChanged] = useState(false)
  const [fixing, setFixing] = useState(false) // they changed something since the last message, so it may no longer be true

  const set = <K extends keyof Draft>(k: K, val: Draft[K]) => { setChanged(true); setFixing(true); setV((s) => ({ ...s, [k]: val })) }
  const at = Math.min(picked, v.choices.length - 1), one = v.choices[at], several = !v.direct && v.choices.length > 1
  const edit = (change: Partial<Choice>) => set('choices', v.choices.map((c, i) => (i === at ? { ...c, ...change } : c)))
  const save = (go: 'live' | 'test' | 'save', wins = '') => startTransition(() => action(toForm(v, id, go, wins)))

  // When a button is the problem, open it. React runs this again with the new state before painting.
  if (state !== seen) {
    setSeen(state); setFixing(false)
    if (state.choice !== undefined) { setPicked(state.choice); setOpen('choice') }
    if (state.saved) setChanged(false)
  }
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const post = posts.find((p) => p.media_id === v.media_id)
  const keyword = keywordsOf(v.keyword)[0] ?? ''
  const places = [v.on_comment && 'comment', v.on_story && 'reply to a story', v.on_dm && 'message you'].filter(Boolean) as string[]
  const reply = v.public_reply.split('\n').map((l) => l.trim()).find(Boolean)
  const tap = v.direct ? '' : one.title || 'Your button'

  const sheets: Record<Exclude<Open, ''>, React.ReactNode> = {
    where: (
      <Sheet title="Where should it listen?" onClose={() => setOpen('')}>
        <label className="lab">Keyword<input className="inp big" value={v.keyword} onChange={(e) => set('keyword', e.target.value)} placeholder="build" autoCapitalize="none" autoComplete="off" autoFocus={!v.keyword} /></label>
        <p className="hint">Any language. For more than one, use commas: build, kit, link.</p>
        <div className="seg3" role="group" aria-label="Where">
          {([['on_comment', 'Comments'], ['on_story', 'Stories'], ['on_dm', 'DMs']] as const).map(([k, label]) => <button key={k} type="button" aria-pressed={v[k]} onClick={() => set(k, !v[k])}>{label}</button>)}
        </div>
        <p className="hint">Pick one, or all three.{v.on_story ? ' In stories a reaction doesn’t count, only the word.' : ''}</p>
        {v.on_dm ? <div className="rows"><Toggle on={v.dm_exact} set={(on) => set('dm_exact', on)} title="Only when it’s the whole message" hint={v.dm_exact ? `In DMs, “Hi, I saw your ${keyword || 'build'} reel” is left for you` : 'In DMs it also counts inside a sentence, so a normal chat can set it off'} /></div> : null}
        {v.on_comment ? (
          <>
            <p className="hint">Any reel also covers your next one.</p>
            <div className="pick">
              <button type="button" className="any" aria-pressed={!v.media_id} onClick={() => set('media_id', '')}>Any<br />reel</button>
              {posts.map((p) => <button key={p.media_id} type="button" aria-pressed={v.media_id === p.media_id} aria-label={p.caption_preview ?? 'A reel'} title={p.caption_preview ?? undefined} onClick={() => set('media_id', p.media_id)}><Thumb post={p} /></button>)}
            </div>
          </>
        ) : null}
      </Sheet>
    ),
    reply: (
      <Sheet title="Your public reply" onClose={() => setOpen('')}>
        <textarea className="inp" aria-label="Replies, one per line" rows={4} value={v.public_reply} onChange={(e) => set('public_reply', e.target.value)} autoFocus />
        <p className="hint">One reply per line. A random one goes under each comment, so they don’t look copy-pasted. Empty means no public reply.</p>
      </Sheet>
    ),
    choice: <Sheet title={v.direct ? 'The link' : `${one.title || 'This button'} gets`} onClose={() => setOpen('')}><ChoiceFields {...{ v, set, edit, one, several, at, setPicked, setOpen }} /></Sheet>,
    extras: <Sheet title="Extras" onClose={() => setOpen('')}><Extras {...{ v, set }} /></Sheet>,
    test: <TestSheet {...{ tester, setTester, keyword, v, onClose: () => setOpen(''), run: () => { setOpen(''); save('test') } }} />,
  }

  return (
    <div className="edit focus">
      <Glow tone={tone} cover={post?.thumbnail_url} />
      <header className="edit-top">
        <Link className="round" href="/" aria-label="Back to Home"><Icon name="back" /></Link>
        <h1>{v.keyword ? titleOf(v.keyword) : 'New automation'}</h1>
        <div>
          {active ? null : <button type="button" className="link" disabled={pending} onClick={() => setOpen('test')}>Test</button>}
          <button type="button" className="btn small" disabled={pending || (active && !changed)} onClick={() => save(active ? 'save' : 'live')}>{pending ? 'Saving…' : active ? (changed ? 'Save' : 'Saved') : 'Go live'}</button>
        </div>
      </header>

      <div className="edit-grid">
        {list}
        <div className="stage">
          {from ? <p className="note">From @{from}’s recipe. Add your own {v.choices.length > 1 ? 'links' : 'link'}, then go live.</p> : null}
          {state.error && !fixing ? <p className="note bad" role="alert">{state.error}</p> : null}
          {state.saved === 'test' && !fixing ? <p className="note good" role="status">Ready. {v.on_comment ? `Comment “${keyword}”` : `Send “${keyword}” as a DM`} from @{tester} and the DM should arrive. Nobody else gets it.</p> : null}
          {state.note ? <p className="note" role="status">{state.note}</p> : null}

          <div className="card trigger">
            <button type="button" onClick={() => setOpen('where')}>
              {v.on_comment ? <Thumb post={post} any={post ? undefined : 'Any reel'} /> : <span className="thumb chat"><Icon name="home" size={25} /></span>}
              <span><small>When they {places.length ? places.join(' or ') : '…'}</small><strong className={keyword ? '' : 'todo-word'}>{v.keyword ? titleOf(v.keyword) : 'Add your keyword'}</strong>{v.on_comment ? <small>{post ? post.caption_preview ?? 'On one reel' : 'On any reel'}</small> : v.on_dm && v.dm_exact ? <small>Only as the whole message</small> : null}</span>
              <Icon name="next" size={20} />
            </button>
            {v.on_comment ? <button type="button" className="under" onClick={() => setOpen('reply')}><Icon name="reply" size={19} /><span>{reply ?? 'No public reply'}</span><Icon name="next" size={18} /></button> : null}
          </div>

          <div className="chat2">
            <Say label="The message they get" placeholder="Write the message they get" value={v.dm_text} max={v.direct ? 1000 : 640} set={(t) => set('dm_text', t)} />
            {v.direct ? null : (
              <div className="opts">
                {v.choices.map((c, i) => (
                  <button key={i} type="button" className="opt" aria-pressed={several ? i === at : undefined} onClick={() => { setPicked(i); if (!several || i === at || !c.url) setOpen('choice') }}>
                    <span>{c.title || 'Name this button'}</span>{c.url ? <Icon name={several && i !== at ? 'check' : 'pencil'} size={17} /> : <em>Add link</em>}
                  </button>
                ))}
                {v.choices.length < MAX_CHOICES ? <button type="button" className="opt more" onClick={() => { set('choices', [...v.choices, { title: '', text: 'Here you go 👇', url: '', words: '' }]); setPicked(v.choices.length); setOpen('choice') }}><Icon name="plus" size={17} /><span>{v.choices.length === 1 ? 'Let them choose: add a button' : 'Add a button'}</span></button> : null}
              </div>
            )}
            {tap ? <p className="bub me">{tap}</p> : null}
            {!v.direct && v.require_follow ? (
              <><p className="when">If they don’t follow you yet</p><Say label="What to say if they don’t follow yet" placeholder={`Follow @${username || 'you'} first, then tap the button below 👇`} value={v.follow_text} max={640} set={(t) => set('follow_text', t)} /><p className="opt still">I followed ✅</p></>
            ) : null}
            {!v.direct && v.ask_email ? (
              <><Say label="How to ask for their email" placeholder="Last step: what’s your email? Type it here and I’ll send the link right away." value={v.email_text} max={640} set={(t) => set('email_text', t)} /><p className="bub me">me@example.com</p></>
            ) : null}
            <div className="answer">
              <button type="button" className={one.url ? 'site' : 'site missing'} onClick={() => setOpen('choice')}><span><Icon name="link" size={21} /></span><b>{one.url ? domain(one.url) : 'Add the link'}</b></button>
              {v.direct ? null : <textarea aria-label={`Message with the link${several ? ` for ${one.title}` : ''}`} placeholder="Here you go 👇" rows={1} value={one.text} maxLength={900} onChange={(e) => edit({ text: e.target.value })} />}
            </div>
            {v.ends_at ? <><p className="when">After <EndDate iso={v.ends_at} /></p><Say label="After the end date they get" placeholder="Nothing. Write something here if you want to tell them." value={v.ended_text} max={1000} set={(t) => set('ended_text', t)} /></> : null}
          </div>
        </div>

        <aside className="panel2">
          <section className="card pad"><h2>{v.direct ? 'The link' : `${one.title || 'This button'} gets`}</h2><ChoiceFields {...{ v, set, edit, one, several, at, setPicked, setOpen }} /></section>
          <section className="card"><Extras {...{ v, set }} /></section>
        </aside>
      </div>

      <div className="tools">
        {([['follow', 'Follow first', v.require_follow], ['mail', 'Email', v.ask_email], ['clock', 'End date', Boolean(v.ends_at)]] as const).map(([icon, label, on]) => <button key={label} type="button" className={on ? 'on' : ''} onClick={() => setOpen('extras')}><Icon name={icon} size={22} />{label}</button>)}
        {id ? <Link href={`/rules/${id}/results`}><Icon name="analytics" size={22} />Results</Link> : <button type="button" onClick={() => setOpen('test')}><Icon name="play" size={22} />Test</button>}
      </div>

      {open ? sheets[open] : null}
      {state.clash && state === seen && !pending ? <Clash key={state.at} {...state.clash} pick={(w) => save(active ? 'save' : 'live', w)} /> : null}
    </div>
  )
}

function EndDate({ iso }: { iso: string }) {
  return <span suppressHydrationWarning>{new Date(iso).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
}

type Fields = {
  v: Draft; set: <K extends keyof Draft>(k: K, val: Draft[K]) => void; edit: (c: Partial<Choice>) => void; one: Choice; several: boolean; at: number
  setPicked: (i: number) => void; setOpen: (o: Open) => void
}

function ChoiceFields({ v, set, edit, one, several, at, setPicked, setOpen }: Fields) {
  return (
    <>
      {v.direct ? null : <label className="lab">Button<input className="inp" value={one.title} maxLength={20} placeholder="Send it to me" onChange={(e) => edit({ title: e.target.value })} /></label>}
      <label className="lab">Link<input className="inp" type="url" inputMode="url" value={one.url} placeholder="https://" onChange={(e) => edit({ url: e.target.value.trim() })} /></label>
      {several ? <label className="lab">Typing works too<input className="inp" value={one.words} maxLength={200} placeholder="Other words, like: apk, play store" onChange={(e) => edit({ words: e.target.value })} /></label> : null}
      {several ? <p className="hint">If they type “{one.title || 'the button'}”{one.words ? ' or one of these' : ''} instead of tapping, they get this link.</p> : null}
      <div className="rows">
        <Toggle on={v.track_clicks} set={(on) => set('track_clicks', on)} title="Count who opens it" hint="They see a short link from your site" />
        {several ? null : <Toggle on={!v.direct} set={(on) => { if (on && !one.title) edit({ title: 'Send it to me' }); set('direct', !on) }} title="Ask with a button first" hint={v.direct ? 'Off: the link is in the first message' : 'Their tap lets you message them for 24 hours'} />}
      </div>
      {several ? <button type="button" className="link bad" onClick={() => { set('choices', v.choices.filter((_, i) => i !== at)); setPicked(0); setOpen('') }}>Remove this button</button> : null}
    </>
  )
}

function Extras({ v, set }: Pick<Fields, 'v' | 'set'>) {
  return (
    <div className="rows">
      {v.direct ? <p className="hint pad">“Follow first” and “Email” need a button, so people can answer.</p> : (
        <>
          <Toggle on={v.require_follow} set={(on) => set('require_follow', on)} title="Follow first" hint="Only followers get the link" icon={<Icon name="follow" size={20} />} tint="#4c65f4" />
          <Toggle on={v.ask_email} set={(on) => set('ask_email', on)} title="Ask for their email" hint="Before the link. Each person is asked once" icon={<Icon name="mail" size={20} />} tint="#b4521f" />
        </>
      )}
      {v.on_comment ? <Toggle on={v.once_a_day} set={(on) => set('once_a_day', on)} title="One DM a day" hint="However often they comment" icon={<Icon name="home" size={20} />} tint="#0f8058" /> : null}
      <Toggle on={Boolean(v.ends_at)} set={(on) => set('ends_at', on ? inAWeek() : '')} title="End date" hint="Then it stops, or says something else" icon={<Icon name="clock" size={20} />} tint="#9a3a78" />
      {v.ends_at ? <label className="lab pad">Ends on<input suppressHydrationWarning className="inp" type="datetime-local" value={toLocal(v.ends_at)} onChange={(e) => { if (e.target.value) set('ends_at', new Date(e.target.value).toISOString()) }} /></label> : null}
    </div>
  )
}

function TestSheet({ tester, setTester, keyword, v, onClose, run }: { tester: string; setTester: (t: string) => void; keyword: string; v: Draft; onClose: () => void; run: () => void }) {
  const [name, setName] = useState(tester), [error, setError] = useState(''), [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true)
    const ok = await saveTester(name).catch(() => false)
    setBusy(false)
    if (!ok) return setError('Type the username of your second account, like @my.second.account.')
    setTester(name.trim().replace(/^@/, '').toLowerCase())
    run()
  }
  return (
    <Sheet title="Try it yourself first" onClose={onClose} foot={<button type="button" className="btn" disabled={busy} onClick={go}>{busy ? 'One moment…' : 'Start the test'}</button>}>
      <label className="lab">Your second Instagram account<input className="inp" value={name} placeholder="@my.second.account" autoCapitalize="none" autoComplete="off" onChange={(e) => setName(e.target.value)} /></label>
      <p className="hint">Only this account gets an answer, as often as you like. {v.on_comment ? `Comment “${keyword || 'your keyword'}” with it.` : `Send “${keyword || 'your keyword'}” with it.`} Your own account doesn’t work: Instagram can’t DM you from yourself. Tests don’t count in your results.</p>
      {error ? <p className="note bad" role="alert">{error}</p> : null}
    </Sheet>
  )
}

function Clash({ keyword, other, pick }: { keyword: string; other: string; pick: (wins: 'this' | 'other') => void }) {
  const [gone, setGone] = useState(false)
  if (gone) return null
  return (
    <Sheet title={`“${keyword}” is taken`} onClose={() => setGone(true)} foot={<><button type="button" className="btn quiet" onClick={() => pick('other')}>The other one</button><button type="button" className="btn" onClick={() => pick('this')}>This one</button></>}>
      <p>Your automation “{other}” answers it too, but a comment can only get one DM. Who should answer?</p>
      <p className="hint">Or close this and use a different keyword.</p>
    </Sheet>
  )
}
