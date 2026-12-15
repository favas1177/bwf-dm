import { expect, test } from 'vitest'
import { tooLong, toPriority } from '@/lib/limits'

const ok = { dm_text: 'Hey', button_label: 'Send it', delivery_text: 'Here', delivery_url: 'https://x.test', follow_text: null, email_text: null, track_clicks: false }
test('fits: nothing to say', () => expect(tooLong(ok)).toBeNull())
test('a DM with a button may have 640 characters', () => {
  expect(tooLong({ ...ok, dm_text: 'a'.repeat(640) })).toBeNull()
  expect(tooLong({ ...ok, dm_text: 'a'.repeat(641) })).toContain('640')
  expect(tooLong({ ...ok, follow_text: 'a'.repeat(641) })).toContain('follow')
})
test('plain messages are measured in bytes, so Malayalam fills up faster', () => {
  const plain = { ...ok, button_label: null }
  expect(tooLong({ ...plain, dm_text: 'a'.repeat(900) })).toBeNull()
  expect(tooLong({ ...plain, dm_text: 'മ'.repeat(330) })).not.toBeNull()
  expect(tooLong({ ...ok, delivery_text: 'a'.repeat(995) })).toContain('link')
  expect(tooLong({ ...ok, email_text: 'മ'.repeat(340) })).toContain('email')
})
test('a counted link is short, whatever the real one is', () => {
  const long = { ...ok, delivery_url: 'https://x.test/' + 'a'.repeat(1200) }
  expect(tooLong(long)).not.toBeNull()
  expect(tooLong({ ...long, track_clicks: true })).not.toBeNull() // the real link is the fallback, so it must fit too
})
test('priority is always a sensible whole number', () => {
  expect(['5', '0', '-3', 'x', '', '2.7', '1e9'].map(toPriority)).toEqual([5, 1, 1, 100, 100, 2, 9999])
})
