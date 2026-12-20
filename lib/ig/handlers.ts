import { randomBytes } from 'node:crypto'
import type { Ask, Rule } from '@/lib/types'
import { askKey, askName, asksOf, defaultQuestion, readAnswer } from './ask'
import { choicesOf, forChoice, hasEnded, listening, whichChoice } from './choices'
import { isBusy } from './explain'
import type { Chat, GraphResult, IgAccount } from './graph'
import { matchRule, whichKeyword } from './match'
import type { CommentEvent, MessageEvent, PostbackEvent } from './normalize'

export type LogEntry = {
  event: 'comment_dm' | 'keyword_dm' | 'file_delivered' | 'follow_gate' | 'email_ask' | 'email_saved' | 'ask' | 'answer' | 'repeat' | 'choice' | 'ended' | 'test' | 'error'
  status: 'sent' | 'asked_to_follow' | 'asked_for_email' | 'asked' | 'saved' | 'skipped' | 'failed'
  ig_user_id?: string; username?: string; comment_id?: string; media_id?: string | null; keyword?: string; rule_id?: number; detail?: string
}
export type Db = {
  getActiveRules(): Promise<Rule[]> // sorted by priority, then id
  getTestRules(): Promise<Rule[]> // not live, but the owner's test account gets an answer
  getRule(id: number): Promise<Rule | null>
  claim(eventId: string): Promise<boolean> // true only the first time an event is seen
  claimForADay(key: string): Promise<boolean> // like claim, but free again after 24 hours
  release(eventId: string): Promise<void> // forget it, so it can be tried again
  log(row: LogEntry): Promise<void>
  answered(igUserId: string): Promise<Set<string>> // askKey() of everything this person gave before
  saveAnswer(a: { ig_user_id: string; username?: string; kind: Ask['kind']; label: string; value: string; keyword: string; rule_id: number; media_id: string | null }): Promise<void>
  forgetAnswers(igUserId: string): Promise<void> // so a test can be repeated
  wait(igUserId: string, ruleId: number, choice?: number): Promise<void> // the link waits for an answer
  waitingFor(igUserId: string): Promise<{ rule: number; choice?: number; today: boolean } | null>
  endWait(igUserId: string): Promise<void>
  askedLately(igUserId: string): Promise<number | null> // the rule whose DM they got today, if they haven't chosen yet
  createLink(l: { code: string; url: string; rule_id: number; ig_user_id?: string; choice?: string }): Promise<void>
}
export type Deps = { graph: Chat; db: Db; account: IgAccount; origin: string; tester?: string } // tester: the owner's second account

const linkMessage = (intro: string | null, url: string | null) => ({ text: [intro, url].filter(Boolean).join('\n\n') })
const payloadFor = (ruleId: number, choice?: number) => `DELIVER:${ruleId}${choice === undefined ? '' : `:${choice}`}`
const buttonMessage = (text: string, buttons: { title: string; payload: string }[]) => ({
  attachment: { type: 'template', payload: { template_type: 'button', text, buttons: buttons.map((b) => ({ type: 'postback', ...b })) } },
})
const failed = (r: Extract<GraphResult, { ok: false }>) => ({ event: 'error', status: 'failed', detail: JSON.stringify({ message: r.message, code: r.code }) }) as const

// While an automation is being tested, its events are kept apart so they don't count in the results.
const record = (rule: Rule, row: LogEntry, { db }: Deps) =>
  db.log(rule.active || !rule.testing || row.event === 'error' ? row : { ...row, event: 'test', detail: row.event === 'comment_dm' || row.event === 'keyword_dm' ? 'asked' : row.event })

// The rule's link, or a short one of our own that counts opens. Counting must never stop a DM.
async function linkFor(r: Rule, igUserId: string | undefined, { db, origin }: Deps, choice?: string): Promise<string | null> {
  if (!r.track_clicks || !r.delivery_url || !origin) return r.delivery_url
  const code = randomBytes(8).toString('base64url')
  try {
    await db.createLink({ code, url: r.delivery_url, rule_id: r.id, ig_user_id: igUserId, ...(choice ? { choice } : {}) })
    return `${origin}/go/${code}`
  } catch {
    return r.delivery_url
  }
}

async function firstMessage(r: Rule, igUserId: string | undefined, deps: Deps) {
  if (r.testing && !r.active && igUserId && asksOf(r).length) await deps.db.forgetAnswers(igUserId)
  if (hasEnded(r)) return { text: r.ended_text ?? '' }
  const choices = choicesOf(r)
  if (choices.length) return buttonMessage(r.dm_text, choices.map((c, i) => ({ title: c.title, payload: payloadFor(r.id, i) })))
  return r.button_label ? buttonMessage(r.dm_text, [{ title: r.button_label, payload: payloadFor(r.id) }]) : linkMessage(r.dm_text, await linkFor(r, igUserId, deps))
}

// public_reply holds one reply per line. A random one each time keeps the comments from looking copy-pasted.
export function pickReply(text: string | null, random = Math.random): string | null {
  const lines = (text ?? '').split('\n').map((l) => l.trim()).filter(Boolean)
  return lines[Math.floor(random() * lines.length)] ?? null
}

export const isMe = (e: { fromId: string; username: string }, me: IgAccount) =>
  e.fromId === me.id || (me.username !== '' && e.username.toLowerCase() === me.username.toLowerCase())

const isTester = (name: string | undefined, { tester }: Deps) => Boolean(tester && name) && name!.toLowerCase() === tester!.toLowerCase()

export type Outcome = 'sent' | 'failed' | 'limited' | 'skipped'

// Sends one comment its private DM, then an optional public reply. Also used by catch-up.
export async function deliverComment(e: CommentEvent, rule: Rule, deps: Deps): Promise<Outcome> {
  const { graph, db } = deps
  const key = `comment:${e.commentId}`
  if (!(await db.claim(key))) return 'skipped'
  const who = { ig_user_id: e.fromId, username: e.username, comment_id: e.commentId, media_id: e.mediaId, keyword: whichKeyword(e.text, rule.keyword), rule_id: rule.id }

  const person = e.fromId || e.username
  const today = rule.once_a_day && person && !isTester(e.username, deps) ? `day:${rule.id}:${person}` : null
  if (today && !(await db.claimForADay(today))) {
    await record(rule, { event: 'repeat', status: 'skipped', ...who }, deps)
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
  // Facebook often hides who commented, but Meta says who got the DM. That's the number their answers come from.
  const got = (dm.data as { recipient_id?: string } | null)?.recipient_id
  if (got) who.ig_user_id = String(got)
  await record(rule, { event: hasEnded(rule) ? 'ended' : 'comment_dm', status: 'sent', ...who }, deps)

  const text = pickReply(rule.public_reply)
  if (text) {
    const reply = await graph.publicReply(e.commentId, text)
    if (!reply.ok) await db.log({ ...who, ...failed(reply) })
  }
  return 'sent'
}

export async function handleComment(e: CommentEvent, deps: Deps): Promise<Outcome> {
  if (isMe(e, deps.account)) return 'skipped'
  const rule = (isTester(e.username, deps) && matchRule(e.text, e.mediaId, listening(await deps.db.getTestRules())))
    || matchRule(e.text, e.mediaId, listening(await deps.db.getActiveRules()))
  return rule ? deliverComment(e, rule, deps) : 'skipped'
}

// Only for the activity log, so a failure doesn't matter.
async function nameOf(graph: Chat, igsid: string) {
  const p = await graph.profile(igsid)
  return p.ok ? p.data.username : undefined
}

export type Heard = { result: 'sent' | 'failed' | 'answer' | 'off' | 'sentence' | 'no keyword' | 'skipped'; keyword?: string }

// A keyword sent as a DM, or as a reply to a story. They wrote first, so a normal DM is allowed.
export async function handleMessage(e: MessageEvent, deps: Deps): Promise<Heard> {
  const { graph, db, account } = deps
  if (e.senderId === account.id) return { result: 'skipped' }
  if (e.on === 'dm' && (await handleAnswer(e, deps))) return { result: 'answer' }
  const [live, tests] = await Promise.all([db.getActiveRules(), deps.tester ? db.getTestRules() : []])
  const rules = listening(live)
  const typed = e.on === 'dm' && [...live, ...tests].some((r) => choicesOf(r).length) ? await handleTyped(e, deps) : null
  if (typed) return typed
  // A DM doesn't say who wrote it, so the name is only looked up when a test could be meant.
  const trial = matchRule(e.text, null, listening(tests), e.on)
  const rule = (trial && isTester(await nameOf(graph, e.senderId), deps) && trial) || matchRule(e.text, null, rules, e.on)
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
  await record(rule, sent.ok ? { event: hasEnded(rule) ? 'ended' : 'keyword_dm', status: 'sent', detail: e.on, ...who } : { ...who, ...failed(sent) }, deps)
  return { result: sent.ok ? 'sent' : 'failed', keyword }
}

// "android pls" instead of a tap on Android. Only right after they were asked, so a normal chat is left alone.
async function handleTyped(e: MessageEvent, deps: Deps): Promise<Heard | null> {
  const id = await deps.db.askedLately(e.senderId)
  const rule = id === null ? null : await deps.db.getRule(id)
  const choice = rule ? whichChoice(e.text, choicesOf(rule)) : -1
  if (!rule || choice < 0) return null
  if (!(await deps.db.claim(`message:${e.mid}`))) return { result: 'skipped' }
  await deliver(e.senderId, rule, choice, deps)
  return { result: 'sent', keyword: choicesOf(rule)[choice].title }
}

// The next thing this person still has to give.
async function nextAsk(igUserId: string, rule: Rule, { db }: Deps): Promise<Ask | undefined> {
  const asks = asksOf(rule)
  if (!asks.length) return undefined
  const given = await db.answered(igUserId)
  return asks.find((a) => !given.has(askKey(a)))
}

async function putQuestion(igUserId: string, rule: Rule, ask: Ask, choice: number | undefined, name: string | undefined | Promise<string | undefined>, deps: Deps) {
  await deps.db.wait(igUserId, rule.id, choice) // first, so even an instant answer is recognised
  const sent = await deps.graph.sendDm(igUserId, { text: ask.text || defaultQuestion(ask) })
  const who = { ig_user_id: igUserId, username: await name, media_id: rule.media_id, keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  await record(rule, sent.ok ? { ...(ask.kind === 'email' ? { event: 'email_ask', status: 'asked_for_email' } : { event: 'ask', status: 'asked', detail: askName(ask) }), ...who } as LogEntry : { ...who, ...failed(sent) }, deps)
}

// The answer to a question we asked. Returns false when the message is something else.
async function handleAnswer(e: MessageEvent, deps: Deps): Promise<boolean> {
  const { graph, db } = deps
  const waiting = await db.waitingFor(e.senderId)
  const rule = waiting && (await db.getRule(waiting.rule))
  const ask = rule && (await nextAsk(e.senderId, rule, deps))
  if (!ask) return false
  if (ask.kind === 'other' && !waiting.today) return false // any text fits here, so an old question mustn't catch a new chat
  const got = readAnswer(ask, e.text)
  if (!got) return false
  if (!(await db.claim(`message:${e.mid}`))) return true
  if (got === 'again') {
    await graph.sendDm(e.senderId, { text: ask.kind === 'email' ? 'That email looks incomplete. Can you type it again?' : 'That number looks incomplete. Can you type it again, with the country code?' })
    return true
  }
  const who = { ig_user_id: e.senderId, username: await nameOf(graph, e.senderId), keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  await db.saveAnswer({ ...who, kind: ask.kind, label: ask.kind === 'other' ? ask.label.trim() : '', value: got.value, media_id: rule.media_id })
  await record(rule, (ask.kind === 'email' ? { event: 'email_saved', status: 'saved', ...who } : { event: 'answer', status: 'saved', detail: askName(ask), ...who }) as LogEntry, deps)
  const more = await nextAsk(e.senderId, rule, deps)
  if (more) { await putQuestion(e.senderId, rule, more, waiting.choice, who.username, deps); return true }
  await db.endWait(e.senderId)
  await sendLink(e.senderId, rule, waiting.choice, who.username, deps)
  return true
}

async function sendLink(igUserId: string, rule: Rule, choice: number | undefined, name: string | undefined | Promise<string | undefined>, deps: Deps) {
  const chosen = forChoice(rule, choice), title = choice === undefined ? undefined : choicesOf(rule)[choice]?.title
  const sent = await deps.graph.sendDm(igUserId, linkMessage(chosen.delivery_text, await linkFor(chosen, igUserId, deps, title)))
  const who = { ig_user_id: igUserId, username: await name, media_id: rule.media_id, keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  await record(rule, sent.ok ? { event: 'file_delivered', status: 'sent', ...who, ...(title ? { detail: title } : {}) } : { ...who, ...failed(sent) }, deps)
}

export async function handlePostback(e: PostbackEvent, deps: Deps) {
  const { db } = deps
  // DELIVER:<rule>, then which button. "again" means they tapped "I followed", so the choice was counted before.
  const [, id, choice, again] = e.payload.match(/^DELIVER:(\d+)(?::(\d))?(:again)?$/) ?? []
  if (!id || (e.mid && !(await db.claim(`tap:${e.mid}`)))) return

  const rule = await db.getRule(Number(id))
  if (!rule) return db.log({ event: 'error', status: 'failed', ig_user_id: e.senderId, detail: JSON.stringify({ message: 'The automation behind this button was deleted', code: 'rule_missing' }) })
  await deliver(e.senderId, rule, choice === undefined ? undefined : Number(choice), deps, Boolean(again))
}

// They chose, so they get the link, or a request to follow first. Paused rules still deliver: the person was promised the link.
async function deliver(igUserId: string, rule: Rule, choice: number | undefined, deps: Deps, again = false) {
  const { graph, account } = deps
  const who = { ig_user_id: igUserId, media_id: rule.media_id, keyword: whichKeyword('', rule.keyword), rule_id: rule.id }
  const title = choice === undefined ? undefined : choicesOf(rule)[choice]?.title
  if (title && !again) await record(rule, { event: 'choice', status: 'sent', ...who, detail: title }, deps)

  let name: string | undefined | Promise<string | undefined>
  if (rule.require_follow) {
    const p = await graph.profile(igUserId)
    if (!p.ok || !p.data.follows) {
      const text = rule.follow_text || `Follow ${account.username ? `@${account.username}` : 'this account'} first, then tap the button below and I will send it right away 👇`
      const payload = payloadFor(rule.id, choice) + (choice === undefined ? '' : ':again')
      const ask = await graph.sendDm(igUserId, buttonMessage(text, [{ title: 'I followed ✅', payload }]))
      const username = p.ok ? p.data.username : undefined
      return record(rule, ask.ok ? { event: 'follow_gate', status: 'asked_to_follow', ...who, username } : { ...who, username, ...failed(ask) }, deps)
    }
    name = p.data.username
  }
  name ??= nameOf(graph, igUserId) // runs alongside, so the link doesn't wait for it
  const ask = await nextAsk(igUserId, rule, deps)
  if (ask) return putQuestion(igUserId, rule, ask, choice, name, deps)
  await sendLink(igUserId, rule, choice, name, deps)
}
