import { beforeEach, expect, test, vi } from 'vitest'
import { handleComment, handleMessage, handlePostback, pickReply, type Db, type LogEntry } from '@/lib/ig/handlers'
import { findEmail, findPhone } from '@/lib/ig/ask'
import type { Graph } from '@/lib/ig/graph'
import type { Rule } from '@/lib/types'

const base: Rule = {
  id: 1, keyword: 'build', media_id: null, public_reply: 'Sent!', dm_text: 'Hey', button_label: 'Send it', delivery_text: 'Here', delivery_url: 'https://x.test/kit',
  require_follow: false, follow_text: null, active: true, priority: 1, on_comment: true, on_dm: false, on_story: false, ask_email: false, email_text: null, track_clicks: false, dm_exact: false, once_a_day: false, collect: [], choices: [], ends_at: null, ended_text: null, testing: false, on_instagram: true, on_facebook: false, next_since: null, created_at: '', updated_at: '',
}
const ok = { ok: true as const, data: {} }
let today = true
let rules: Rule[], log: LogEntry[], answers: { ig_user_id: string; kind: string; label: string; value: string }[], asked: Record<string, { rule: number; choice?: number }>, links: object[], graph: { [K in keyof Graph]: ReturnType<typeof vi.fn> }, db: Db
const deps = () => ({ graph: graph as unknown as Graph, db, account: { id: 'me', username: 'Favas' }, origin: 'https://my.site', tester: 'my.second' })
const comment = (over = {}) => ({ kind: 'comment' as const, commentId: 'c1', mediaId: 'A', text: 'build', fromId: 'u1', username: 'fan', ...over })
const tap = (payload = 'DELIVER:1', mid: string | null = 'mid1') => ({ kind: 'postback' as const, senderId: 'u1', payload, mid })
const link = { text: 'Here\n\nhttps://x.test/kit' }

beforeEach(() => {
  rules = [{ ...base }]
  log = []
  answers = []
  today = true
  asked = {}
  links = []
  const seen = new Set<string>()
  graph = { privateReply: vi.fn(async () => ok), publicReply: vi.fn(async () => ok), sendDm: vi.fn(async () => ok), profile: vi.fn(async () => ({ ok: true, data: { username: 'fan', follows: true } })) } as never
  db = {
    getActiveRules: async () => rules.filter((r) => r.active),
    getTestRules: async () => rules.filter((r) => r.testing && !r.active),
    getRule: async (id) => rules.find((r) => r.id === id) ?? null,
    claim: async (k) => !seen.has(k) && Boolean(seen.add(k)),
    claimForADay: async (k) => !seen.has(k) && Boolean(seen.add(k)),
    release: async (k) => { seen.delete(k) },
    log: async (r) => { log.push(r) },
    answered: async (u) => new Set(answers.filter((a) => a.ig_user_id === u).map((a) => a.kind === 'other' ? `other:${a.label.toLowerCase()}` : a.kind)),
    saveAnswer: async (a) => { answers.push(a) },
    forgetAnswers: async (u) => { answers = answers.filter((a) => a.ig_user_id !== u) },
    wait: async (u, rule, choice) => { asked[u] = { rule, choice } },
    waitingFor: async (u) => asked[u] ? { ...asked[u], today } : null,
    endWait: async (u) => { delete asked[u] },
    askedLately: async (u) => { const l = log.filter((x) => x.ig_user_id === u && ['comment_dm', 'keyword_dm', 'choice', 'test'].includes(x.event)).at(-1); return l && l.event !== 'choice' && !(l.event === 'test' && l.detail !== 'asked') ? l.rule_id! : null },
    createLink: async (l) => { links.push(l) },
  }
})

test('sends the DM with a button, replies in public and logs it', async () => {
  await handleComment(comment(), deps())
  expect(graph.privateReply).toHaveBeenCalledExactlyOnceWith('c1', { attachment: { type: 'template', payload: { template_type: 'button', text: 'Hey', buttons: [{ type: 'postback', title: 'Send it', payload: 'DELIVER:1' }] } } })
  expect(graph.publicReply).toHaveBeenCalledExactlyOnceWith('c1', 'Sent!')
  expect(log).toEqual([{ event: 'comment_dm', status: 'sent', ig_user_id: 'u1', username: 'fan', comment_id: 'c1', media_id: 'A', keyword: 'build', rule_id: 1 }])
})
test('no button: the link goes in the first DM; no public reply when empty', async () => {
  rules = [{ ...base, button_label: null, public_reply: null }]
  await handleComment(comment(), deps())
  expect(graph.privateReply).toHaveBeenCalledWith('c1', { text: 'Hey\n\nhttps://x.test/kit' })
  expect(graph.publicReply).not.toHaveBeenCalled()
})
test('the same comment twice sends one DM', async () => {
  await Promise.all([handleComment(comment(), deps()), handleComment(comment(), deps())])
  expect(graph.privateReply).toHaveBeenCalledTimes(1)
})
test('no match, or my own comment: nothing happens', async () => {
  await handleComment(comment({ text: 'nice' }), deps())
  await handleComment(comment({ fromId: 'me' }), deps())
  await handleComment(comment({ fromId: 'other-id', username: 'favas' }), deps())
  expect(graph.privateReply).not.toHaveBeenCalled()
  expect(log).toEqual([])
})
test('a refused DM is logged, with no public reply claiming it was sent', async () => {
  graph.privateReply.mockResolvedValue({ ok: false, code: 190, message: 'Token expired' })
  await handleComment(comment(), deps())
  expect(graph.publicReply).not.toHaveBeenCalled()
  expect(log).toMatchObject([{ event: 'error', status: 'failed', username: 'fan', rule_id: 1, detail: '{"message":"Token expired","code":190}' }])
})
test('a tap sends the link, once even if Meta repeats it', async () => {
  await handlePostback(tap(), deps())
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenCalledExactlyOnceWith('u1', link)
  expect(log).toMatchObject([{ event: 'file_delivered', status: 'sent', username: 'fan' }])
})
test('follow gate: asks people who do not follow, then delivers after they do', async () => {
  rules = [{ ...base, require_follow: true }]
  graph.profile.mockResolvedValueOnce({ ok: true, data: { username: 'fan', follows: false } })
  await handlePostback(tap(), deps())
  const msg = graph.sendDm.mock.calls[0][1]
  expect(msg.attachment.payload.text).toContain('@Favas')
  expect(msg.attachment.payload.buttons).toEqual([{ type: 'postback', title: 'I followed ✅', payload: 'DELIVER:1' }])
  await handlePostback(tap('DELIVER:1', 'mid2'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', link)
  expect(log.map((l) => [l.event, l.status])).toEqual([['follow_gate', 'asked_to_follow'], ['file_delivered', 'sent']])
})
test('follow gate: a failed check counts as not following', async () => {
  rules = [{ ...base, require_follow: true, follow_text: 'Follow first' }]
  graph.profile.mockResolvedValue({ ok: false, message: 'x' })
  await handlePostback(tap(), deps())
  expect(graph.sendDm.mock.calls[0][1].attachment.payload.text).toBe('Follow first')
})
test('a paused rule still delivers; a deleted one is logged', async () => {
  rules = [{ ...base, active: false }]
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
  await handlePostback(tap('DELIVER:99', 'mid2'), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
  expect(log[1]).toMatchObject({ event: 'error', status: 'failed', detail: expect.stringContaining('rule_missing') })
})
test('other buttons are ignored', async () => {
  for (const p of ['HELLO', 'DELIVER:', 'DELIVER:1x']) await handlePostback(tap(p, p), deps())
  expect(graph.sendDm).not.toHaveBeenCalled()
  expect(log).toEqual([])
})
test('a busy Instagram: the comment is let go, so catch-up can send it later', async () => {
  graph.privateReply.mockResolvedValueOnce({ ok: false, code: 613, message: 'Too many calls' })
  expect(await handleComment(comment(), deps())).toBe('limited')
  expect(await handleComment(comment(), deps())).toBe('sent')
})
test('a refused comment is not tried again', async () => {
  graph.privateReply.mockResolvedValueOnce({ ok: false, code: 10, message: 'No' })
  expect(await handleComment(comment(), deps())).toBe('failed')
  expect(await handleComment(comment(), deps())).toBe('skipped')
})
test('public replies rotate, one per line', async () => {
  const lines = 'Sent!\n\n  Check your DMs \r\nDone'
  expect([0, 0.4, 0.99].map((n) => pickReply(lines, () => n))).toEqual(['Sent!', 'Check your DMs', 'Done'])
  expect(pickReply(' \n ')).toBeNull()
  expect(pickReply(null)).toBeNull()
})
const message = (over = {}) => ({ kind: 'message' as const, senderId: 'u1', text: 'Build', mid: 'm9', on: 'dm' as const, ...over })
test('a keyword in a DM gets the same answer, once', async () => {
  rules = [{ ...base, on_dm: true }]
  await handleMessage(message(), deps())
  await handleMessage(message(), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
  expect(graph.sendDm.mock.calls[0][1].attachment.payload.buttons[0].payload).toBe('DELIVER:1')
  expect(graph.publicReply).not.toHaveBeenCalled()
  expect(log).toMatchObject([{ event: 'keyword_dm', status: 'sent', username: 'fan', detail: 'dm' }])
})
test('DMs and story replies need their own switch, and my own messages are ignored', async () => {
  rules = [{ ...base, on_story: true }]
  await handleMessage(message(), deps())
  await handleMessage(message({ on: 'story', senderId: 'me' }), deps())
  expect(graph.sendDm).not.toHaveBeenCalled()
  await handleMessage(message({ on: 'story' }), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
  expect(log).toMatchObject([{ event: 'keyword_dm', detail: 'story' }])
})

test('finds an email in what people really type', () => {
  expect(findEmail('Fan.Name+ig@Example.com')).toBe('fan.name+ig@example.com')
  expect(findEmail('sure! its fan@example.co.in, thanks')).toBe('fan@example.co.in')
  expect(findEmail('<fan@example.com>.')).toBe('fan@example.com')
  for (const no of ['no thanks', 'fan@example', '@fan', 'fan @ example.com', '', 'a@b..com']) expect(findEmail(no)).toBeNull()
})
test('asks for an email after the tap, then sends the link once it arrives', async () => {
  rules = [{ ...base, ask_email: true }]
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: expect.stringContaining('email') })
  expect(asked).toEqual({ u1: { rule: 1 } })
  await handleMessage(message({ text: 'ok it is Fan@example.com', mid: 'e1' }), deps())
  await handleMessage(message({ text: 'ok it is Fan@example.com', mid: 'e1' }), deps())
  expect(answers).toMatchObject([{ ig_user_id: 'u1', kind: 'email', value: 'fan@example.com' }])
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', link)
  expect(graph.sendDm).toHaveBeenCalledTimes(2)
  expect(log.map((l) => l.event)).toEqual(['email_ask', 'email_saved', 'file_delivered'])
  expect(JSON.stringify(log)).not.toContain('example.com"')
})
test('someone whose email we have goes straight to the link', async () => {
  rules = [{ ...base, ask_email: true }]
  answers = [{ ig_user_id: 'u1', kind: 'email', label: '', value: 'a@b.co' }]
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenCalledExactlyOnceWith('u1', link)
})
test('follow comes first, then the email', async () => {
  rules = [{ ...base, ask_email: true, require_follow: true }]
  graph.profile.mockResolvedValueOnce({ ok: true, data: { username: 'fan', follows: false } })
  await handlePostback(tap(), deps())
  expect(asked).toEqual({})
  await handlePostback(tap('DELIVER:1', 'mid2'), deps())
  expect(asked).toEqual({ u1: { rule: 1 } })
})
test('while waiting: a mistyped email gets one nudge, a normal chat is left alone, a keyword still works', async () => {
  rules = [{ ...base, ask_email: true, on_dm: true }]
  asked = { u1: { rule: 1 } }
  await handleMessage(message({ text: 'how much does it cost?', mid: 'x1' }), deps())
  expect(graph.sendDm).not.toHaveBeenCalled()
  await handleMessage(message({ text: 'fan@example', mid: 'x2' }), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
  await handleMessage(message({ text: 'build', mid: 'x3' }), deps())
  expect(graph.sendDm.mock.calls[1][1].attachment.payload.buttons[0].payload).toBe('DELIVER:1')
})
test('an email from someone we never asked is just a message', async () => {
  await handleMessage(message({ text: 'write me at fan@example.com', mid: 'x4' }), deps())
  expect(answers).toEqual([])
  expect(graph.sendDm).not.toHaveBeenCalled()
})
test('counted links: each person gets their own short link to the same place', async () => {
  rules = [{ ...base, track_clicks: true }]
  await handlePostback(tap(), deps())
  const sent = graph.sendDm.mock.calls[0][1].text as string
  const code = sent.match(/^Here\n\nhttps:\/\/my\.site\/go\/([\w-]{8,})$/)?.[1]
  expect(code).toBeTruthy()
  expect(links).toEqual([{ code, url: 'https://x.test/kit', rule_id: 1, ig_user_id: 'u1' }])
})
test('if a short link cannot be made, the real link goes out', async () => {
  rules = [{ ...base, track_clicks: true, button_label: null }]
  db.createLink = async () => { throw new Error('db down') }
  await handleComment(comment(), deps())
  expect(graph.privateReply).toHaveBeenCalledWith('c1', { text: 'Hey\n\nhttps://x.test/kit' })
})
test('Instagram unreachable: the comment is let go too, so nobody is lost', async () => {
  graph.privateReply.mockResolvedValueOnce({ ok: false, message: 'timeout' })
  expect(await handleComment(comment(), deps())).toBe('limited')
  expect(await handleComment(comment(), deps())).toBe('sent')
})
test('a gated tap asks Instagram about the person only once', async () => {
  rules = [{ ...base, require_follow: true }]
  await handlePostback(tap(), deps())
  expect(graph.profile).toHaveBeenCalledTimes(1)
  expect(log).toMatchObject([{ event: 'file_delivered', username: 'fan' }])
})
test('a quick answer is never lost: the wait is noted before the question goes out', async () => {
  rules = [{ ...base, ask_email: true }]
  graph.sendDm.mockImplementationOnce(async () => { expect(asked).toEqual({ u1: { rule: 1 } }); return ok })
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
})
test('says what became of a message, so the Setup page can explain it', async () => {
  rules = [{ ...base, on_dm: true }]
  expect(await handleMessage(message({ text: 'please send me the build, thanks', mid: 'r1' }), deps())).toEqual({ result: 'sent', keyword: 'build' })
  expect(await handleMessage(message({ on: 'story', mid: 'r2' }), deps())).toEqual({ result: 'off', keyword: 'build' })
  expect(await handleMessage(message({ text: 'hello', mid: 'r3' }), deps())).toEqual({ result: 'no keyword' })
  expect(await handleMessage(message({ text: 'building', mid: 'r4' }), deps())).toEqual({ result: 'no keyword' })
  graph.sendDm.mockResolvedValueOnce({ ok: false, code: 10, message: 'No' })
  expect(await handleMessage(message({ mid: 'r5' }), deps())).toEqual({ result: 'failed', keyword: 'build' })
})
test('a chat with the keyword inside is left alone when DMs need it on its own', async () => {
  rules = [{ ...base, on_dm: true, dm_exact: true }]
  expect(await handleMessage(message({ text: 'I want to build a website', mid: 'q1' }), deps())).toEqual({ result: 'sentence', keyword: 'build' })
  expect(graph.sendDm).not.toHaveBeenCalled()
  expect(await handleMessage(message({ text: 'Build!', mid: 'q2' }), deps())).toEqual({ result: 'sent', keyword: 'build' })
})
test('one DM a day: more comments from the same person get nothing more', async () => {
  rules = [{ ...base, once_a_day: true }]
  expect(await Promise.all(['a', 'b', 'c'].map((commentId) => handleComment(comment({ commentId }), deps())))).toEqual(['sent', 'skipped', 'skipped'])
  expect(graph.privateReply).toHaveBeenCalledTimes(1)
  expect(graph.publicReply).toHaveBeenCalledTimes(1)
  expect(log.map((l) => l.event).sort()).toEqual(['comment_dm', 'repeat', 'repeat'])
  expect(await handleComment(comment({ commentId: 'd', fromId: 'u2', username: 'other' }), deps())).toBe('sent')
})
test('one DM a day is counted per automation, and not for DMs: whoever asks again in a chat wants it', async () => {
  rules = [{ ...base, once_a_day: true, on_dm: true }, { ...base, id: 2, keyword: 'prompt', once_a_day: true }]
  await handleComment(comment(), deps())
  expect(await handleComment(comment({ commentId: 'c2', text: 'prompt' }), deps())).toBe('sent')
  expect(await handleMessage(message(), deps())).toMatchObject({ result: 'sent' })
  expect(await handleMessage(message({ mid: 'again' }), deps())).toMatchObject({ result: 'sent' })
})
test('a DM that failed does not use up the day', async () => {
  rules = [{ ...base, once_a_day: true }]
  graph.privateReply.mockResolvedValueOnce({ ok: false, code: 10, message: 'No' })
  expect(await handleComment(comment(), deps())).toBe('failed')
  expect(await handleComment(comment({ commentId: 'c2' }), deps())).toBe('sent')
})
test('the log names the keyword they used', async () => {
  rules = [{ ...base, keyword: 'build, kit' }]
  await handleComment(comment({ text: 'kit please' }), deps())
  expect(log[0].keyword).toBe('kit')
})

// ── Choices, typed answers, end dates and tests ──
const choices = [{ title: 'iPhone', text: 'For iPhone', url: 'https://x.test/ios', words: 'ios, app store' }, { title: 'Android', text: '', url: 'https://x.test/android', words: 'apk' }]
const say = (text: string, mid = text) => ({ kind: 'message' as const, senderId: 'u1', text, mid, on: 'dm' as const })

test('asks with a button per choice, and each sends only its own link', async () => {
  rules = [{ ...base, choices }]
  await handleComment(comment(), deps())
  expect(graph.privateReply.mock.calls[0][1].attachment.payload.buttons).toEqual([{ type: 'postback', title: 'iPhone', payload: 'DELIVER:1:0' }, { type: 'postback', title: 'Android', payload: 'DELIVER:1:1' }])
  await handlePostback(tap('DELIVER:1:1'), deps())
  expect(graph.sendDm).toHaveBeenCalledExactlyOnceWith('u1', { text: 'https://x.test/android' })
  expect(log.slice(1).map((l) => [l.event, l.detail])).toEqual([['choice', 'Android'], ['file_delivered', 'Android']])
})
test('a choice that was removed since sends the first link', async () => {
  rules = [{ ...base, choices }]
  await handlePostback(tap('DELIVER:1:2'), deps())
  expect(graph.sendDm).toHaveBeenCalledWith('u1', { text: 'For iPhone\n\nhttps://x.test/ios' })
})
test('counted links remember the choice', async () => {
  rules = [{ ...base, choices, track_clicks: true }]
  await handlePostback(tap('DELIVER:1:0'), deps())
  expect(links).toEqual([expect.objectContaining({ url: 'https://x.test/ios', choice: 'iPhone' })])
})
test('the choice survives the follow step and the email step, and counts once', async () => {
  rules = [{ ...base, choices, require_follow: true, ask_email: true }]
  graph.profile.mockResolvedValueOnce({ ok: true, data: { username: 'fan', follows: false } })
  await handlePostback(tap('DELIVER:1:1', 'a'), deps())
  const again = graph.sendDm.mock.calls[0][1].attachment.payload.buttons[0].payload
  expect(again).toBe('DELIVER:1:1:again')
  await handlePostback(tap(again, 'b'), deps())
  await handleMessage(say('me@x.test'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: 'https://x.test/android' })
  expect(log.filter((l) => l.event === 'choice')).toHaveLength(1)
})
test('typing the choice works right after being asked, once', async () => {
  rules = [{ ...base, choices }]
  await handleMessage(say('apk please'), deps())
  expect(graph.sendDm).not.toHaveBeenCalled() // never asked
  await handleComment(comment(), deps())
  await handleMessage(say('my android phone broke today so I could not reply'), deps())
  expect(graph.sendDm).not.toHaveBeenCalled() // a normal message
  expect(await handleMessage(say('Android pls'), deps())).toEqual({ result: 'sent', keyword: 'Android' })
  expect(graph.sendDm).toHaveBeenCalledExactlyOnceWith('u1', { text: 'https://x.test/android' })
  await handleMessage(say('iphone'), deps())
  expect(graph.sendDm).toHaveBeenCalledTimes(1)
})
test('after the end date people get the closing message, or nothing', async () => {
  rules = [{ ...base, ends_at: '2020-01-01T00:00:00Z', ended_text: 'Too late!' }]
  await handleComment(comment(), deps())
  expect(graph.privateReply).toHaveBeenCalledWith('c1', { text: 'Too late!' })
  expect(log[0].event).toBe('ended')
  rules[0].ended_text = null
  await handleComment(comment({ commentId: 'c2' }), deps())
  expect(graph.privateReply).toHaveBeenCalledTimes(1)
  await handlePostback(tap(), deps()) // promised before it ended
  expect(graph.sendDm).toHaveBeenCalledWith('u1', link)
})
test('a test answers only the second account, as often as it likes, and stays out of the results', async () => {
  rules = [{ ...base, active: false, testing: true, once_a_day: true, choices }]
  await handleComment(comment(), deps())
  expect(graph.privateReply).not.toHaveBeenCalled()
  await handleComment(comment({ commentId: 'c2', username: 'My.Second' }), deps())
  await handleComment(comment({ commentId: 'c3', username: 'My.Second' }), deps())
  expect(graph.privateReply).toHaveBeenCalledTimes(2)
  await handleMessage(say('ios'), deps())
  expect(graph.sendDm).toHaveBeenCalledWith('u1', { text: 'For iPhone\n\nhttps://x.test/ios' })
  expect(new Set(log.map((l) => l.event))).toEqual(new Set(['test']))
})
test('a test in DMs checks who is writing', async () => {
  rules = [{ ...base, active: false, testing: true, on_dm: true }]
  expect((await handleMessage(say('build'), deps())).result).toBe('no keyword')
  graph.profile.mockResolvedValue({ ok: true, data: { username: 'my.second', follows: true } })
  expect((await handleMessage(say('build', 'm2'), deps())).result).toBe('sent')
})

// ── Asking for more than an email ──
test('finds a phone number in what people really type', () => {
  expect(['+91 98765 43210', 'its 9876543210 ok', '(044) 2345-6789', '0091 98765 43210', '൯൮൭൬൫൪൩൨൧൦', 'call me', '12 34', '1234567890123456789'].map(findPhone)).toEqual(['+919876543210', '9876543210', '04423456789', '+919876543210', '9876543210', null, null, null])
})
test('asks one thing at a time, in order, then sends the link they chose', async () => {
  rules = [{ ...base, choices, collect: [{ kind: 'email', label: '', text: '' }, { kind: 'phone', label: '', text: 'Your WhatsApp number?' }, { kind: 'other', label: 'City', text: '' }] }]
  await handlePostback(tap('DELIVER:1:1'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: expect.stringContaining('email') })
  await handleMessage(say('me@x.test'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: 'Your WhatsApp number?' })
  await handleMessage(say('9876'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: expect.stringContaining('incomplete') })
  await handleMessage(say('+91 98765 43210'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: expect.stringContaining('City') })
  await handleMessage(say('Kochi'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: 'https://x.test/android' })
  expect(answers.map((a) => [a.kind, a.label, a.value])).toEqual([['email', '', 'me@x.test'], ['phone', '', '+919876543210'], ['other', 'City', 'Kochi']])
  expect(asked).toEqual({})
})
test('nobody is asked twice, but a new question still is', async () => {
  answers = [{ ig_user_id: 'u1', kind: 'other', label: 'city', value: 'Kochi' }]
  rules = [{ ...base, collect: [{ kind: 'other', label: 'City ', text: '' }] }]
  await handlePostback(tap(), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', link)
  rules = [{ ...base, collect: [{ kind: 'other', label: 'Size', text: '' }] }]
  await handlePostback(tap('DELIVER:1', 'b'), deps())
  expect(graph.sendDm).toHaveBeenLastCalledWith('u1', { text: expect.stringContaining('Size') })
})
test('an old open question doesn’t swallow a new chat', async () => {
  rules = [{ ...base, collect: [{ kind: 'other', label: 'City', text: '' }] }]
  asked = { u1: { rule: 1 } }; today = false
  expect((await handleMessage(say('hello, how much is it?'), deps())).result).toBe('no keyword')
  expect(answers).toEqual([])
})
test('a test asks again every time', async () => {
  rules = [{ ...base, active: false, testing: true, collect: [{ kind: 'phone', label: '', text: '' }] }]
  answers = [{ ig_user_id: 'u1', kind: 'phone', label: '', value: '1' }]
  await handleComment(comment({ username: 'my.second' }), deps())
  expect(answers).toEqual([])
})
