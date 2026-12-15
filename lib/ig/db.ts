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
  async askEmail(ig_user_id, rule_id) {
    check((await db.from('email_asks').upsert({ ig_user_id, rule_id, created_at: new Date().toISOString() })).error)
  },
  async waitingFor(ig_user_id) {
    // A week: their message reopens the chat, so a late answer still gets its link.
    const { data, error } = await db.from('email_asks').select('rule_id').eq('ig_user_id', ig_user_id).gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).maybeSingle()
    check(error)
    return (data?.rule_id as number | undefined) ?? null
  },
  async saveEmail(contact) {
    check((await db.from('contacts').upsert(contact, { onConflict: 'ig_user_id' })).error)
    check((await db.from('email_asks').delete().eq('ig_user_id', contact.ig_user_id)).error)
  },
  async createLink(link) {
    check((await db.from('links').insert(link)).error)
  },
})
