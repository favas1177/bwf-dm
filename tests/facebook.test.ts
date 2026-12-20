import { createHmac } from 'node:crypto'
import { beforeEach, expect, test, vi } from 'vitest'
import { connectPage, NEEDED } from '@/lib/fb/connect'
import { pageEvents } from '@/lib/fb/events'
import { createPage, toPagePost } from '@/lib/fb/page'
import { mergePage, pairPosts, type Known, type PagePost } from '@/lib/fb/pair'
import { clash } from '@/lib/ig/clash'
import { handleComment, type Db, type LogEntry } from '@/lib/ig/handlers'
import { onFacebook, onInstagram, personOf } from '@/lib/ig/network'
import type { Rule } from '@/lib/types'

const value = { item: 'comment', verb: 'add', comment_id: '555_9', post_id: '77_444', message: 'BUILD', from: { id: '3', name: 'Asha K' } }
const feed = (v: object, object = 'page') => ({ object, entry: [{ id: '77', changes: [{ field: 'feed', value: v }] }] })

test('reads a Page comment, with both numbers its post can have', () => {
  expect(pageEvents(feed(value))).toEqual([{ kind: 'comment', commentId: '555_9', mediaId: '77_444', postIds: ['444', '555'], text: 'BUILD', fromId: '3', username: 'Asha K' }])
  expect(pageEvents(feed({ ...value, from: undefined }))).toMatchObject([{ fromId: '', username: '' }]) // Facebook often hides the person
})
test('likes, edits, deletions, new posts and Instagram events are left alone', () => {
  for (const v of [{ ...value, item: 'reaction' }, { ...value, verb: 'edited' }, { ...value, verb: 'remove' }, { item: 'status', verb: 'add' }, {}]) expect(pageEvents(feed(v))).toEqual([])
  expect(pageEvents(feed(value, 'instagram'))).toEqual([])
  for (const b of [null, 'x', {}, { object: 'page', entry: [null, { changes: [null, {}] }] }]) expect(pageEvents(b)).toEqual([])
})
test('reads Messenger taps and messages', () => {
  const body = { object: 'page', entry: [{ messaging: [{ sender: { id: '8' }, postback: { mid: 'a', payload: 'DELIVER:1' } }, { sender: { id: '8' }, message: { mid: 'b', text: 'hi' } }, { sender: { id: '77' }, message: { mid: 'c', text: 'x', is_echo: true } }] }] }
  expect(pageEvents(body).map((e) => e.kind)).toEqual(['postback', 'message'])
})

const reel = (media_id: string, caption: string | null, posted_at: string, more: Partial<Known> = {}): Known => ({ media_id, caption, posted_at, fb_ids: null, media_type: 'REELS', ...more })
const post = (id: string, text: string, at: string): PagePost => ({ id, ids: [id.split('_')[1]], text, at, link: null, picture: null })
test('pairs a reel with its Facebook copy by caption, whatever the line breaks and emoji', () => {
  const r = pairPosts([reel('1', 'Build a site\n\nin 10 minutes 🔥 #ai', '2026-12-01T10:00:00Z'), reel('2', 'Other', '2026-12-01T10:00:00Z')], [post('7_1', 'Build a site in 10 minutes #ai', '2026-12-01T10:00:05+0000'), post('7_2', 'Only here', '2026-12-01T14:00:00+0000')])
  expect(r.pairs).toEqual([{ media_id: '1', fb_ids: ['1'], was: '7_1' }])
  expect(r.alone.map((p) => p.id)).toEqual(['7_2'])
})
test('a Malayalam caption pairs too, and the same caption twice goes to the nearest date', () => {
  const t = 'വില ചോദിച്ചിട്ട് Customer പിന്നെ'
  const r = pairPosts([reel('old', t, '2026-11-25T10:00:00Z'), reel('new', t, '2026-12-10T10:00:00Z')], [post('7_1', t, '2026-12-10T10:01:00+0000'), post('7_2', t, '2026-11-25T10:01:00+0000')])
  expect(Object.fromEntries(r.pairs.map((p) => [p.was, p.media_id]))).toEqual({ '7_1': 'new', '7_2': 'old' })
})
test('without captions only posts from the same minutes pair', () => {
  const known = [reel('1', null, '2026-12-01T10:00:00Z')]
  expect(pairPosts(known, [post('7_1', '', '2026-12-01T10:04:00+0000')]).pairs).toHaveLength(1)
  expect(pairPosts(known, [post('7_1', '', '2026-12-01T12:00:00+0000')]).pairs).toHaveLength(0)
})
test('what is paired stays paired', () => {
  expect(pairPosts([reel('1', 'A', '2026-12-01T10:00:00Z', { fb_ids: ['1', '9'] })], [post('7_9', 'A', '2026-12-01T10:00:00Z')])).toEqual({ pairs: [], alone: [] })
})
test('a shortened caption pairs, and so does one Facebook leaves out or that was changed, by its time', () => {
  const known = [reel('1', 'Build a full website in ten minutes #ai #kerala', '2026-12-01T10:00:00Z')]
  expect(pairPosts(known, [post('7_1', 'Build a full website in ten...', '2026-12-03T10:00:00+0000')]).pairs).toHaveLength(1)
  expect(pairPosts(known, [post('7_1', '', '2026-12-01T10:06:00+0000')]).pairs).toHaveLength(1)
  expect(pairPosts(known, [post('7_1', 'Something else', '2026-12-01T10:01:00+0000')]).pairs).toHaveLength(1)
  expect(pairPosts(known, [post('7_1', 'Something else', '2026-12-01T10:30:00+0000')]).pairs).toHaveLength(0)
})
test('a reel the Page lists as a post and as a video becomes one, with both numbers and its caption', () => {
  const at = '2026-12-01T10:00:00+0000', video = (id: string, text: string, when = at): PagePost => ({ id, ids: [id], text, at: when, link: null, picture: null })
  expect(mergePage([post('7_1', '', at)], [video('900', 'My caption', '2026-12-01T10:00:40+0000')])).toMatchObject([{ id: '7_1', ids: ['1', '900'], text: 'My caption' }])
  expect(mergePage([{ ...post('7_1', 'x', at), ids: ['1', '900'] }], [video('900', 'y', '2026-11-01T10:00:00+0000')])).toHaveLength(1)
  expect(mergePage([post('7_1', 'One thing entirely', at)], [video('900', 'Another thing entirely')])).toHaveLength(2)
})
test('a reel keeps the number of its post and of its video; cover photos are skipped', () => {
  expect(toPagePost({ id: '7_1', message: 'x', attachments: { data: [{ type: 'video_inline', target: { id: '55' } }] } })?.ids).toEqual(['1', '55'])
  expect(toPagePost({ id: '7_1', attachments: { data: [{ type: 'cover_photo' }] } })).toBeNull()
  expect(toPagePost({ id: '7_1' })).toBeNull()
})

const base = { id: 1, keyword: 'build', media_id: null, priority: 1, on_comment: true, on_dm: false, on_story: true, require_follow: true, on_instagram: true, on_facebook: false } as Rule
test('each app only sees its own automations', () => {
  expect(onFacebook(base)).toBeNull()
  expect(onInstagram({ ...base, on_instagram: false })).toBeNull()
  expect(onInstagram({ ...base, on_instagram: undefined as never })).not.toBeNull() // a database from before this existed
  expect(onFacebook({ ...base, on_facebook: true })).toMatchObject({ require_follow: false, on_story: false })
})
test('the same word on different apps is no clash', () => {
  expect(clash(base, { ...base, on_instagram: false, on_facebook: true })).toBeNull()
  expect(clash({ ...base, on_facebook: true }, { ...base, on_instagram: false, on_facebook: true })).toBe('build')
  expect(clash(base, base)).toBe('build')
})
test('names people by the app they came from', () => {
  expect(personOf({ username: 'fan' })).toEqual({ name: '@fan', link: 'https://www.instagram.com/fan/' })
  expect(personOf({ username: 'Asha K', network: 'facebook' })).toEqual({ name: 'Asha K' })
  expect(personOf({ username: null, network: 'facebook' }).name).toBe('Someone on Facebook')
})

test('a hidden commenter is logged under the number their answers come from', async () => {
  const log: LogEntry[] = [], rule = { ...base, dm_text: 'Hey', button_label: 'Go', choices: [], collect: [], active: true, public_reply: 'Sent' } as unknown as Rule
  const calls = vi.fn(async (url: string, init: RequestInit) => { void init; return Response.json(String(url).endsWith('/messages') ? { recipient_id: '888', message_id: 'm' } : { id: 'x' }) })
  const db = { getActiveRules: async () => [onFacebook({ ...rule, on_facebook: true })!], getTestRules: async () => [], claim: async () => true, log: async (r: LogEntry) => { log.push(r) } } as unknown as Db
  await handleComment({ kind: 'comment', commentId: '5_9', mediaId: '1', text: 'build', fromId: '', username: '' }, { graph: createPage('t', '77', true, calls as never), db, account: { id: '77', username: '' }, origin: '' })
  expect(log).toMatchObject([{ event: 'comment_dm', ig_user_id: '888' }])
  expect(calls.mock.calls.map((c) => c[0].split('v27.0')[1])).toEqual(['/77/messages', '/5_9/comments'])
})
test('without the reply permission, no public reply is tried', async () => {
  const f = vi.fn()
  expect((await createPage('t', '77', false, f as never).publicReply('1', 'x')).ok).toBe(true)
  expect(f).not.toHaveBeenCalled()
})

// ─── connecting ───
const SECRET = 'shh', proof = (t: string) => createHmac('sha256', SECRET).update(t).digest('hex')
let perms: string[], accounts: object[], owned: object[], long: boolean, expires: number, wrongApp: boolean, tokens: string[]
beforeEach(() => { perms = [...NEEDED]; accounts = [{ id: '77', name: 'My Page', access_token: 'PAGE' }]; owned = []; long = true; expires = 0; wrongApp = false; tokens = [] })
const meta = (async (url: string, init: RequestInit) => {
  const u = new URL(url), p = u.pathname.replace('/v27.0/', ''), err = (code: number, message: string) => Response.json({ error: { code, message } }, { status: 400 }), token = (init.headers as Record<string, string>).Authorization.slice(7)
  tokens.push(`${p} ${token}`)
  if (token === 'DEAD') return err(190, 'bad')
  const sent = u.searchParams.get('appsecret_proof')
  if (sent && (wrongApp || sent !== proof(token))) return err(100, 'Invalid appsecret_proof provided in the API argument')
  if (p === 'me') return Response.json({ id: '1' })
  if (p === 'me/permissions') return Response.json({ data: perms.map((permission) => ({ permission, status: 'granted' })) })
  if (p === 'app') return Response.json({ id: 'APP' })
  if (p === 'oauth/access_token') return long ? Response.json({ access_token: 'LONG' }) : err(1, 'no')
  if (p === 'me/accounts') return Response.json({ data: accounts })
  if (p === 'me/businesses') return Response.json({ data: [{ id: '4' }] })
  if (p === '4/owned_pages') return Response.json({ data: owned })
  if (p === 'debug_token') return Response.json({ data: { expires_at: expires } })
  return Response.json({ data: [] })
}) as unknown as typeof fetch
const go = (token = 'SHORT', page = '') => connectPage(token, SECRET, page, meta)

test('a short token becomes a lasting one for the Page', async () => {
  expect(await go()).toEqual({ ok: true, page: { id: '77', name: 'My Page', token: 'PAGE', appId: 'APP', canReply: true, expires: 0 } })
  expect(tokens).toContain('me/accounts LONG') // the Page token has to come from the long one, or it dies within hours
})
test('says which permission is missing; the reply one is optional', async () => {
  perms = NEEDED.filter((p) => p !== 'pages_messaging')
  expect(await go()).toMatchObject({ ok: false, message: expect.stringContaining('pages_messaging') })
  perms = NEEDED.filter((p) => p !== 'pages_manage_engagement')
  expect(await go()).toMatchObject({ ok: true, page: { canReply: false } })
})
test('a token from another app, or a dead one, is explained', async () => {
  expect(await go('DEAD')).toMatchObject({ ok: false, message: expect.stringContaining('Facebook token') })
  wrongApp = true
  expect(await go()).toMatchObject({ ok: false, message: expect.stringContaining('different Meta app') })
})
test('several Pages: asks which, and only accepts one from the list', async () => {
  accounts.push({ id: '78', name: 'Other', access_token: 'P2' })
  expect(await go()).toMatchObject({ ok: false, choose: [{ id: '77', name: 'My Page' }, { id: '78', name: 'Other' }] })
  expect(JSON.stringify(await go())).not.toContain('P2') // tokens stay on the server
  expect(await go('SHORT', '78')).toMatchObject({ ok: true, page: { id: '78', token: 'P2' } })
  expect(await go('SHORT', '99')).toMatchObject({ ok: false })
})
test('finds a Page inside a business portfolio, and says when none was ticked', async () => {
  accounts = []; owned = [{ id: '79', name: 'Biz', access_token: 'P3' }]
  expect(await go()).toMatchObject({ ok: true, page: { id: '79' } })
  owned = [{ id: '79', name: 'Biz' }]
  expect(await go()).toMatchObject({ ok: false, message: expect.stringContaining('tick your Page') })
})
test('refuses a token that stops today, keeps the date of one that stops later', async () => {
  expires = Math.floor(Date.now() / 1000) + 3600
  expect(await go()).toMatchObject({ ok: false, message: expect.stringContaining('stops today') })
  expires += 60 * 86400
  expect(await go()).toMatchObject({ ok: true, page: { expires } })
})
