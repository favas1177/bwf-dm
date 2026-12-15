import { afterEach, expect, test, vi } from 'vitest'
import { mergeConfig, open, seal } from '@/lib/config'
import { explainGraphError } from '@/lib/ig/explain'
import { isStale, toPostRow } from '@/lib/posts'
import { buildSteps, explainMessage, type Facts } from '@/lib/setup'

afterEach(() => vi.unstubAllEnvs())

test('keys are unreadable without the right secret', () => {
  const sealed = seal({ igToken: 'abc' }, 'key')
  expect(sealed).not.toContain('abc')
  expect(open(sealed, 'key')).toEqual({ igToken: 'abc' })
  expect(open(sealed, 'other')).toBeNull()
  expect(open(sealed.slice(0, -4) + 'AAAA', 'key')).toBeNull()
  expect(open('junk', 'key')).toBeNull()
  expect(open(null, 'key')).toBeNull()
})
test('saved values win over Vercel settings, blanks do not', () => {
  vi.stubEnv('IG_ACCESS_TOKEN', ' Bearer from-env \n')
  vi.stubEnv('META_APP_SECRET', 'env-secret')
  const c = mergeConfig({ appSecret: 'saved', igToken: '' })
  expect(c).toMatchObject({ igToken: 'from-env', appSecret: 'saved', igAccountId: '' })
})
test('explains common Meta errors', () => {
  expect(explainGraphError(190)).toContain('new one')
  expect(explainGraphError(10)).toContain('permission')
  expect(explainGraphError(200)).toContain('permission')
  expect(explainGraphError(100, 'x')).toContain('account')
  expect(explainGraphError(undefined, 'offline')).toContain('offline')
})
test('turns an Instagram post into a row', () => {
  expect(toPostRow({ id: '1', caption: 'a\n\n b'.padEnd(200, 'x'), permalink: 'l', media_url: 'm', media_type: 'IMAGE', timestamp: 't' })).toMatchObject({ media_id: '1', caption_preview: ('a b' + 'x'.repeat(200)).slice(0, 90), thumbnail_url: 'm', media_type: 'IMAGE', posted_at: 't' })
  expect(toPostRow({ id: '2' })).toMatchObject({ caption: null, caption_preview: '(no caption)', thumbnail_url: null })
})
test('isStale', () => {
  const now = Date.parse('2026-01-01T01:00:00Z')
  expect(isStale(null, 10, now)).toBe(true)
  expect(isStale('2026-01-01T00:55:00Z', 10, now)).toBe(false)
  expect(isStale('2026-01-01T00:49:00Z', 10, now)).toBe(true)
})

const good: Facts = { account: { ok: true, data: { id: '1', username: 'fan' } }, verifiedAt: '2026-01-01', lastWebhook: '2026-01-01', lastBadSignature: null, legalReady: true }
const steps = (f: Partial<Facts>) => buildSteps({ ...good, ...f }).map((s) => s.state).join(' ')
test('steps open one at a time', () => {
  const none = { account: null, verifiedAt: null, lastWebhook: null, legalReady: false }
  expect(steps(none)).toBe('now later later later')
  expect(steps({ ...none, account: good.account })).toBe('done now later later')
  expect(steps({ ...none, account: good.account, verifiedAt: 'x' })).toBe('done done now later')
  expect(steps({ lastWebhook: null })).toBe('done done done now')
  expect(steps({})).toBe('done done done done')
})
test('a first comment proves the webhook works', () => expect(steps({ verifiedAt: null })).toBe('done done done done'))
test('a token that stopped working reopens step 1', () => expect(steps({ account: { ok: false, code: 190, message: '' } })).toBe('now done done done'))
test('a wrong app secret reopens step 1, until a good event arrives', () => {
  expect(steps({ lastWebhook: null, lastBadSignature: '2026-01-02' })).toBe('now done done later')
  expect(steps({ lastWebhook: '2026-01-03', lastBadSignature: '2026-01-02' })).toBe('done done done done')
})
test('explains an unanswered story reply in plain words', () => {
  expect(explainMessage({ at: '', on: 'story', result: 'off', keyword: 'build' })).toContain('“Story replies” isn’t ticked')
  expect(explainMessage({ at: '', on: 'story', result: 'no words' })).toContain('reaction')
})
