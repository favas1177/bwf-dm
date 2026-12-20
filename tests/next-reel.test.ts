import { expect, test } from 'vitest'
import { fromRule, toForm } from '@/lib/draft'
import { FACEBOOK } from '@/lib/fb/pair'
import { clash } from '@/lib/ig/clash'
import { matchRule } from '@/lib/ig/match'
import { assignNext, reelLabel, type Reel, type Waiting } from '@/lib/next-reel'
import type { Rule } from '@/lib/types'

const t = (h: number) => `2026-12-20T${String(h).padStart(2, '0')}:00:00Z`
const wait = (id: number, h: number, over: Partial<Waiting> = {}): Waiting => ({ id, next_since: t(h), on_instagram: true, on_facebook: false, ...over })
const reel = (media_id: string, h: number, over: Partial<Reel> = {}): Reel => ({ media_id, posted_at: t(h), media_type: 'REELS', fb_ids: null, ...over })

test('the first reel posted after it started waiting, not an older one and not the newest', () => {
  expect(assignNext([wait(1, 10)], [reel('late', 14), reel('old', 9), reel('first', 12)])).toEqual({ attach: [{ id: 1, media_id: 'first' }], later: [] })
  expect(assignNext([wait(1, 10)], [reel('old', 9), reel('same', 10)])).toEqual({ attach: [], later: [] })
})
test('photos and carousels don’t count', () => {
  expect(assignNext([wait(1, 10)], [reel('photo', 11, { media_type: 'FEED' }), reel('r', 12)]).attach).toEqual([{ id: 1, media_id: 'r' }])
})
test('two waiting: the older one takes this reel, the other takes the one after', () => {
  expect(assignNext([wait(2, 11), wait(1, 10)], [reel('a', 12)])).toEqual({ attach: [{ id: 1, media_id: 'a' }], later: [{ id: 2, next_since: new Date(t(12)).toISOString() }] })
  expect(assignNext([wait(2, 11), wait(1, 10)], [reel('a', 12), reel('b', 13)])).toEqual({ attach: [{ id: 1, media_id: 'a' }, { id: 2, media_id: 'b' }], later: [] })
})
test('one for both apps waits for the Instagram reel, one for Facebook only takes a Facebook reel', () => {
  const page = reel('77_1', 11, { media_type: FACEBOOK, fb_ids: ['1'], reel: true }), photo = reel('77_0', 10.5 | 0, { media_type: FACEBOOK, fb_ids: ['0'] })
  expect(assignNext([wait(1, 9, { on_facebook: true })], [page]).attach).toEqual([])
  expect(assignNext([wait(1, 9, { on_instagram: false, on_facebook: true })], [photo, page]).attach).toEqual([{ id: 1, media_id: '77_1' }])
  expect(assignNext([wait(1, 9, { on_instagram: false, on_facebook: true })], [reel('ig', 11), reel('both', 12, { fb_ids: ['5'] })]).attach).toEqual([{ id: 1, media_id: 'both' }])
})
test('waiting on different apps, both may take the same reel', () => {
  expect(assignNext([wait(1, 9), wait(2, 9, { on_instagram: false, on_facebook: true })], [reel('r', 11, { fb_ids: ['5'] })]).attach).toHaveLength(2)
})

const rule = { id: 1, keyword: 'link', media_id: null, next_since: t(10), priority: 100, on_comment: true, on_dm: true, on_story: false, dm_text: '', choices: [], collect: [] } as unknown as Rule
test('while it waits it answers no comments, but DMs still work', () => {
  expect(matchRule('link', 'x', [rule])).toBeNull()
  expect(matchRule('link', null, [rule], 'dm')).toBe(rule)
  expect(matchRule('link', 'x', [{ ...rule, media_id: 'x', next_since: null }])).not.toBeNull()
})
test('waiting with a word that is already used is no clash', () => {
  const r = { ...rule, on_dm: false }
  expect(clash(r, { ...r, next_since: null })).toBeNull()
  expect(clash(r, r)).toBeNull()
  expect(clash({ ...r, next_since: null }, { ...r, next_since: null })).toBe('link')
})
test('the editor opens it as “my next reel” and says so when saving', () => {
  const f = toForm(fromRule(rule), 1, 'save')
  expect([f.get('media_id'), f.get('waited')]).toEqual(['next', 'on'])
  expect([reelLabel(rule), reelLabel({ media_id: 'x' }), reelLabel({})]).toEqual(['Next reel', undefined, 'Any reel'])
})
