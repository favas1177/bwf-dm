import { expect, test } from 'vitest'
import { inOrder, keywordsOf, matchRule, normalizeKeyword, normalizeKeywords, titleOf, whichKeyword } from '@/lib/ig/match'
import type { Rule } from '@/lib/types'

const rule = (id: number, keyword: string, media_id: string | null = null) => ({ id, keyword, media_id }) as Rule
const hit = (text: string, keyword: string) => matchRule(text, 'A', [rule(1, keyword)]) !== null

test('whole words only, any capitals, with or without #', () => {
  expect(hit('#Build!', 'build')).toBe(true)
  expect(hit('BUILD please', 'build')).toBe(true)
  expect(hit('building', 'build')).toBe(false)
  expect(hit('rebuild', 'build')).toBe(false)
})
test('phrases, whatever separates the words', () => {
  expect(hit('send the Prompt   pack', 'prompt pack')).toBe(true)
  expect(hit('prompt-pack', 'prompt pack')).toBe(true)
  expect(hit('prompt the pack', 'prompt pack')).toBe(false)
})
test('Malayalam, including vowel signs', () => {
  expect(hit('ലിങ്ക് വേണം', 'ലിങ്ക്')).toBe(true)
  expect(hit('ലിങ്കുകൾ', 'ലിങ്ക്')).toBe(false)
})
test('emoji keywords match only when present', () => {
  expect(hit('love it 🔥🔥', '🔥')).toBe(true)
  expect(hit('love it', '🔥')).toBe(false)
})
test('an empty keyword never matches', () => {
  expect(hit('anything', '')).toBe(false)
  expect(hit('anything', ' # ')).toBe(false)
})
test('respects the chosen post', () => {
  expect(matchRule('build', 'B', [rule(1, 'build', 'A')])).toBeNull()
  expect(matchRule('build', 'A', [rule(1, 'build', 'A')])?.id).toBe(1)
})
test('the first rule in the list wins', () => {
  expect(matchRule('build prompt', 'A', [rule(2, 'prompt'), rule(1, 'build', 'A')])?.id).toBe(2)
})
test('normalizeKeyword', () => {
  expect(normalizeKeyword('  #Prompt   Pack ')).toBe('prompt pack')
})
test('each rule only listens where it is switched on', () => {
  const r = { ...rule(1, 'build', 'A'), on_comment: false, on_dm: true, on_story: false } as Rule
  expect(matchRule('build', 'A', [r])).toBeNull()
  expect(matchRule('build', null, [r], 'dm')?.id).toBe(1) // the chosen post only matters for comments
  expect(matchRule('build', null, [r], 'story')).toBeNull()
  expect(matchRule('build', null, [rule(2, 'build')], 'dm')).toBeNull()
})
test('who answers first: lower number, then the one made for that post, then the older one', () => {
  const r = (id: number, priority: number, media_id: string | null = null) => ({ ...rule(id, 'build', media_id), priority }) as Rule
  expect(inOrder([r(1, 100), r(2, 100, 'A'), r(3, 10), r(4, 100)]).map((x) => x.id)).toEqual([3, 2, 1, 4])
})
test('DMs can ask for the keyword alone; comments and story replies never do', () => {
  const r = { ...rule(1, 'prompt pack'), on_dm: true, on_story: true, dm_exact: true } as Rule
  const dm = (text: string) => matchRule(text, null, [r], 'dm') !== null
  for (const yes of ['prompt pack', 'Prompt Pack!', ' #prompt  pack 🔥', '"prompt pack".']) expect(dm(yes), yes).toBe(true)
  for (const no of ['send prompt pack', 'prompt pack please', 'prompt', 'prompt pack prompt pack']) expect(dm(no), no).toBe(false)
  expect(matchRule('send prompt pack', 'A', [r])).not.toBeNull()
  expect(matchRule('send prompt pack', null, [r], 'story')).not.toBeNull()
  const emoji = { ...r, keyword: '🔥' } as Rule
  expect(matchRule('🔥', null, [emoji], 'dm')).not.toBeNull()
  expect(matchRule('so good 🔥', null, [emoji], 'dm')).toBeNull()
})
test('several keywords in one automation: any of them works', () => {
  for (const yes of ['build', 'the KIT please', 'link!', 'send me prompt pack']) expect(hit(yes, 'build, kit, link, prompt pack'), yes).toBe(true)
  for (const no of ['building', 'kitten', 'prompt', 'build kit'.replace('build kit', 'nothing')]) expect(hit(no, 'build, kit, link, prompt pack'), no).toBe(false)
  expect(hit('വേണം ലിങ്ക്', 'build, ലിങ്ക്')).toBe(true)
  const dm = { ...rule(1, 'build, kit'), on_dm: true, dm_exact: true } as Rule
  expect(matchRule('Kit!', null, [dm], 'dm')).not.toBeNull()
  expect(matchRule('build kit', null, [dm], 'dm')).toBeNull()
})
test('keywords are tidied: no #, doubles or empty ones', () => {
  expect(normalizeKeywords(' #Build , KIT,, build,  prompt   pack ,# ')).toBe('build, kit, prompt pack')
  expect(normalizeKeywords(' , # ,')).toBe('')
  expect(keywordsOf('build, kit')).toEqual(['build', 'kit'])
})
test('knows which keyword it was, and has a short name for lists', () => {
  expect(whichKeyword('my kit please', 'build, kit')).toBe('kit')
  expect(whichKeyword('hello', 'build, kit')).toBe('build')
  expect(['build', 'build, kit', 'build, kit, link'].map(titleOf)).toEqual(['build', 'build and 1 more', 'build and 2 more'])
})
