import { randomBytes } from 'node:crypto'
import type { Rule } from '@/lib/types'
import { findEmail } from './email'
import { isBusy } from './explain'
import type { Graph, GraphResult, IgAccount } from './graph'
import { matchRule, whichKeyword } from './match'
import type { CommentEvent, MessageEvent, PostbackEvent } from './normalize'

export type LogEntry = {
  event: 'comment_dm' | 'keyword_dm' | 'file_delivered' | 'follow_gate' | 'email_ask' | 'email_saved' | 'repeat' | 'error'
  status: 'sent' | 'asked_to_follow' | 'asked_for_email' | 'saved' | 'skipped' | 'failed'
  ig_user_id?: string; username?: string; comment_id?: string; media_id?: string | null; keyword?: string; rule_id?: number; detail?: string
}
export type Db = {
  getActiveRules(): Promise<Rule[]> // sorted by priority, then id
  getRule(id: number): Promise<Rule | null>
  claim(eventId: string): Promise<boolean> // true only the first time an event is seen
  claimForADay(key: string): Promise<boolean> // like claim, but free again after 24 hours
  release(eventId: string): Promise<void> // forget it, so it can be tried again
  log(row: LogEntry): Promise<void>
  hasEmail(igUserId: string): Promise<boolean>
  askEmail(igUserId: string, ruleId: number): Promise<void>
  waitingFor(igUserId: string): Promise<number | null> // the rule whose link waits for this person's email
  saveEmail(c: { ig_user_id: string; username?: string; email: string; keyword: string; rule_id: number }): Promise<void> // also ends the wait
  createLink(l: { code: string; url: string; rule_id: number; ig_user_id?: string }): Promise<void>
}
export type Deps = { graph: Graph; db: Db; account: IgAccount; origin: string }

const linkMessage = (intro: string | null, url: string | null) => ({ text: [intro, url].filter(Boolean).join('\n\n') })
const buttonMessage = (text: string, title: string, ruleId: number) => ({
  attachment: { type: 'template', payload: { template_type: 'button', text, buttons: [{ type: 'postback', title, payload: `DELIVER:${ruleId}` }] } },
})
const failed = (r: Extract<GraphResult, { ok: false }>) => ({ event: 'error', status: 'failed', detail: JSON.stringify({ message: r.message, code: r.code }) }) as const

// The rule's link, or a short one of our own that counts opens. Counting must never stop a DM.
async function linkFor(r: Rule, igUserId: string | undefined, { db, origin }: Deps): Promise<string | null> {
  if (!r.track_clicks || !r.delivery_url || !origin) return r.delivery_url
  const code = randomBytes(8).toString('base64url')
  try {
    await db.createLink({ code, url: r.delivery_url, rule_id: r.id, ig_user_id: igUserId })
    return `${origin}/go/${code}`
  } catch {
    return r.delivery_url
  }
}

const firstMessage = async (r: Rule, igUserId: string | undefined, deps: Deps) =>
  r.button_label ? buttonMessage(r.dm_text, r.button_label, r.id) : linkMessage(r.dm_text, await linkFor(r, igUserId, deps))

// public_reply holds one reply per line. A random one each time keeps the comments from looking copy-pasted.
export function pickReply(text: string | null, random = Math.random): string | null {
  const lines = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  return lines[Math.floor(random() * lines.length)] ?? null
}

export const isMe = (e: { fromId: string; username: string }, me: IgAccount) =>
  e.fromId === me.id || (me.username !== '' && e.username.toLowerCase() === me.username.toLowerCase())

export type Outcome = 'sent' | 'failed' | 'limited' | 'skipped'

// Sends one comment its private DM, then an optional public reply. Also used by catch-up.
export async function deliverComment(e: CommentEvent, rule: Rule, deps: Deps): Promise<Outcome> {
  const { graph, db } = deps
  const key = `comment:${e.commentId}`
  if (!(await db.claim(key))) return 'skipped'
  const who = { ig_user_id: e.fromId, username: e.username, comment_id: e.commentId, media_id: e.mediaId, keyword: whichKeyword(e.text, rule.keyword), rule_id: rule.id }

  const person = e.fromId || e.username
  const today = rule.once_a_day && person ? `day:${rule.id}:${person}` : null
  if (today && !(await db.claimForADay(today))) {
    await db.log({ event: 'repeat', status: 'skipped', ...who })
    return 'skipped'
  }
  const dm = await graph.privateReply(e.commentId, await firstMessage(rule, e.fromId || undefined, deps))
  if (!dm.ok) {
    const busy = dm.code === undefined || isBusy(dm.code) // no code: Meta never answered. It allows one DM per comment, so trying again is safe.
    if (busy) await db.release(key) // catch-up can send it later
    if (today) await db.release(today) // nothing arrived, so the day isn't used up
    await db.log({ ...who, ...failed(dm) })
    return busy ? 'limited' : 'failed'
  }
  await db.log({ event: 'comment_dm', status: 'sent', ...who })

  const text = pickReply(rule.public_reply)
  if (text) {
    const reply = await graph.publicReply(e.commentId, text)
    if (!reply.ok) await db.log({ ...who, ...failed(reply) })
  }
  return 'sent'
}

export async function handleComment(e: CommentEvent, deps: Deps): Promise<Outcome> {
  if (isMe(e, deps.account)) return 'skipped'
  const rule = matchRule(e.text, e.mediaId, await deps.db.getActiveRules())
  return rule ? deliverComment(e, rule, deps) : 'skipped'
}

// Only for the activity log, so a failure doesn't matter.
async function nameOf(graph: Graph, igsid: string) {
  const p = await graph.profile(igsid)
  return p.ok ? p.data.username : undefined
}

export type Heard = { result: 'sent' | 'failed' | 'email' | 'off' | 'sentence' | 'no keyword' | 'skipped'; keyword?: string }

// A keyword sent as a DM, or as a reply to a story. They wrote first, so a normal DM is allowed.
export async function handleMessage(e: MessageEvent, deps: Deps): Promise<Heard> {
  const { graph, db, account } = deps
  if (e.senderId === account.id) return { result: 'skipped' }
  if (e.on === 'dm' && (await handleEmail(e, deps))) return { result: 'email' }
  const rules = await db.getActiveRules()
  const rule = matchRule(e.text, null, rules, e.on)
  if (!rule) {
    // The word is there, but this automation doesn't listen here or wants it on its own. Worth telling the owner.
    const near = matchRule(e.text, null, rules.map((r) => ({ ...r, on_story: true })), 'story')
    if (!near) return { result: 'no keyword' }
    return { result: e.on === 'dm' && near.on_dm ? 'sentence' : 'off', keyword: whichKeyword(e.text, near.keyword) }
  }
  if (!(await db.claim(`message:${e.mid}`))) return { result: 'skipped' }
  const [sent, username] = await Promise.all([firstMessage(rule, e.senderId, deps).then((m) => graph.sendDm(e.senderId, m)), nameOf(graph, e.senderId)])
  const keyword = whichKeyword(e.text, rule.keyword)
  const who = { ig_user_id: e.senderId, username, keyword, rule_id: rule.id }
  await db.log(sent.ok ? { event: 'keyword_dm', status: 'sent', detail: e.on, ...who } : { ...who, ...failed(sent) })
  return { result: sent.ok ? 'sent' : 'failed', keyword }
}

// The answer to "what's your email?". Returns false when the message is something else.
async function handleEmail(e: MessageEvent, deps: Deps): Promise<boolean> {
  const { graph, db } = deps
  if (!e.text.includes('@')) return false
  const ruleId = await db.waitingFor(e.senderId)
  const rule = ruleId === null ? null : await db.getRule(ruleId)
  if (!rule) return false
  if (!(await db.claim(`message:${e.mid}`))) return true

  const email = findEmail(e.text)
  if (!email) {
    await graph.sendDm(e.senderId, { text: 'That email looks incomplete. Can you type it again?' })
    return true
  }
  const who = { ig_user_id: e.senderId, username: await nameOf(graph, e.senderId), keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  await db.saveEmail({ ...who, email })
  await db.log({ event: 'email_saved', status: 'saved', ...who })
  await sendLink(e.senderId, rule, who.username, deps)
  return true
}

async function sendLink(igUserId: string, rule: Rule, name: string | undefined | Promise<string | undefined>, deps: Deps) {
  const sent = await deps.graph.sendDm(igUserId, linkMessage(rule.delivery_text, await linkFor(rule, igUserId, deps)))
  const who = { ig_user_id: igUserId, username: await name, media_id: rule.media_id, keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  await deps.db.log(sent.ok ? { event: 'file_delivered', status: 'sent', ...who } : { ...who, ...failed(sent) })
}

// A button tap gets the link, or a request to follow first. Paused rules still deliver: the person was promised the link.
export async function handlePostback(e: PostbackEvent, deps: Deps) {
  const { graph, db, account } = deps
  const id = e.payload.match(/^DELIVER:(\d+)$/)?.[1]
  if (!id || (e.mid && !(await db.claim(`tap:${e.mid}`)))) return

  const rule = await db.getRule(Number(id))
  if (!rule) return db.log({ event: 'error', status: 'failed', ig_user_id: e.senderId, detail: JSON.stringify({ message: 'The automation behind this button was deleted', code: 'rule_missing' }) })
  const who = { ig_user_id: e.senderId, media_id: rule.media_id, keyword: whichKeyword('', rule.keyword), rule_id: rule.id }

  let name: string | undefined | Promise<string | undefined>
  if (rule.require_follow) {
    const p = await graph.profile(e.senderId)
    if (!p.ok || !p.data.follows) {
      const text = rule.follow_text || `Follow ${account.username ? `@${account.username}` : 'this account'} first, then tap the button below and I will send it right away 👇`
      const ask = await graph.sendDm(e.senderId, buttonMessage(text, 'I followed ✅', rule.id))
      const username = p.ok ? p.data.username : undefined
      return db.log(ask.ok ? { event: 'follow_gate', status: 'asked_to_follow', ...who, username } : { ...who, username, ...failed(ask) })
    }
    name = p.data.username
  }
  name ??= nameOf(graph, e.senderId) // runs alongside, so the link doesn't wait for it
  if (rule.ask_email && !(await db.hasEmail(e.senderId))) {
    await db.askEmail(e.senderId, rule.id) // first, so even an instant answer is recognised
    const ask = await graph.sendDm(e.senderId, { text: rule.email_text || 'Last step: what’s your email? Type it here and I’ll send the link right away.' })
    const username = await name
    return db.log(ask.ok ? { event: 'email_ask', status: 'asked_for_email', ...who, username } : { ...who, username, ...failed(ask) })
  }
  await sendLink(e.senderId, rule, name, deps)
}
