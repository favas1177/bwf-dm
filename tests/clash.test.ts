import { expect, test } from 'vitest'
import { clash, type Listener } from '@/lib/ig/clash'

const a: Listener = { keyword: 'build, kit', media_id: null, on_comment: true, on_story: false, on_dm: false, priority: 100 }

test('two that would answer the same comment clash on that word', () => {
  expect(clash(a, { ...a, keyword: 'link, kit' })).toBe('kit')
  expect(clash(a, { ...a, keyword: 'link' })).toBeNull()
})
test('no clash when they listen in different places or on different posts', () => {
  expect(clash(a, { ...a, on_comment: false, on_dm: true })).toBeNull()
  expect(clash(a, { ...a, media_id: 'reel' })).toBeNull()
  expect(clash({ ...a, on_dm: true }, { ...a, media_id: 'reel', on_dm: true })).toBe('build')
})
test('no clash once the owner has put one first', () => {
  expect(clash(a, { ...a, priority: 99 })).toBeNull()
})
