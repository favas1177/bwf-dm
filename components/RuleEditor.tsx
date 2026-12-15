'use client'

import Link from 'next/link'
import { startTransition, useActionState, useEffect, useRef, useState } from 'react'
import { deleteRule, saveRule, type SaveState } from '@/app/actions'
import type { Post, Rule } from '@/lib/types'
import { keywordsOf, titleOf } from '@/lib/ig/match'
import { CatchUp } from './CatchUp'
import { Preview } from './Preview'
import { Thumb } from './Thumb'

export type Draft = {
  keyword: string; media_id: string; public_reply: string; dm_text: string; button_label: string
  delivery_text: string; delivery_url: string; require_follow: boolean; follow_text: string
  ask_email: boolean; email_text: string; track_clicks: boolean; dm_exact: boolean; once_a_day: boolean; on_comment: boolean; on_story: boolean; on_dm: boolean
}

export function RuleEditor({ rule, posts, justSaved, initialMedia = '', username, host }: { rule: Rule | null; posts: Post[]; justSaved: boolean; initialMedia?: string; username: string; host: string }) {
  const [state, action, pending] = useActionState<SaveState, FormData>(saveRule, justSaved ? { saved: true } : {})
  const [active, setActive] = useState(rule?.active ?? true)
  const [priority, setPriority] = useState(String(rule?.priority ?? 100))
  const [v, setV] = useState<Draft>({
    keyword: rule?.keyword ?? '',
    media_id: rule?.media_id ?? initialMedia,
    public_reply: rule ? rule.public_reply ?? '' : 'Sent it to your DMs 📩\nCheck your DMs 👀\nIt’s in your inbox ✅',
    dm_text: rule?.dm_text ?? '',
    button_label: rule?.button_label ?? '',
    delivery_text: rule?.delivery_text ?? '',
    delivery_url: rule?.delivery_url ?? '',
    require_follow: rule?.require_follow ?? false,
    follow_text: rule?.follow_text ?? '',
    ask_email: rule?.ask_email ?? false,
    email_text: rule?.email_text ?? '',
    track_clicks: rule ? rule.track_clicks === true : true,
    dm_exact: rule?.on_dm ? rule.dm_exact === true : true, // the safe choice whenever DMs get switched on
    once_a_day: rule ? rule.once_a_day === true : true,
    on_comment: rule ? rule.on_comment !== false : true,
    on_story: rule?.on_story ?? false,
    on_dm: rule?.on_dm ?? false,
  })
  const set = <K extends keyof Draft>(k: K, val: Draft[K]) => setV((s) => ({ ...s, [k]: val }))
  const text = (k: 'keyword' | 'public_reply' | 'dm_text' | 'button_label' | 'delivery_text' | 'delivery_url' | 'follow_text' | 'email_text') =>
    ({ id: k, name: k, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value) })
  const post = posts.find((p) => p.media_id === v.media_id) ?? null
  const firstKeyword = keywordsOf(v.keyword)[0] ?? 'build'
  const hasButton = v.button_label.trim() !== ''

  // Open the picker at the chosen post, which may be far along the list.
  const picker = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = picker.current?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (el) picker.current!.scrollLeft = el.offsetLeft - 20
  }, [])

  return (
    <>
      <Link className="back" href="/">← Home</Link>
      <header className="head">
        <h1>{rule ? titleOf(rule.keyword) : 'New automation'}</h1>
      </header>

      <div className="build">
        <div>
          {/* Sent by hand: after a form action React puts every tick box back to how the page loaded, and a second
              save would then switch off what the first one switched on. */}
          <form action={action} onSubmit={(e) => {
            e.preventDefault()
            const form = new FormData(e.currentTarget)
            startTransition(() => action(form))
          }}>
            {rule ? <input type="hidden" name="id" value={rule.id} /> : null}
            <input type="hidden" name="media_id" value={v.media_id} />

            <ol className="flow">
              <li className="on">
                <div className="node">
                  <h2>When someone writes a keyword</h2>
                  <div className="field">
                    <label htmlFor="keyword">Keywords</label>
                    <input {...text('keyword')} type="text" className="kw-input" placeholder="build" autoCapitalize="none" autoComplete="off" />
                    <p className="hint">Any language. Use commas for more than one, like “build, kit, link”: each of them works. Capitals and # don’t matter.</p>
                  </div>
                  <fieldset className="field">
                    <legend className="label" style={{ marginBottom: 6 }}>Where</legend>
                    <div className="places">
                      <label><input type="checkbox" name="on_comment" checked={v.on_comment} onChange={(e) => set('on_comment', e.target.checked)} />Comments</label>
                      <label><input type="checkbox" name="on_story" checked={v.on_story} onChange={(e) => set('on_story', e.target.checked)} />Story replies</label>
                      <label><input type="checkbox" name="on_dm" checked={v.on_dm} onChange={(e) => set('on_dm', e.target.checked)} />DMs</label>
                    </div>
                    {v.on_story ? <p className="hint">Works on every story you post. They need to write the keyword; a reaction doesn’t count.</p> : null}
                    {v.on_dm ? (
                      <label className="check" style={{ marginTop: 10 }}>
                        <input type="checkbox" name="dm_exact" checked={v.dm_exact} onChange={(e) => set('dm_exact', e.target.checked)} />
                        <span><strong>In DMs, only when the keyword is the whole message</strong><small>{v.dm_exact
                          ? `“${firstKeyword}” gets an answer. “Hi, I saw your ${firstKeyword} reel” is left for you.`
                          : 'The keyword also counts inside a sentence, so a normal chat can set it off.'}</small></span>
                      </label>
                    ) : null}
                  </fieldset>
                  {v.on_comment ? (
                    <div className="field">
                      <span className="label" id="which-post">On which post</span>
                      <div className="picker" ref={picker} role="group" aria-labelledby="which-post">
                        <button type="button" className="pick" aria-pressed={v.media_id === ''} onClick={() => set('media_id', '')}>
                          <Thumb any="Any" /><span>Any post</span>
                        </button>
                        {posts.map((p) => (
                          <button key={p.media_id} type="button" className="pick" aria-pressed={v.media_id === p.media_id} onClick={() => set('media_id', p.media_id)}>
                            <Thumb post={p} /><span>{p.caption_preview}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                  {v.on_comment ? (
                    <label className="check">
                      <input type="checkbox" name="once_a_day" checked={v.once_a_day} onChange={(e) => set('once_a_day', e.target.checked)} />
                      <span><strong>One DM per person a day</strong><small>However often they comment. Testing with the same account? Untick this first.</small></span>
                    </label>
                  ) : null}
                </div>
              </li>

              {v.on_comment ? (
                <li className={v.public_reply.trim() ? 'on' : ''}>
                  <div className="node">
                    <h2>Reply under their comment</h2>
                    <div className="field">
                      <label htmlFor="public_reply">Replies, one per line</label>
                      <textarea {...text('public_reply')} rows={3} />
                      <p className="hint">One is picked at random each time, so they don’t look copy-pasted. Leave empty for no reply.</p>
                    </div>
                  </div>
                </li>
              ) : null}

              <li className="on">
                <div className="node">
                  <h2>Send them a DM</h2>
                  <div className="field">
                    <label htmlFor="dm_text">Message</label>
                    <textarea {...text('dm_text')} placeholder="Hey! Here’s what you asked for." />
                  </div>
                  <div className="field">
                    <label htmlFor="button_label">Button</label>
                    <input {...text('button_label')} type="text" maxLength={20} placeholder="Send it to me" />
                    <p className="hint">{hasButton ? `${20 - v.button_label.length} characters left. They get the link after they tap.` : 'Leave empty to put the link in this first message.'}</p>
                  </div>
                </div>
              </li>

              {hasButton ? (
                <li className={v.require_follow || v.ask_email ? 'on' : ''}>
                  <div className="node">
                    <h2>Before they get the link</h2>
                    <label className="check">
                      <input type="checkbox" name="require_follow" checked={v.require_follow} onChange={(e) => set('require_follow', e.target.checked)} />
                      <span><strong>Followers only</strong><small>People who don’t follow you are asked to follow, then tap again.</small></span>
                    </label>
                    {v.require_follow ? (
                      <div className="field">
                        <label htmlFor="follow_text">What to say if they don’t follow yet</label>
                        <input {...text('follow_text')} type="text" placeholder="Follow me first, then tap below 👇" />
                      </div>
                    ) : null}
                    <label className="check">
                      <input type="checkbox" name="ask_email" checked={v.ask_email} onChange={(e) => set('ask_email', e.target.checked)} />
                      <span><strong>Ask for their email</strong><small>They type it in the chat, then get the link. You’ll find the list under Analytics. Each person is only asked once.</small></span>
                    </label>
                    {v.ask_email ? (
                      <div className="field">
                        <label htmlFor="email_text">How to ask</label>
                        <textarea {...text('email_text')} rows={2} style={{ minHeight: 0 }} placeholder="Last step: what’s your email? Type it here and I’ll send the link right away." />
                        <p className="hint">Planning to send them a newsletter? Say so here.</p>
                      </div>
                    ) : null}
                  </div>
                </li>
              ) : null}

              <li className="on">
                <div className="node">
                  <h2>{hasButton ? 'Send the link' : 'The link in that DM'}</h2>
                  <div className="field">
                    <label htmlFor="delivery_url">Link</label>
                    <input {...text('delivery_url')} type="url" placeholder="https://" />
                  </div>
                  {hasButton ? (
                    <div className="field">
                      <label htmlFor="delivery_text">Message with the link</label>
                      <input {...text('delivery_text')} type="text" placeholder="Here you go 👇" />
                    </div>
                  ) : null}
                  <label className="check">
                    <input type="checkbox" name="track_clicks" checked={v.track_clicks} onChange={(e) => set('track_clicks', e.target.checked)} />
                    <span><strong>Count who opens it</strong><small>They’ll see a short link from {host} that takes them to yours.</small></span>
                  </label>
                </div>
              </li>

              <li className={active ? 'on' : ''}>
                <div className="node">
                  <label className="check">
                    <input type="checkbox" name="active" checked={active} onChange={(e) => setActive(e.target.checked)} />
                    <span><strong>Live</strong><small>Untick to pause it. Buttons you already sent keep working.</small></span>
                  </label>
                  <details>
                    <summary className="hint" style={{ cursor: 'pointer' }}>If a comment has two of your keywords</summary>
                    <div className="field" style={{ marginTop: 12 }}>
                      <label htmlFor="priority">Priority</label>
                      <input id="priority" name="priority" type="number" min={1} value={priority} onChange={(e) => setPriority(e.target.value)} style={{ maxWidth: 110 }} />
                      <p className="hint">Instagram allows one DM per comment. If someone writes two of your keywords, the automation with the lower number answers. Give your most important one a 1. Otherwise leave this alone.</p>
                    </div>
                  </details>
                </div>
              </li>
            </ol>

            {state.error ? <p className="note bad" role="alert" style={{ margin: '0 0 12px 34px' }}>{state.error}</p> : null}
            <div className="save">
              <button className="btn" disabled={pending}>{pending ? 'Saving…' : rule ? 'Save changes' : 'Create automation'}</button>
              {state.saved && !pending ? <span className="muted" role="status">Saved</span> : null}
            </div>
            {state.note && !pending ? <p className="note" role="status" style={{ margin: '12px 0 0 34px' }}>{state.note}</p> : null}
          </form>

        </div>

        <Preview v={v} post={post} username={username} host={host} />

        {rule ? (
          <div className="more">
            {rule.active && rule.on_comment !== false ? <CatchUp ruleId={rule.id} /> : null}
            <section>
              <h2>Delete this automation</h2>
              <p className="muted">Buttons in DMs you already sent will stop working. Pausing keeps them alive.</p>
              <form action={deleteRule} onSubmit={(e) => { if (!confirm(`Delete “${titleOf(rule.keyword)}”? This can’t be undone.`)) e.preventDefault() }}>
                <input type="hidden" name="id" value={rule.id} />
                <button className="btn bad" type="submit">Delete</button>
              </form>
            </section>
          </div>
        ) : null}
      </div>
    </>
  )
}
