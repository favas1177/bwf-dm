import { expect, test } from 'vitest'
import { toneOf, vivid } from '@/lib/tone'

test('a muddy cover keeps its hue, a grey one is refused', () => {
  expect(vivid(60, 40, 30)).toBe('hsl(20 78% 52%)')
  expect(vivid(30, 40, 90)).toBe('hsl(230 78% 52%)')
  expect(vivid(120, 122, 125)).toBeNull()
})
test('every automation has a colour', () => {
  expect([1, 2, 99999, 0].map(toneOf).every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true)
})
