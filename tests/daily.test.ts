import { expect, test } from 'vitest'
import { findProblem } from '@/lib/daily'
import { csv } from '@/lib/csv'
import { isRobot } from '@/lib/robots'

const ok = { ok: true as const, data: { id: '1', username: 'fan' } }
test('daily check: quiet when all is well', () => {
  expect(findProblem(ok, 40, 2)).toBeNull()
  expect(findProblem(ok, 0, 3)).toBeNull()
})
test('daily check: reports a dead token and a bad day', () => {
  expect(findProblem({ ok: false, code: 190, message: 'x' }, 0, 0)).toContain('token')
  expect(findProblem(ok, 3, 12)).toContain('12')
})
test('daily check: a short hiccup on the way to Meta is not a problem', () => {
  expect(findProblem({ ok: false, message: 'timeout' }, 5, 0)).toBeNull()
  expect(findProblem({ ok: false, code: 2, message: 'try later' }, 5, 0)).toBeNull()
})
test('csv: quotes what needs quoting and defuses formulas', () => {
  expect(csv([['email', 'name'], ['a@b.co', 'He said "hi", ok'], ['=1+1', '+x'], [null, 'മലയാളം']])).toBe('﻿email,name\r\na@b.co,"He said ""hi"", ok"\r\n\'=1+1,\'+x\r\n,മലയാളം\r\n')
})
test('link previews are not people', () => {
  for (const ua of ['facebookexternalhit/1.1', 'meta-externalagent/1.1', 'Twitterbot/1.0', 'WhatsApp/2.23', 'curl/8', '', null]) expect(isRobot(ua)).toBe(true)
  for (const ua of ['Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Instagram 350.0', 'Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/140 Mobile Safari/537.36 Instagram 350.0']) expect(isRobot(ua)).toBe(false)
})
