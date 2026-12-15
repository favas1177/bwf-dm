import { createHmac } from 'node:crypto'
import { expect, test } from 'vitest'
import { looksSigned, verifySignature } from '@/lib/ig/signature'

const body = '{"text":"ലിങ്ക് \\u0d32 🔥"}'
const sign = (b: string, secret = 's3cret') => 'sha256=' + createHmac('sha256', secret).update(b).digest('hex')

test('accepts the exact body', () => expect(verifySignature(body, sign(body), 's3cret')).toBe(true))
test('rejects a changed body', () => expect(verifySignature(body + ' ', sign(body), 's3cret')).toBe(false))
test('rejects another secret', () => expect(verifySignature(body, sign(body, 'other'), 's3cret')).toBe(false))
test.each([null, '', 'sha256=', 'sha256=abcd', sign(body).slice(7), sign(body) + '00', 'sha256=' + 'é'.repeat(64)])('rejects header %j', (h) =>
  expect(verifySignature(body, h, 's3cret')).toBe(false))
test('rejects everything when the secret is empty', () => expect(verifySignature(body, sign(body, ''), '')).toBe(false))
test('obvious junk is turned away before any work is done', () => {
  expect(looksSigned(sign(body))).toBe(true)
  for (const h of [null, '', 'sha256=', 'sha256=zz', 'x' + sign(body), sign(body) + '0']) expect(looksSigned(h)).toBe(false)
})
