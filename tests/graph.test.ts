import { expect, test, vi } from 'vitest'
import { connect } from '@/lib/ig/connect'
import { createGraph } from '@/lib/ig/graph'

const reply = (body: unknown, status = 200) => vi.fn(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })) as unknown as typeof fetch & ReturnType<typeof vi.fn>

test('sends a private reply to the comment, with the token only in the header', async () => {
  const f = reply({ message_id: 'm' })
  const r = await createGraph('tok', '178', f).privateReply('c1', { text: 'hi' })
  expect(r.ok).toBe(true)
  const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit]
  expect(url).toBe('https://graph.facebook.com/v27.0/178/messages')
  expect(JSON.parse(init.body as string)).toEqual({ recipient: { comment_id: 'c1' }, message: { text: 'hi' } })
  expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok')
})
test('returns Meta errors instead of throwing', async () => {
  const r = await createGraph('t', '1', reply({ error: { code: 190, message: 'Bad token' } }, 401)).whoAmI()
  expect(r).toEqual({ ok: false, code: 190, message: 'Bad token' })
})
test('survives network failures and pages that are not JSON', async () => {
  const down = vi.fn(async () => { throw new Error('offline') }) as unknown as typeof fetch
  expect(await createGraph('t', '1', down).whoAmI()).toEqual({ ok: false, message: 'offline' })
  expect((await createGraph('t', '1', reply('<html>', 502)).whoAmI()).ok).toBe(false)
})
test('follower only when Meta says exactly true', async () => {
  expect(await createGraph('t', '1', reply({ username: 'fan', is_user_follow_business: true })).profile('9')).toEqual({ ok: true, data: { username: 'fan', follows: true } })
  expect(await createGraph('t', '1', reply({ id: '9' })).profile('9')).toEqual({ ok: true, data: { username: undefined, follows: false } })
})

// Answers by path, so each test can play a different Meta.
const meta = (routes: Record<string, unknown>) => vi.fn(async (url: string) => {
  const path = url.replace('https://graph.facebook.com/v27.0/', '')
  const key = Object.keys(routes).find((k) => path.startsWith(k))
  const body = key ? routes[key] : { error: { code: 100, message: 'Unsupported' } }
  return new Response(JSON.stringify(body), { status: (body as { error?: unknown }).error ? 400 : 200 })
}) as unknown as typeof fetch
const ig = { id: '178', username: 'fan' }

// What Meta really answers when a system-user token asks for its own username.
const noUsername = { error: { code: 12, message: '(#12) username field is deprecated for versions v2.0 and higher' } }
const systemUser = { 'me?fields=id,username': noUsername, 'me?fields=id': { id: 'sys' } }

test('connect: works with a system-user token, whichever way Meta offers the account', async () => {
  const found = { ok: true, accounts: [ig] }
  expect(await connect('t', 's', meta({ ...systemUser, 'me/assigned_instagram_accounts': { data: [ig] } }))).toEqual(found)
  expect(await connect('t', 's', meta({ ...systemUser, 'me/accounts': { data: [{ instagram_business_account: ig }, {}] } }))).toEqual(found)
  expect(await connect('t', 's', meta({ ...systemUser, 'me/assigned_instagram_accounts?fields': noUsername, 'me/assigned_instagram_accounts': { data: [{ id: '178' }] }, '178?fields=id,username': ig }))).toEqual(found)
  expect(await connect('t', 's', meta(systemUser))).toEqual({ ok: true, accounts: [] })
})
test('connect: works with a token made for the Instagram account itself', async () => {
  expect(await connect('t', 's', meta({ 'me?': ig }))).toEqual({ ok: true, accounts: [ig] })
})
test('connect: says which of the two values is wrong', async () => {
  expect(await connect('t', 's', meta({ 'me?': { error: { code: 190, message: 'bad' } } }))).toMatchObject({ ok: false, field: 'token' })
  const wrongSecret = { 'me?fields=id&appsecret_proof': { error: { code: 100, message: 'Invalid appsecret_proof provided in the API argument' } }, ...systemUser }
  expect(await connect('t', 's', meta(wrongSecret))).toMatchObject({ ok: false, field: 'secret' })
})
test('the follow check still works when Meta refuses the username', async () => {
  const g = createGraph('t', '1', meta({ '9?fields=username': noUsername, '9?fields=is_user_follow_business': { is_user_follow_business: true } }))
  expect(await g.profile('9')).toEqual({ ok: true, data: { username: undefined, follows: true } })
})
