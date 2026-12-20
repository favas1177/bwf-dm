import 'server-only'
import type { Admin } from '@/lib/supabase/admin'
import type { Ask, Network, Rule } from '@/lib/types'
import { askKey } from './ask'
import type { Db, LogEntry } from './handlers'
import { inOrder } from './match'
import { onFacebook, onInstagram, withoutFollow } from './network'

// A site deployed before its database was updated: emails keep going where they always went.
const noTable = (error: { code?: string } | null) => error?.code === 'PGRST205' || error?.code === '42P01'
const check = (error: { message: string } | null) => { if (error) throw new Error(error.message) }

// The two networks share every table. `network` decides which automations are seen, and marks what is written.
export const supabaseDb = (db: Admin, network: Network = 'instagram'): Db => ({
  async getActiveRules() {
    const { data, error } = await db.from('ig_rules').select('*').eq('active', true)
    check(error)
    return inOrder(((data ?? []) as Rule[]).flatMap((r) => (network === 'facebook' ? onFacebook(r) : onInstagram(r)) ?? []))
  },
  async getTestRules() {
    if (network === 'facebook') return [] // Facebook hides who commented, so a test account can't be told apart
    const { data, error } = await db.from('ig_rules').select('*').eq('testing', true).eq('active', false)
    return error ? [] : inOrder((data as Rule[]).flatMap((r) => onInstagram(r) ?? [])) // a database from before this column: nothing to test
  },
  async getRule(id) {
    const { data, error } = await db.from('ig_rules').select('*').eq('id', id).maybeSingle()
    check(error)
    return data && network === 'facebook' ? withoutFollow(data as Rule) : (data as Rule | null)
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
    const { error } = await db.from('ig_dm_log').insert({ ...row, ...(network === 'facebook' ? { network } : {}) } as LogEntry)
    check(error)
  },
  async answered(ig_user_id) {
    const { data, error } = await db.from('answers').select('kind, label').eq('ig_user_id', ig_user_id)
    if (!noTable(error)) { check(error); return new Set((data ?? []).map((a) => askKey(a as Ask))) }
    const old = await db.from('contacts').select('id').eq('ig_user_id', ig_user_id).maybeSingle()
    check(old.error)
    return new Set(old.data ? ['email'] : [])
  },
  async saveAnswer(a) {
    // For an automation on any reel, the reel is the one they commented on.
    const last = a.media_id ? null : await db.from('ig_dm_log').select('media_id').eq('ig_user_id', a.ig_user_id).eq('rule_id', a.rule_id).not('media_id', 'is', null).order('created_at', { ascending: false }).limit(1)
    const { error } = await db.from('answers').upsert({ ...a, ...(network === 'facebook' ? { network } : {}), media_id: a.media_id ?? last?.data?.[0]?.media_id ?? null, created_at: new Date().toISOString() }, { onConflict: 'ig_user_id,kind,label' })
    if (!noTable(error)) return check(error)
    check((await db.from('contacts').upsert({ ig_user_id: a.ig_user_id, username: a.username, email: a.value, keyword: a.keyword, rule_id: a.rule_id }, { onConflict: 'ig_user_id' })).error)
  },
  async forgetAnswers(ig_user_id) {
    await db.from('answers').delete().eq('ig_user_id', ig_user_id)
  },
  async wait(ig_user_id, rule_id, choice) {
    check((await db.from('email_asks').upsert({ ig_user_id, rule_id, ...(choice === undefined ? {} : { choice }), created_at: new Date().toISOString() })).error)
  },
  async waitingFor(ig_user_id) {
    // A week: their message reopens the chat, so a late answer still gets its link.
    const { data, error } = await db.from('email_asks').select('*').eq('ig_user_id', ig_user_id).gte('created_at', new Date(Date.now() - 7 * 864e5).toISOString()).maybeSingle()
    check(error)
    return data ? { rule: data.rule_id as number, choice: (data.choice as number | null) ?? undefined, today: Date.now() - Date.parse(data.created_at) < 864e5 } : null
  },
  async endWait(ig_user_id) {
    check((await db.from('email_asks').delete().eq('ig_user_id', ig_user_id)).error)
  },
  async askedLately(ig_user_id) {
    const { data, error } = await db.from('ig_dm_log').select('event, detail, rule_id').eq('ig_user_id', ig_user_id).in('event', ['comment_dm', 'keyword_dm', 'choice', 'test'])
      .gte('created_at', new Date(Date.now() - 864e5).toISOString()).order('created_at', { ascending: false }).limit(1)
    check(error)
    const last = data?.[0]
    return last && last.event !== 'choice' && !(last.event === 'test' && last.detail !== 'asked') ? (last.rule_id as number | null) : null
  },
  async createLink(link) {
    check((await db.from('links').insert(link)).error)
  },
})
