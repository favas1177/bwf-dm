import { expect, test } from 'vitest'
import { pickMissed } from '@/lib/ig/catchup'
import type { Rule } from '@/lib/types'

const now = Date.parse('2026-01-10T00:00:00Z')
const rule = { id: 1, keyword: 'build', media_id: null } as Rule
const c = (commentId: string, username: string, text = 'build', daysAgo = 1) => ({ commentId, mediaId: 'A', text, username, fromId: 'id-' + username, at: new Date(now - daysAgo * 864e5).toISOString() })
const run = (comments: ReturnType<typeof c>[], over = {}) =>
  pickMissed(comments, { rule, rules: [rule], account: { id: 'me', username: 'Owner' }, handled: new Set(), reached: new Set(), now, ...over }).map((x) => x.commentId)

test('finds matching comments, oldest first', () => expect(run([c('1', 'a'), c('2', 'b', 'build', 3), c('3', 'x', 'nice')])).toEqual(['2', '1']))
test('leaves out comments that are too old for Instagram', () => expect(run([c('1', 'a', 'build', 7.1), c('2', 'b', 'build', 6.9)])).toEqual(['2']))
test('one DM per person, however often they commented', () => expect(run([c('1', 'a'), c('2', 'A', 'build', 2)])).toEqual(['2']))
test('skips me, handled comments and people already reached', () =>
  expect(run([c('1', 'owner'), c('2', 'b'), c('3', 'c'), c('4', 'd')], { handled: new Set(['2']), reached: new Set(['c']) })).toEqual(['4']))
test('leaves a comment to the rule that would have won', () => {
  const first = { id: 2, keyword: 'build', media_id: 'A' } as Rule
  expect(run([c('1', 'a')], { rules: [first, rule] })).toEqual([])
})
