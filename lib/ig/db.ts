import 'server-only'
import type { Admin } from '@/lib/supabase/admin'
import type { Rule } from '@/lib/types'
import type { Db } from './handlers'
import { inOrder } from './match'

const check = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

export const supabaseDb = (db: Admin): Db => ({
  async getActiveRules() {
    const { data, error } = await db.from('ig_rules').select('*').eq('active', true)
    check(error)
    return inOrder((data ?? []) as Rule[])
  },
  async getTestRules() {
    const { data, error } = await db.from('ig_rules').select('*').eq('testing', true).eq('active', false)
    return error ? [] : inOrder(data as Rule[]) // a database from before this column: nothing to test
  },
  async getRule(id) {
    const { data, error } = await db.from('ig_rules').select('*').eq('id', id).maybeSingle()
    check(error)
    return data as Rule | null
  },
  async claim(event_id) {
    const { error } = await db.from('processed_events').insert({ event_id })
    if (error?.code === '23505') return false // already there: Meta sent it twice
    check(error)
    return true
  },
  async claimForADay(key) {
    check((await db.from('processed_events').delete().eq('event_id', key).lt('created_at', new Date(Date.now() - 864e5).toISOString())).error)
    return this.claim(key)
  },
  async release(event_id) {
    check((await db.from('processed_events').delete().eq('event_id', event_id)).error)
  },
  async log(row) {
    const { error } = await db.from('ig_dm_log').insert(row)
    check(error)
  },
  async hasEmail(ig_user_id) {
    const { data, error } = await db.from('contacts').select('id').eq('ig_user_id', ig_user_id).maybeSingle()
    check(error)
    return data !== null
  },
  async askEmail(ig_user_id, rule_id, choice) {
    check((await db.from('email_asks').upsert({ ig_user_id, rule_id, ...(choice === undefined ? {} : { choice }), created_at: new Date().toISOString() })).error)
  },
  async waitingFor(ig_user_id) {
    // A week: their message reopens the chat, so a late answer still gets its link.
    const { data, error } = await db.from('email_asks').select('*').eq('ig_user_id', ig_user_id).gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).maybeSingle()
    check(error)
    return data ? { rule: data.rule_id as number, choice: (data.choice as number | null) ?? undefined } : null
  },
  async askedLately(ig_user_id) {
    const { data, error } = await db.from('ig_dm_log').select('event, detail, rule_id').eq('ig_user_id', ig_user_id).in('event', ['comment_dm', 'keyword_dm', 'choice', 'test'])
      .gte('created_at', new Date(Date.now() - 864e5).toISOString()).order('created_at', { ascending: false }).limit(1)
    check(error)
    const last = data?.[0]
    return last && last.event !== 'choice' && !(last.event === 'test' && last.detail !== 'asked') ? (last.rule_id as number | null) : null
  },
  async saveEmail(contact) {
    check((await db.from('contacts').upsert(contact, { onConflict: 'ig_user_id' })).error)
    check((await db.from('email_asks').delete().eq('ig_user_id', contact.ig_user_id)).error)
  },
  async createLink(link) {
    check((await db.from('links').insert(link)).error)
  },
})
