'use server'

import { listening } from '@/lib/ig/choices'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { pickMissed, type Found } from '@/lib/ig/catchup'
import { explainGraphError } from '@/lib/ig/explain'
import type { Graph } from '@/lib/ig/graph'
import { deliverComment } from '@/lib/ig/handlers'
import { getRuntime } from '@/lib/ig/runtime'
import { originOf } from '@/lib/origin'
import { isOwner } from '@/lib/owner'
import type { Admin } from '@/lib/supabase/admin'

const WEEK = 7 * 864e5

async function readPost(graph: Graph, mediaId: string, maxPages: number) {
  const found: Found[] = []
  let after: string | undefined
  for (let page = 0; page < maxPages; page++) {
    const r = await graph.listComments(mediaId, after)
    if (!r.ok) return { found, error: explainGraphError(r.code, r.message), more: false }
    for (const c of r.data.comments) {
      found.push({ commentId: c.id, mediaId, text: c.text ?? '', username: c.username ?? c.from?.username ?? '', fromId: c.from?.id ?? '', at: c.timestamp ?? '' })
    }
    after = r.data.after
    const last = found.at(-1)
    if (!after || (last && Date.now() - Date.parse(last.at) > WEEK)) return { found, more: false } // newest first, so the rest is too old
  }
  return { found, more: true }
}

async function lookUp(db: Admin, table: string, column: string, values: string[], ruleId?: number) {
  const seen = new Set<string>()
  for (let i = 0; i < values.length; i += 100) {
    let q = db.from(table).select(column).in(column, values.slice(i, i + 100))
    if (table === 'ig_dm_log') q = q.eq('event', 'comment_dm')
    if (ruleId) q = q.eq('rule_id', ruleId)
    const { data, error } = await q
    if (error) throw new Error(error.message)
    for (const row of data as unknown as Record<string, string>[]) seen.add(row[column])
  }
  return seen
}

export type Missed = { items: Found[]; checked: number; more: boolean; error?: string }

// Reads the last week of comments and lists the ones this automation should have answered. Sends nothing.
export async function findMissed(ruleId: number): Promise<Missed> {
  const none = { items: [], checked: 0, more: false }
  try {
    if ((await isOwner()) !== true) return { ...none, error: 'Log in again, then retry.' }
    const run = await getRuntime(originOf(await headers()))
    if (!run) return { ...none, error: 'Connect Instagram on the Setup page first.' }
    const rules = listening(await run.db.getActiveRules())
    const rule = rules.find((r) => r.id === ruleId)
    if (!rule) return { ...none, error: 'Switch this automation on first.' }

    let mediaIds = [rule.media_id ?? '']
    if (!rule.media_id) {
      const { data } = await run.admin.from('ig_posts').select('media_id').order('posted_at', { ascending: false }).limit(12)
      mediaIds = (data ?? []).map((p) => p.media_id as string)
    }
    const results = []
    for (let i = 0; i < mediaIds.length; i += 4) results.push(...(await Promise.all(mediaIds.slice(i, i + 4).map((m) => readPost(run.graph, m, rule.media_id ? 20 : 4)))))
    const comments = results.flatMap((r) => r.found)
    const error = results.find((r) => r.error)?.error
    if (error && !comments.length) return { ...none, error }

    // First by text, so only likely comments are looked up.
    const likely = pickMissed(comments, { rule, rules, account: run.account, handled: new Set(), reached: new Set() })
    const everyone = comments.filter((c) => likely.some((l) => l.username === c.username))
    const [claimed, logged, reached] = await Promise.all([
      lookUp(run.admin, 'processed_events', 'event_id', everyone.map((c) => `comment:${c.commentId}`)),
      lookUp(run.admin, 'ig_dm_log', 'comment_id', everyone.map((c) => c.commentId)),
      lookUp(run.admin, 'ig_dm_log', 'username', likely.map((c) => c.username), rule.id),
    ])
    const handled = new Set([...logged, ...[...claimed].map((k) => k.replace('comment:', ''))])
    const items = pickMissed(everyone, { rule, rules, account: run.account, handled, reached: new Set([...reached].map((n) => n.toLowerCase())) })
    return { items, checked: comments.length, more: results.some((r) => r.more), error }
  } catch (e) {
    return { ...none, error: e instanceof Error ? e.message : 'Something went wrong. Try again.' }
  }
}

// Sends a small batch. The page calls this again and again until the list is done or Instagram asks for a break.
export async function sendMissed(ruleId: number, batch: Found[]): Promise<{ sent: number; failed: number; limited: boolean; error?: string }> {
  const total = { sent: 0, failed: 0, limited: false }
  try {
    if ((await isOwner()) !== true) return { ...total, error: 'Log in again, then retry.' }
    const run = await getRuntime(originOf(await headers()))
    const rule = listening((await run?.db.getActiveRules()) ?? []).find((r) => r.id === ruleId)
    if (!run || !rule) return { ...total, error: 'This automation is switched off.' }
    for (const c of batch.slice(0, 10)) {
      const outcome = await deliverComment({ kind: 'comment', ...c }, rule, run)
      if (outcome === 'sent') total.sent++
      if (outcome === 'failed') total.failed++
      if (outcome === 'limited') return { ...total, limited: true }
    }
    revalidatePath('/')
    return total
  } catch (e) {
    return { ...total, error: e instanceof Error ? e.message : 'Something went wrong. Try again.' }
  }
}
