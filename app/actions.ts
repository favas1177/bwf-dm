'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { keywordsOf, normalizeKeywords } from '@/lib/ig/match'
import { toPriority, tooLong } from '@/lib/limits'
import { isOwner } from '@/lib/owner'
import { syncPostsIfStale } from '@/lib/posts'
import { supabaseServer } from '@/lib/supabase/server'

export type SaveState = { error?: string; saved?: boolean; note?: string }

const text = (v: FormDataEntryValue | null) => {
  const s = typeof v === 'string' ? v.trim() : ''
  return s === '' ? null : s
}

export async function saveRule(_prev: SaveState, form: FormData): Promise<SaveState> {
  const id = text(form.get('id'))
  const keyword = normalizeKeywords(text(form.get('keyword')) ?? '')
  const dm_text = text(form.get('dm_text'))
  const button_label = text(form.get('button_label'))
  const delivery_url = text(form.get('delivery_url'))

  const where = { on_comment: form.get('on_comment') === 'on', on_dm: form.get('on_dm') === 'on', on_story: form.get('on_story') === 'on' }

  if (!where.on_comment && !where.on_dm && !where.on_story) return { error: 'Choose at least one place where the keyword works.' }
  if (!keyword) return { error: 'Add a keyword people will comment.' }
  if (keywordsOf(keyword).length > 20) return { error: 'Keep it to 20 keywords or fewer.' }
  if (!dm_text) return { error: 'Add the DM text people receive.' }
  if (button_label && button_label.length > 20) return { error: 'Keep the button text to 20 characters or fewer.' }
  if (!delivery_url) return { error: 'Add the link to your file or page.' }
  if (!/^https?:\/\//i.test(delivery_url)) return { error: 'The link must start with https://' }

  const row = {
    keyword,
    ...where,
    media_id: where.on_comment ? text(form.get('media_id')) : null,
    public_reply: text(form.get('public_reply')),
    dm_text,
    button_label,
    delivery_text: text(form.get('delivery_text')),
    delivery_url,
    require_follow: Boolean(button_label) && form.get('require_follow') === 'on',
    follow_text: text(form.get('follow_text')),
    ask_email: Boolean(button_label) && form.get('ask_email') === 'on',
    email_text: text(form.get('email_text')),
    track_clicks: form.get('track_clicks') === 'on',
    dm_exact: where.on_dm && form.get('dm_exact') === 'on',
    once_a_day: where.on_comment && form.get('once_a_day') === 'on',
    active: form.get('active') === 'on',
    priority: toPriority(String(form.get('priority') ?? '')),
  }
  const long = tooLong(row)
  if (long) return { error: long }

  const supabase = await supabaseServer()
  const store = (values: Partial<typeof row>) => id
    ? supabase.from('ig_rules').update(values).eq('id', Number(id)).select('id').single()
    : supabase.from('ig_rules').insert(values).select('id').single()
  let { data, error } = await store(row)
  let note: string | undefined
  // A database that hasn't been updated yet: save everything it knows, and say what's missing.
  const values: Partial<typeof row> = { ...row }
  for (const column of ['dm_exact', 'once_a_day'] as const) {
    if (error?.code !== 'PGRST204') break
    if (values[column]) note = 'Saved, except for the newest options. Run supabase/setup.sql again in the Supabase SQL editor, then save once more.'
    delete values[column]
    ;({ data, error } = await store(values))
  }
  if (error) return { error: `Couldn't save: ${error.message}` }

  revalidatePath('/')
  revalidatePath('/posts')
  if (!id) redirect(`/rules/${data!.id}?saved=1`)
  return { saved: true, note }
}

export async function setRuleActive(id: number, active: boolean) {
  const supabase = await supabaseServer()
  await supabase.from('ig_rules').update({ active }).eq('id', id)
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

export async function deleteEmail(form: FormData) {
  await (await supabaseServer()).from('contacts').delete().eq('id', Number(form.get('id')))
  revalidatePath('/emails')
}
