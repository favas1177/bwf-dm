import { expect, test } from 'vitest'
import { fromRecipe, toRecipe } from '@/lib/recipe'

const r = { keyword: 'lelvo', public_reply: 'Sent!', dm_text: 'ഏത് വേണം? see https://secret.test/x', button_label: 'iPhone', delivery_text: 'Here', require_follow: false, follow_text: null, ask_email: true, email_text: null, collect: [{ kind: 'phone' as const, label: '', text: 'Number? www.secret.test' }, { kind: 'other' as const, label: 'City', text: '' }], on_comment: true, on_story: true, on_dm: false, once_a_day: true,
  choices: [{ title: 'iPhone', text: 'iOS www.secret.test', url: 'https://secret.test/ios', words: 'ios' }, { title: 'Android', text: '', url: 'https://secret.test/a', words: '' }] }

test('a recipe comes back the same, without any link', () => {
  const back = fromRecipe(`Try mine: ${toRecipe(r, 'buildwithfavas')} !`)!
  expect(JSON.stringify(back)).not.toContain('secret')
  expect(back).toMatchObject({ by: 'buildwithfavas', keyword: 'lelvo', dm_text: 'ഏത് വേണം? see …', collect: [{ kind: 'phone', label: '', text: 'Number? …' }, { kind: 'other', label: 'City', text: '' }], on_story: true })
  expect(back.choices).toEqual([{ title: 'iPhone', text: 'iOS …', url: '', words: 'ios' }, { title: 'Android', text: '', url: '', words: '' }])
})
test('junk and hostile recipes are refused or cut to size', () => {
  expect(fromRecipe('hello')).toBeNull()
  expect(fromRecipe('BWFDM1.aaaaaaaaaaaaaaaa')).toBeNull()
  const bad = `BWFDM1.${Buffer.from(JSON.stringify({ dm_text: 'x'.repeat(5000), by: '<b>me', choices: [{ title: 'y'.repeat(99) }, { title: 7 }, null, { title: 'z' }], keyword: ['no'] })).toString('base64url')}`
  const back = fromRecipe(bad)!
  expect(back.dm_text).toHaveLength(640)
  expect(back.by).toBe('bme')
  expect(back.choices).toEqual([])
})
