'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { KINDS } from '@/lib/ig/ask'
import { hasEnded, MAX_CHOICES } from '@/lib/ig/choices'
import { clash } from '@/lib/ig/clash'
import { keywordsOf, normalizeKeywords, titleOf } from '@/lib/ig/match'
import { tooLong } from '@/lib/limits'
import { isWaiting, NEXT } from '@/lib/next-reel'
import { isOwner } from '@/lib/owner'
import { syncPostsIfStale } from '@/lib/posts'
import { getState, setState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import type { Ask, Choice, Rule } from '@/lib/types'

export type SaveState = {
  error?: string
  choice?: number // which button the error is about
  clash?: { keyword: string; other: string } // another automation answers the same word: ask who goes first
  saved?: 'live' | 'test' | 'saved'
  at?: number // tells one save from the next
  note?: string
}

const text = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s === '' ? null : s
}

const isLink = (url: string) => /^https?:\/\/\S+$/i.test(url)

function readAsks(v: FormDataEntryValue | null): Ask[] {
  try {
    const list = JSON.parse(String(v ?? '[]')) as Partial<Ask>[]
    return KINDS.flatMap((kind) => { const a = list.find((x) => x.kind === kind); return a ? [{ kind, label: kind === 'other' ? String(a.label ?? '').trim().slice(0, 60) : '', text: String(a.text ?? '').trim() }] : [] })
  } catch {
    return []
  }
}

function readChoices(v: FormDataEntryValue | null): Choice[] {
  try {
    const list = JSON.parse(String(v ?? '[]')) as Partial<Choice>[]
    return list.slice(0, MAX_CHOICES).map((c) => ({ title: String(c.title ?? '').trim(), text: String(c.text ?? '').trim(), url: String(c.url ?? '').trim(), words: normalizeKeywords(String(c.words ?? '')) }))
  } catch {
    return []
  }
}

// `go`: live, test (only the owner's second account gets an answer), or save as it is.
export async function saveRule(_prev: SaveState, form: FormData): Promise<SaveState> {
  const id = Number(text(form.get('id')) ?? 0), go = form.get('go'), direct = form.get('direct') === 'on'
  const keyword = normalizeKeywords(text(form.get('keyword')) ?? '')
  const dm_text = text(form.get('dm_text'))
  const buttons = readChoices(form.get('choices')), first = buttons[0]
  const ends_at = text(form.get('ends_at'))
  const collect = direct ? [] : readAsks(form.get('collect')), email = collect.find((a) => a.kind === 'email')
  const where = { on_comment: form.get('on_comment') === 'on', on_dm: form.get('on_dm') === 'on', on_story: form.get('on_story') === 'on' }

  const apps = { on_instagram: form.get('on_instagram') === 'on', on_facebook: form.get('on_facebook') === 'on' }

  if (!apps.on_instagram && !apps.on_facebook) return { error: 'Choose Instagram, Facebook or both.' }
  if (!apps.on_instagram && !where.on_comment && !where.on_dm) return { error: 'Story replies only work on Instagram. Choose comments or DMs too.' }
  if (!apps.on_instagram && go === 'test') return { error: 'Testing works on Instagram only. Go live, then ask a friend to comment.' }
  if (!where.on_comment && !where.on_dm && !where.on_story) return { error: 'Choose at least one place where the keyword works.' }
  if (!keyword) return { error: 'Add a keyword people will write.' }
  if (keywordsOf(keyword).length > 20) return { error: 'Keep it to 20 keywords or fewer.' }
  if (!dm_text) return { error: 'Write the message people receive.' }
  if (!first) return { error: 'Add a link to send.' }
  for (const [i, c] of buttons.entries()) {
    if (!direct && !c.title) return { error: 'Give every button a name.', choice: i }
    if (!direct && c.title.length > 20) return { error: `Keep “${c.title}” to 20 characters or fewer.`, choice: i }
    if (!c.url) return { error: direct || buttons.length === 1 ? 'Add the link to send.' : `Add the link for “${c.title}”.`, choice: i }
    if (!isLink(c.url)) return { error: 'The link must start with https:// and have no spaces.', choice: i }
  }
  if (new Set(buttons.map((c) => c.title.toLowerCase())).size < buttons.length) return { error: 'Two buttons have the same name.' }
  if (collect.some((a) => a.kind === 'other' && !a.label)) return { error: 'Say what you want to know, like City.' }
  if (ends_at && Number.isNaN(Date.parse(ends_at))) return { error: 'That end date doesn’t look right.' }

  const supabase = await supabaseServer()
  const { data: others } = await supabase.from('ig_rules').select('*')
  const before = (others as Rule[] | null)?.find((r) => r.id === id)
  const active = go === 'live' || (go !== 'test' && before?.active === true)
  const next = where.on_comment && form.get('media_id') === NEXT
  // It found its reel while the editor was open: keep that one.
  if (next && form.get('waited') === 'on' && before?.media_id) { form.set('media_id', before.media_id); return saveRule(_prev, form) }
  const row = {
    keyword, ...where, ...apps,
    media_id: where.on_comment && !next ? text(form.get('media_id')) : null,
    next_since: next ? (before?.next_since && (before.active || before.testing) ? before.next_since : new Date().toISOString()) : null,
    public_reply: text(form.get('public_reply')),
    dm_text,
    // With several buttons the first is kept here too: a safe answer if its button can't be found.
    button_label: direct ? null : first.title,
    delivery_text: first.text || null,
    delivery_url: first.url,
    require_follow: !direct && form.get('require_follow') === 'on',
    follow_text: text(form.get('follow_text')),
    ask_email: Boolean(email),
    email_text: email?.text || null,
    collect,
    track_clicks: form.get('track_clicks') === 'on',
    dm_exact: where.on_dm && form.get('dm_exact') === 'on',
    once_a_day: where.on_comment && form.get('once_a_day') === 'on',
    active,
    priority: before?.priority ?? 100,
    choices: !direct && buttons.length > 1 ? buttons : [],
    ends_at: ends_at && new Date(ends_at).toISOString(),
    ended_text: ends_at ? text(form.get('ended_text')) : null,
    testing: go === 'test' || (!active && before?.testing === true),
  }
  const long = tooLong(row)
  if (long) return { error: long }

  if (active) {
    const rivals = ((others as Rule[] | null) ?? []).filter((r) => r.id !== id && r.active && !hasEnded(r) && clash(row, r))
    const wins = form.get('wins')
    if (rivals.length && wins === 'other') row.priority += 1
    else if (rivals.length && wins === 'this') {
      if (row.priority > 1) row.priority -= 1
      else await Promise.all(rivals.map((r) => supabase.from('ig_rules').update({ priority: 2 }).eq('id', r.id)))
    } else if (rivals.length) return { at: Date.now(), clash: { keyword: clash(row, rivals[0])!, other: titleOf(rivals[0].keyword) } }
  }

  const values: Partial<typeof row> = { ...row }
  const store = () => id
    ? supabase.from('ig_rules').update(values).eq('id', id).select('id').single()
    : supabase.from('ig_rules').insert(values).select('id').single()
  let { data, error } = await store()
  let note: string | undefined
  // A database from before an option existed: save everything it knows. Options that change what people get can't be skipped quietly.
  while (error?.code === 'PGRST204') {
    const column = error.message.match(/'(\w+)' column/)?.[1] as keyof typeof row | undefined
    if (!column || !(column in values)) break
    const used = column === 'on_instagram' ? !apps.on_instagram : column === 'collect' ? collect.some((a) => a.kind !== 'email') : Array.isArray(values[column]) ? (values[column] as unknown[]).length > 0 : Boolean(values[column])
    if (used && ['choices', 'collect', 'ends_at', 'testing', 'on_instagram', 'on_facebook', 'next_since'].includes(column)) return { error: 'Your database needs a small update first. Run supabase/setup.sql again in the Supabase SQL editor, then save.' }
    if (used) note = 'Saved, except for the newest options. Run supabase/setup.sql again in the Supabase SQL editor, then save once more.'
    delete values[column]
    ;({ data, error } = await store())
  }
  if (error) return { error: `Couldn't save: ${error.message}` }

  revalidatePath('/')
  revalidatePath('/posts')
  const saved = active && !before?.active ? 'live' : row.testing && go === 'test' ? 'test' : 'saved'
  if (!id || saved === 'live') redirect(`/rules/${data!.id}?saved=${saved}`)
  return { saved, note, at: Date.now() }
}

// The owner's second account. It gets answers from automations that are being tested.
export async function saveTester(name: string): Promise<boolean> {
  const clean = name.trim().replace(/^@/, '').toLowerCase()
  if (!/^[\w.]{1,30}$/.test(clean) || (await isOwner()) !== true) return false
  await setState(supabaseAdmin(), 'tester', clean)
  return true
}

export type Status = 'live' | 'test' | 'off'

// From Home and the results page. Returns what stops it, or nothing when it worked.
export async function setStatus(id: number, to: Status): Promise<string | undefined> {
  const supabase = await supabaseServer()
  const { data } = await supabase.from('ig_rules').select('*')
  const rules = (data as Rule[] | null) ?? [], rule = rules.find((r) => r.id === id)
  if (!rule) return 'This automation is gone. Reload the page.'
  if (to === 'live') {
    const rival = rules.find((r) => r.id !== id && r.active && !hasEnded(r) && clash(rule, r))
    if (rival && !rule.active) return `“${clash(rule, rival)}” is also used by “${titleOf(rival.keyword)}”. Open this one and tap Go live to choose who answers.`
  }
  if (to === 'test' && rule.on_instagram === false) return 'Testing works on Instagram only, and this one is on Facebook.'
  if (to === 'test' && !(secretKey() && (await isOwner()) === true && (await getState<string>(supabaseAdmin(), 'tester')))) return 'Open it and tap Test it first, to say which account you test with.'
  const starts = to !== 'off' && isWaiting(rule) && !rule.active && !rule.testing // it waits from now, not from when it was switched off
  const { error } = await supabase.from('ig_rules').update({ active: to === 'live', testing: to === 'test', ...(starts ? { next_since: new Date().toISOString() } : {}) }).eq('id', id)
  if (error?.code === 'PGRST204' && to !== 'test') await supabase.from('ig_rules').update({ active: to === 'live' }).eq('id', id)
  else if (error) return error.code === 'PGRST204' ? 'Your database needs a small update first. Run supabase/setup.sql again in the Supabase SQL editor.' : `That didn’t work: ${error.message}`
  revalidatePath('/')
}

export async function deleteRule(form: FormData) {
  const id = Number(form.get('id'))
  const supabase = await supabaseServer()
  await supabase.from('ig_rules').delete().eq('id', id)
  revalidatePath('/')
  redirect('/')
}

export async function refreshPosts() {
  if (!(await isOwner())) return
  await syncPostsIfStale(0)
  revalidatePath('/posts')
}

export async function deleteAnswer(form: FormData) {
  await (await supabaseServer()).from('answers').delete().eq('id', Number(form.get('id')))
  revalidatePath('/people')
}
