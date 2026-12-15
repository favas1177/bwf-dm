import { expect, test } from 'vitest'
import { normalizeEvents, wordless } from '@/lib/ig/normalize'
import comment from './fixtures/comment.json'
import echo from './fixtures/echo.json'
import postback from './fixtures/postback.json'

test('reads a comment', () => {
  expect(normalizeEvents(comment)).toEqual([
    { kind: 'comment', commentId: '17900000000000001', mediaId: '18000000000000001', text: 'BUILD please!', fromId: '1234567890', username: 'test_follower' },
  ])
})
test('reads a button tap', () => {
  expect(normalizeEvents(postback)).toEqual([{ kind: 'postback', senderId: '1234567890', payload: 'DELIVER:1', mid: null }])
})
test('keeps the message id of a button tap', () => {
  const body = { entry: [{ messaging: [{ sender: { id: '9' }, postback: { mid: 'abc', payload: 'DELIVER:2' } }] }] }
  expect(normalizeEvents(body)).toEqual([{ kind: 'postback', senderId: '9', payload: 'DELIVER:2', mid: 'abc' }])
})
const dm = (message: object) => ({ entry: [{ messaging: [{ sender: { id: '9' }, message }] }] })
test('reads a DM and a story reply', () => {
  expect(normalizeEvents(dm({ mid: 'x', text: 'build' }))).toEqual([{ kind: 'message', senderId: '9', text: 'build', mid: 'x', on: 'dm' }])
  expect(normalizeEvents(dm({ mid: 'y', text: 'build', reply_to: { story: { id: 's', url: 'u' } } }))).toMatchObject([{ on: 'story' }])
})
test('skips echoes, deleted messages and messages without text', () => {
  expect(normalizeEvents(echo)).toEqual([])
  expect(normalizeEvents(dm({ mid: 'x', is_deleted: true, text: 'build' }))).toEqual([])
  expect(normalizeEvents(dm({ mid: 'x', attachments: [{}] }))).toEqual([])
  expect(normalizeEvents(dm({ text: 'no id' }))).toEqual([])
})
test('reads every entry', () => {
  expect(normalizeEvents({ entry: [comment.entry[0], comment.entry[0]] })).toHaveLength(2)
})
test.each([null, undefined, {}, 'x', { entry: 'x' }, { entry: [null] }, { entry: [{ changes: [null, { field: 'comments' }] }] }])('survives junk: %j', (body) => {
  expect(normalizeEvents(body)).toEqual([])
})
test('notices story reactions and stickers, which have no words to match', () => {
  expect(wordless(dm({ mid: 'x', attachments: [{}] }))).toBe('dm')
  expect(wordless(dm({ mid: 'x', reply_to: { story: { id: 's' } } }))).toBe('story')
  for (const b of [dm({ mid: 'x', text: 'build' }), dm({ mid: 'x', is_echo: true }), echo, postback, comment, null]) expect(wordless(b)).toBeNull()
})
