'use client'

import Link from 'next/link'
import { Fragment, startTransition, useActionState, useEffect, useState } from 'react'
import { saveRule, saveTester, type SaveState } from '@/app/actions'
import { toForm, withHttps, type Draft } from '@/lib/draft'
import { appsOf } from '@/lib/fb/pair'
import { askName, defaultQuestion, KINDS } from '@/lib/ig/ask'
import { MAX_CHOICES } from '@/lib/ig/choices'
import { NEXT } from '@/lib/next-reel'
import { keywordsOf, titleOf } from '@/lib/ig/match'
import type { Ask, Choice, Post } from '@/lib/types'
import { Glow } from './Glow'
import { Icon } from './Icon'
import { Sheet, Toggle } from './Sheet'
import { Status } from './Status'
import { Tags, Thumb } from './Thumb'

export type EditorProps = {
  id?: number; start: Draft; active?: boolean; testing?: boolean; posts: Post[]; username: string; tester: string; facebook: boolean // a Page is connected
  fresh?: boolean // a brand new one: offer recipes and copies on the first question
  tested?: boolean // just put in test mode, so say what that means
  from?: string // whose recipe this is
  list?: React.ReactNode // the other automations, shown beside this one on a wide screen
}
type Set = <K extends keyof Draft>(k: K, val: Draft[K]) => void

// One question per screen. `check` is the whole automation in plain words, and where a saved one opens.
const STEPS = ['word', 'where', 'say', 'pick', 'first'] as const
type Step = (typeof STEPS)[number] | 'check'

const NOTHING: SaveState = {} // one object, so the first render isn't mistaken for news
const domain = (url: string) => withHttps(url).replace(/^https?:\/\/(www\.)?/i, '').split(/[/?#]/)[0]
const isLink = (url: string) => /^https?:\/\/[^\s/]+\.\S+$/i.test(withHttps(url))
const pad = (n: number) => String(n).padStart(2, '0')
// The date field speaks local time, the database doesn't.
const toLocal = (iso: string) => { const d = new Date(iso); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` }
const inAWeek = () => { const d = new Date(Date.now() + 7 * 864e5); d.setHours(21, 0, 0, 0); return d.toISOString() }

const onChosen = (p: Post, v: Draft) => { const on = appsOf(p); return (v.on_instagram && on.instagram) || (v.on_facebook && on.facebook) }

// What still stops someone from moving on, in words that say what to do.
function missing(step: Step, v: Draft, posts: Post[]): string {
  if (step === 'word' && !keywordsOf(v.keyword).length) return 'Type a word first.'
  if (step === 'where' && !v.on_instagram && !v.on_facebook) return 'Choose Instagram, Facebook or both.'
  if (step === 'where' && !v.on_instagram && !v.on_comment && !v.on_dm) return 'Choose comments or DMs.'
  const reel = step === 'where' && v.on_comment ? posts.find((p) => p.media_id === v.media_id) : undefined
  if (reel && !onChosen(reel, v)) return `That one isn’t on ${v.on_facebook ? 'Facebook' : 'Instagram'}. Choose another, or “Any reel”.`
  if (step === 'where' && !v.on_comment && !v.on_story && !v.on_dm) return 'Choose at least one place.'
  if (step === 'say' && !v.dm_text.trim()) return 'Write a short message first.'
  if (step === 'pick') {
    for (const [i, c] of v.choices.entries()) {
      const which = v.choices.length > 1 ? c.title.trim() || `button ${i + 1}` : ''
      if (!v.direct && !c.title.trim()) return `Give ${v.choices.length > 1 ? `button ${i + 1}` : 'the button'} a name.`
      if (!c.url.trim()) return which ? `Add the link for ${which}.` : 'Add your link first.'
      if (!isLink(c.url)) return `${which ? `The link for ${which}` : 'That link'} doesn’t look right. Copy it again from your browser.`
    }
  }
  if (step === 'first' && v.collect.some((a) => a.kind === 'other' && !a.label.trim())) return 'Say what you want to know, like City.'
  return ''
}

export function Editor({ id, start, active = false, testing = false, fresh, tested = false, posts, username, tester: savedTester, facebook, from, list }: EditorProps) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveRule, NOTHING)
  const [v, setV] = useState(start)
  const [step, setStep] = useState<Step>(id ? 'check' : 'word')
  const [guided, setGuided] = useState(!id) // walking through it for the first time
  const [open, setOpen] = useState<'' | 'extras' | 'test' | 'tested'>(tested ? 'tested' : '')
  const [tester, setTester] = useState(savedTester)
  const [seen, setSeen] = useState(NOTHING) // the last answer that was acted on
  const [changed, setChanged] = useState(false)
  const [fixing, setFixing] = useState(false) // they changed something since the last message, so it may no longer be true
  const [nudge, setNudge] = useState('')

  const set: Set = (k, val) => { setChanged(true); setFixing(true); setNudge(''); setV((s) => ({ ...s, [k]: val })) }
  const save = (go: 'live' | 'test' | 'save', wins = '') => startTransition(() => action(toForm(v, id, go, wins)))

  // The phone's back button goes one question back, not out of the page.
  const go = (to: Step) => { setNudge(''); setStep(to); window.history.pushState(null, '', `#${to}`); window.scrollTo(0, 0) }
  useEffect(() => {
    const back = () => { const at = window.location.hash.slice(1) as Step; setNudge(''); setStep([...STEPS, 'check'].includes(at) ? at : id ? 'check' : 'word') }
    window.addEventListener('popstate', back)
    return () => window.removeEventListener('popstate', back)
  }, [id])
  const next = () => {
    const stop = missing(step, v, posts)
    if (stop) return setNudge(stop)
    const after = guided ? STEPS[STEPS.indexOf(step as (typeof STEPS)[number]) + 1] ?? 'check' : 'check'
    if (after === 'check') setGuided(false)
    go(after)
  }
  // Going live with something missing opens that question, instead of only saying so.
  const ready = (then: () => void) => {
    const gap = STEPS.find((s) => missing(s, v, posts))
    if (!gap) return then()
    go(gap); setNudge(missing(gap, v, posts))
  }

  if (state !== seen) {
    setSeen(state); setFixing(false)
    if (state.saved) setChanged(false)
    if (state.saved === 'test') setOpen('tested')
  }
  useEffect(() => {
    if (!changed) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [changed])

  const post = posts.find((p) => p.media_id === v.media_id), word = keywordsOf(v.keyword)[0] ?? ''
  const label = v.media_id === NEXT ? 'Next reel' : 'Any reel'
  const several = !v.direct && v.choices.length > 1, at = STEPS.indexOf(step as (typeof STEPS)[number])

  if (step !== 'check') {
    return (
      <form className="ask focus" onSubmit={(e) => { e.preventDefault(); next() }}>
        <Glow />
        <header>
          {guided && at === 0 ? <Link className="round" href="/" aria-label="Back to Home"><Icon name="back" /></Link> : <button type="button" className="round" aria-label="Back" onClick={() => window.history.back()}><Icon name="back" /></button>}
          {guided ? <div className="dots" role="img" aria-label={`Question ${at + 1} of ${STEPS.length}`}>{STEPS.map((s, i) => <i key={s} className={i <= at ? 'on' : ''} />)}</div> : <span />}
          <span className="count">{guided ? `${at + 1} of ${STEPS.length}` : ''}</span>
        </header>
        {from && guided && at === 0 ? <p className="note">From @{from}’s recipe. You only need to check it and add your own links.</p> : null}
        <div className="q" key={step}>
          {step === 'word' ? <Word {...{ v, set }} /> : step === 'where' ? <Where {...{ v, set, posts, facebook }} /> : step === 'say' ? <SayIt {...{ v, set, several }} /> : step === 'pick' ? <Pick {...{ v, set, several }} /> : <First {...{ v, set, username }} />}
        </div>
        {nudge ? <p className="note bad" role="alert">{nudge}</p> : null}
        <div className="go"><button className="btn">{!guided ? 'Done' : step === 'first' && !v.collect.length && !v.require_follow ? 'Skip' : 'Next'}</button></div>
        {fresh && at === 0 ? <p className="aside"><Link href="/rules/new?from=recipe">Use a recipe</Link><Link href="/rules/new?from=copy">Copy one of mine</Link></p> : null}
      </form>
    )
  }

  const places = [v.on_comment && (v.media_id === NEXT ? 'comments on your next reel' : post ? 'comments on your reel' : 'comments on any reel'), v.on_story && 'replies to your story', v.on_dm && 'sends you a DM'].filter(Boolean)
    .join(', or ') + (v.on_facebook ? (v.on_instagram ? ', on Instagram or Facebook' : ', on Facebook') : '')
  const gives = v.direct ? [] : [v.require_follow && 'a follow', ...v.collect.map((a) => (a.kind === 'other' ? a.label.trim().toLowerCase() || 'an answer' : `their ${askName(a)}`))].filter(Boolean) as string[]
  return (
    <div className="plan focus">
      <Glow />
      <header>
        <Link className="round" href="/" aria-label="Back to Home"><Icon name="back" /></Link>
        <h1>{id ? titleOf(v.keyword) : 'Ready? Check it once'}</h1>
        {id ? <><Status id={id} now={active ? 'live' : testing ? 'test' : 'off'} name={titleOf(v.keyword)} tester={tester} /><Link className="round" href={`/rules/${id}/results`} aria-label="Results"><Icon name="analytics" size={20} /></Link></> : null}
      </header>
      <div className="plan-grid">
        {list}
        <div className="story">
          {state.error && !fixing ? <p className="note bad" role="alert">{state.error}</p> : null}
          {state.saved === 'saved' && !fixing ? <p className="note good" role="status">{state.note ?? 'Saved.'}</p> : null}

          <Part n={1} title={`Someone ${places}`} change={() => go('word')} also={['Change where', () => go('where')]}>
            <div className="said">{v.on_comment ? <Thumb post={post} any={post ? undefined : label} /> : <span className="thumb chat"><Icon name="home" size={22} /></span>}<p className="bub me">{keywordsOf(v.keyword).slice(0, 3).join(' or ') || '…'}</p></div>
          </Part>
          <Part n={2} title={several ? 'They get your question' : 'They get your message'} change={() => go('say')}>
            <p className="bub">{v.dm_text || '…'}</p>
            {v.direct ? null : <div className="names">{v.choices.map((c, i) => <span key={i}>{c.title || '…'}</span>)}</div>}
          </Part>
          {gives.length ? <Part n={3} title="They give you something first" change={() => go('first')}><ul className="gets">{gives.map((g) => <li key={g}><b className="wide">{g.charAt(0).toUpperCase() + g.slice(1)}</b></li>)}</ul></Part> : null}
          <Part n={gives.length ? 4 : 3} title={v.direct ? 'Your link is in it' : gives.length ? 'Then they get the link' : several ? 'They tap one, and get its link' : 'They tap, and get your link'} change={() => go('pick')}>
            <ul className="gets">{v.choices.slice(0, v.direct ? 1 : undefined).map((c, i) => <li key={i}>{several ? <b>{c.title || `Button ${i + 1}`}</b> : null}<span className={c.url ? '' : 'todo-word'}><Icon name="link" size={17} />{c.url ? domain(c.url) : 'No link yet'}</span></li>)}</ul>
          </Part>
          {gives.length ? null : <button type="button" className="card row more" onClick={() => go('first')}><span className="tile"><Icon name="people" size={20} /></span><span className="row-text"><b>Ask for something first</b><small>A follow, email, phone number or anything else</small></span><Icon name="next" size={19} /></button>}
          <button type="button" className="card row more" onClick={() => setOpen('extras')}><span className="tile"><Icon name="plus" size={20} /></span><span className="row-text"><b>More options</b><small>{v.ends_at ? 'Stops on a date' : 'Stop on a date, your public reply. You can skip these.'}</small></span><Icon name="next" size={19} /></button>
          <div className="go">
            {active ? <button type="button" className="btn" disabled={pending || !changed} onClick={() => ready(() => save('save'))}>{pending ? 'Saving…' : changed ? 'Save' : 'Live and saved'}</button> : (
              <>{v.on_instagram ? <button type="button" className="btn quiet" disabled={pending} onClick={() => ready(() => setOpen('test'))}>Test it</button> : null}<button type="button" className="btn" disabled={pending} onClick={() => ready(() => save('live'))}>{pending ? 'Saving…' : 'Go live'}</button></>
            )}
          </div>
        </div>
        <aside className="phone" aria-label="How it looks in Instagram"><Chat {...{ v, several, word, username }} /></aside>
      </div>

      {open === 'tested' ? <Tested {...{ v, word, tester, post }} onClose={() => setOpen('')} /> : null}
      {open === 'extras' ? <Extras {...{ v, set }} onClose={() => setOpen('')} /> : null}
      {open === 'test' ? <TestSheet {...{ tester, setTester, word, v }} onClose={() => setOpen('')} run={() => { setOpen(''); save('test') }} /> : null}
      {state.clash && state === seen && !fixing && !pending ? <Clash key={state.at} {...state.clash} pick={(w) => save(active ? 'save' : 'live', w)} /> : null}
    </div>
  )
}

function Part({ n, title, change, also, children }: { n: number; title: string; change: () => void; also?: [string, () => void]; children: React.ReactNode }) {
  return (
    <section className="card part3">
      <header><i aria-hidden="true">{n}</i><h2>{title}</h2><button type="button" className="chip" onClick={change} aria-label={`Change: ${title}`}>Change</button></header>
      {children}
      {also ? <button type="button" className="link also" onClick={also[1]}>{also[0]}</button> : null}
    </section>
  )
}

type Q = { v: Draft; set: Set }

function Word({ v, set }: Q) {
  const words = keywordsOf(v.keyword)
  return (
    <>
      <h1><label htmlFor="q">What word should people type?</label></h1>
      <input id="q" className="inp huge" value={v.keyword} onChange={(e) => set('keyword', e.target.value)} placeholder="build" autoCapitalize="none" autoComplete="off" enterKeyHint="next" autoFocus />
      <p className="hint">{words.length > 1 ? `Any of these ${words.length} words works.` : 'Short and easy to spell is best. Any language works. Want more than one? Put a comma between them.'}</p>
    </>
  )
}

function Where({ v, set, posts, facebook }: Q & { posts: Post[]; facebook: boolean }) {
  const places = ([['on_comment', 'Under my reels', 'In the comments'], ['on_story', 'On my stories', v.on_facebook ? 'When they reply to one. Instagram only' : 'When they reply to one'], ['on_dm', 'In my DMs', 'When they message me']] as const).filter(([k]) => k !== 'on_story' || v.on_instagram)
  const apps = [['on_instagram', 'Instagram', 'instagram'], ['on_facebook', 'Facebook', 'facebook']] as const, both = facebook || v.on_facebook
  const reel = posts.find((p) => p.media_id === v.media_id), on = reel && appsOf(reel)
  const gap = v.on_comment && on && v.on_instagram && v.on_facebook && !(on.instagram && on.facebook) ? `This one is only on ${on.facebook ? 'Facebook' : 'Instagram'}, so it only works there.` : ''
  return (
    <>
      <h1>Where will they type it?</h1>
      {both ? <div className="apps" role="group" aria-label="Which apps">{apps.map(([k, title, icon]) => <button key={k} type="button" role="checkbox" aria-checked={v[k]} onClick={() => set(k, !v[k])}><Icon name={icon} size={20} /><b>{title}</b><i aria-hidden="true">{v[k] ? <Icon name="check" size={15} /> : null}</i></button>)}</div> : null}
      {v.on_facebook && !facebook ? <p className="note">Your Facebook Page isn’t connected, so nothing is sent there. <Link href="/setup/facebook">Connect it</Link></p> : null}
      <div className="big-ticks">
        {places.map(([k, title, hint]) => <button key={k} type="button" role="checkbox" aria-checked={v[k]} onClick={() => set(k, !v[k])}><span className="row-text"><b>{title}</b><small>{hint}</small></span><i aria-hidden="true">{v[k] ? <Icon name="check" size={18} /> : null}</i></button>)}
      </div>
      {v.on_comment ? (
        <>
          <h2>Which reel?</h2>
          {v.media_id === NEXT ? <p className="note">Go live first, then post your reel as usual. The first new one gets this by itself{v.on_instagram && v.on_facebook ? ', and so does its Facebook copy' : ''}.</p> : null}
          <div className="pick">
            <button type="button" className="any" aria-pressed={!v.media_id} onClick={() => set('media_id', '')}>Any<br />reel</button>
            <button type="button" className="any" aria-pressed={v.media_id === NEXT} onClick={() => set('media_id', NEXT)}>My next<br />reel</button>
            {posts.filter((p) => onChosen(p, v) || p.media_id === v.media_id).map((p) => <button key={p.media_id} type="button" aria-pressed={v.media_id === p.media_id} aria-label={p.caption_preview ?? 'A reel'} title={p.caption_preview ?? undefined} onClick={() => set('media_id', p.media_id)}><Thumb post={p} />{both ? <Tags post={p} /> : null}</button>)}
          </div>
          {both && v.on_instagram && v.on_facebook && v.media_id !== NEXT ? <p className="hint">A video with both tags works on both apps. You only pick it once.</p> : null}
          {v.media_id === NEXT ? null : gap ? <p className="note">{gap}</p> : <p className="hint">“Any reel” also works on the next one you post.</p>}
        </>
      ) : null}
    </>
  )
}

const IDEAS = { several: ['Hey! Which one do you need?', 'Which phone do you use?', 'What are you looking for?'], one: ['Hey! Want the link from the reel?', 'Hey! Which one do you need?', 'Thanks for your comment! Tap below 👇'] }

function SayIt({ v, set, several }: Q & { several: boolean }) {
  return (
    <>
      <h1><label htmlFor="q">{several ? 'What will you ask them?' : 'What will you say to them?'}</label></h1>
      <textarea id="q" className="inp talk" rows={3} value={v.dm_text} maxLength={v.direct ? 1000 : 640} placeholder={several ? 'Which one do you need?' : 'Want the link?'} onChange={(e) => set('dm_text', e.target.value)} />
      <p className="hint">This is the first DM they get. Or use one of these:</p>
      <div className="ideas">{IDEAS[several ? 'several' : 'one'].map((t) => <button key={t} type="button" aria-pressed={v.dm_text === t} onClick={() => set('dm_text', t)}>{t}</button>)}</div>
    </>
  )
}

function Pick({ v, set, several }: Q & { several: boolean }) {
  const edit = (i: number, change: Partial<Choice>) => set('choices', v.choices.map((c, n) => (n === i ? { ...c, ...change } : c)))
  const list = v.direct ? v.choices.slice(0, 1) : v.choices
  return (
    <>
      <h1>{several ? 'What can they pick?' : 'What link do they get?'}</h1>
      <p className="hint">{several ? 'Each button sends only its own link.' : v.direct ? 'It’s sent in your first message.' : 'They tap the button, then get it.'}</p>
      <div className="makes">
        {list.map((c, i) => (
          <section key={i} className="card make">
            {several ? <header><i aria-hidden="true">{i + 1}</i><h2>Button {i + 1}</h2><button type="button" className="round" aria-label={`Remove button ${i + 1}`} onClick={() => set('choices', v.choices.filter((_, n) => n !== i))}><Icon name="close" size={17} /></button></header> : null}
            {v.direct ? null : <label className="lab">The button says<input className="inp" value={c.title} maxLength={20} placeholder={['iPhone', 'Android', 'Website'][i]} onChange={(e) => edit(i, { title: e.target.value })} /></label>}
            <label className="lab">The link<span className="paste"><input className="inp" type="text" inputMode="url" autoCapitalize="none" autoComplete="off" value={c.url} placeholder="Paste it here" onChange={(e) => edit(i, { url: e.target.value.trim() })} onBlur={() => { if (c.url !== withHttps(c.url)) edit(i, { url: withHttps(c.url) }) }} /><Paste put={(url) => edit(i, { url: withHttps(url) })} /></span></label>
            {v.direct ? null : (
              <details className="extra"><summary>Add a message (optional)</summary>
                <label className="lab">Message with the link<textarea className="inp grow" rows={3} value={c.text} maxLength={900} placeholder="Here you go 👇" onChange={(e) => edit(i, { text: e.target.value })} /></label>
                {several ? <label className="lab">Other words that mean this<input className="inp" value={c.words} maxLength={200} placeholder="apk, play store" onChange={(e) => edit(i, { words: e.target.value })} /><small className="hint">Some people type instead of tapping. These words send this link too.</small></label> : null}
              </details>
            )}
          </section>
        ))}
        {!v.direct && v.choices.length < MAX_CHOICES ? <button type="button" className="opt more" onClick={() => set('choices', [...v.choices, { title: '', text: 'Here you go 👇', url: '', words: '' }])}><Icon name="plus" size={18} /><span>{several ? 'Add one more button' : 'Add another button, so they can choose'}</span></button> : null}
      </div>
    </>
  )
}

function First({ v, set, username }: Q & { username: string }) {
  const has = (kind: Ask['kind']) => v.collect.find((a) => a.kind === kind)
  // Asking needs a button to tap, so switching one of these on brings the button back.
  const button = () => { if (v.direct) { set('direct', false); if (!v.choices[0].title) set('choices', [{ ...v.choices[0], title: 'Send it to me' }]) } }
  const flip = (kind: Ask['kind']) => { button(); set('collect', has(kind) ? v.collect.filter((a) => a.kind !== kind) : KINDS.flatMap((k) => (k === kind ? [{ kind, label: '', text: '' }] : has(k) ?? []))) }
  const edit = (kind: Ask['kind'], change: Partial<Ask>) => set('collect', v.collect.map((a) => (a.kind === kind ? { ...a, ...change } : a)))
  const tick = (on: boolean, title: string, hint: string, flipIt: () => void) => <button type="button" role="checkbox" aria-checked={on} onClick={flipIt}><span className="row-text"><b>{title}</b><small>{hint}</small></span><i aria-hidden="true">{on ? <Icon name="check" size={18} /> : null}</i></button>
  const words = (a: Ask) => <details className="extra"><summary>Change the question</summary><textarea className="inp" aria-label={`Question for ${askName(a) || 'this'}`} rows={2} maxLength={640} value={a.text} placeholder={defaultQuestion({ ...a, label: a.label || 'City' })} onChange={(e) => edit(a.kind, { text: e.target.value })} /></details>
  const email = has('email'), phone = has('phone'), other = has('other')
  return (
    <>
      <h1>Want something from them first?</h1>
      <p className="hint">You can skip this. They answer in the chat, then get the link.</p>
      <div className="big-ticks">
        {tick(v.require_follow, 'Follow me', v.on_facebook ? (v.on_instagram ? 'Only followers get the link. Skipped on Facebook' : 'Facebook can’t check this, so it’s skipped') : 'Only followers get the link', () => { button(); set('require_follow', !v.require_follow) })}
        {v.require_follow ? <details className="extra"><summary>Change the message</summary><textarea className="inp" aria-label="Message for people who don’t follow yet" rows={2} value={v.follow_text} maxLength={640} placeholder={`Follow @${username || 'you'} first, then tap the button below 👇`} onChange={(e) => set('follow_text', e.target.value)} /></details> : null}
        {tick(Boolean(email), 'Their email', 'You can download the list', () => flip('email'))}
        {email ? words(email) : null}
        {tick(Boolean(phone), 'Their phone number', 'For a call or WhatsApp', () => flip('phone'))}
        {phone ? words(phone) : null}
        {tick(Boolean(other), 'Something else', 'You choose what to ask', () => flip('other'))}
        {other ? <><label className="lab">What do you want to know?<input className="inp" value={other.label} maxLength={60} placeholder="City, shoe size, shop name…" onChange={(e) => edit('other', { label: e.target.value })} /></label>{words(other)}</> : null}
      </div>
      {v.collect.length ? <p className="hint">Nobody is asked twice. Find the answers under People.</p> : null}
    </>
  )
}

function Tested({ v, word, tester, post, onClose }: { v: Draft; word: string; tester: string; post?: Post; onClose: () => void }) {
  return (
    <Sheet title="It’s in test mode" onClose={onClose} foot={<><Link className="btn quiet" href="/">See it on Home</Link><button type="button" className="btn" onClick={onClose}>OK</button></>}>
      <div className="tested">
        <span className="cov">{v.on_comment ? <Thumb post={post} any={post ? undefined : v.media_id === NEXT ? 'Next reel' : 'Any reel'} /> : <span className="thumb chat"><Icon name="home" size={28} /></span>}<em>Testing</em></span>
        <p>Only <b>@{tester}</b> gets an answer. Nobody else does.{v.on_facebook ? ' Facebook starts when you go live.' : ''}</p>
      </div>
      <ol className="todo">
        <li><span>Open Instagram as <b>@{tester}</b>.</span></li>
        <li><span>{v.on_comment ? <>{v.media_id === NEXT ? 'Post your reel. Then comment' : 'Comment'} <b>{word}</b> {v.media_id === NEXT ? 'on it' : post ? 'on this reel' : 'on any of your reels'}.</> : <>{v.on_dm ? 'Send yourself the DM' : 'Reply to your story with'} <b>{word}</b>.</>}</span></li>
        <li><span>Does the DM arrive? Come back and tap <b>Go live</b>.</span></li>
      </ol>
    </Sheet>
  )
}

// One tap instead of a long press. Hidden where the browser doesn't allow it.
function Paste({ put }: { put: (text: string) => void }) {
  const [can, setCan] = useState(true)
  if (!can) return null
  return <button type="button" className="chip" onClick={async () => { try { const t = (await navigator.clipboard.readText()).trim(); if (t) put(t.slice(0, 2000)) } catch { setCan(false) } }}>Paste</button>
}

// The finished conversation, shown beside the steps on a wide screen.
function Chat({ v, several, word, username }: { v: Draft; several: boolean; word: string; username: string }) {
  const one = v.choices[0], reply = v.public_reply.split('\n').map((l) => l.trim()).find(Boolean)
  return (
    <div className="chat2">
      {v.on_comment ? <p className="hint"><b>someone</b> {word || '…'}{reply ? <><br /><b>{username || 'you'}</b> {reply}</> : null}</p> : <p className="bub me">{word || '…'}</p>}
      <p className="bub">{v.dm_text || '…'}</p>
      {v.direct ? null : <div className="opts">{v.choices.map((c, i) => <span key={i} className="opt" aria-pressed={several && i === 0 ? true : undefined}>{c.title || '…'}</span>)}</div>}
      {v.direct ? null : <p className="bub me">{one.title || '…'}</p>}
      {v.require_follow && !v.direct ? <p className="bub">{v.follow_text || `Follow @${username || 'you'} first, then tap again 👇`}</p> : null}
      {v.direct ? null : v.collect.map((a) => <Fragment key={a.kind}><p className="bub">{a.text || defaultQuestion({ ...a, label: a.label || '…' })}</p><p className="bub me">{a.kind === 'email' ? 'me@example.com' : a.kind === 'phone' ? '+91 98765 43210' : '…'}</p></Fragment>)}
      <p className="bub">{v.direct ? '' : `${one.text}\n`}<u>{one.url ? domain(one.url) : 'your link'}</u></p>
    </div>
  )
}

function Extras({ v, set, onClose }: Q & { onClose: () => void }) {
  const word = keywordsOf(v.keyword)[0] || 'build'
  return (
    <Sheet title="More options" onClose={onClose}>
      <p className="hint">You don’t need any of these. Switch on what you like.</p>
      <div className="rows">
        <Toggle on={Boolean(v.ends_at)} set={(on) => set('ends_at', on ? inAWeek() : '')} title="Stop on a date" hint="Good for offers" icon={<Icon name="clock" size={20} />} />
        {v.ends_at ? (
          <div className="pad">
            <label className="lab">Stops on<input className="inp" type="datetime-local" value={toLocal(v.ends_at)} onChange={(e) => { if (e.target.value) set('ends_at', new Date(e.target.value).toISOString()) }} /></label>
            <label className="lab">After that they get<textarea className="inp" rows={2} value={v.ended_text} maxLength={1000} placeholder="Nothing. Write something here to tell them it’s over." onChange={(e) => set('ended_text', e.target.value)} /></label>
          </div>
        ) : null}
        {v.on_comment ? <Toggle on={v.once_a_day} set={(on) => set('once_a_day', on)} title="One DM a day" hint="Even if they comment again" icon={<Icon name="home" size={20} />} /> : null}
        <Toggle on={v.track_clicks} set={(on) => set('track_clicks', on)} title="Count who opens the link" hint="They see a short link from your site" icon={<Icon name="analytics" size={20} />} />
        {v.choices.length < 2 && !v.collect.length && !v.require_follow ? <Toggle on={!v.direct} set={(on) => { if (on && !v.choices[0].title) set('choices', [{ ...v.choices[0], title: 'Send it to me' }]); set('direct', !on) }} title="Ask with a button first" hint={v.direct ? 'Off: the link is in the first message' : 'Off sends the link straight away'} icon={<Icon name="choose" size={20} />} /> : null}
        {v.on_dm ? <Toggle on={v.dm_exact} set={(on) => set('dm_exact', on)} title="In DMs, only the word alone" hint={`“Hi, I saw your ${word} reel” is left for you`} icon={<Icon name="pencil" size={20} />} /> : null}
      </div>
      {v.on_comment ? <label className="lab">Your reply under the comment<textarea className="inp" rows={3} value={v.public_reply} placeholder="No reply" onChange={(e) => set('public_reply', e.target.value)} /><small className="hint">One per line. A different one is used each time.</small></label> : null}
    </Sheet>
  )
}

function TestSheet({ tester, setTester, word, v, onClose, run }: { tester: string; setTester: (t: string) => void; word: string; v: Draft; onClose: () => void; run: () => void }) {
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
      <p className="hint">Then {v.on_comment ? `comment “${word}”` : `send “${word}”`} from that account. Only it gets the DM. Your main account can’t DM itself, so you need a second one.</p>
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
      <p className="hint">Or close this and use a different word.</p>
    </Sheet>
  )
}
