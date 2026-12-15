import { createHmac, timingSafeEqual } from 'node:crypto'

// Cheap check on the header alone, before the database is asked for the secret.
export const looksSigned = (header: string | null): header is string => /^sha256=[0-9a-f]{64}$/i.test(header ?? '')

// Meta signs the raw body with the app secret. Check it before trusting anything in the request.
export function verifySignature(rawBody: string, header: string | null, appSecret: string): boolean {
  if (!appSecret || !looksSigned(header)) return false
  const expected = createHmac('sha256', appSecret).update(rawBody).digest()
  const given = Buffer.from(header.slice(7), 'hex')
  return timingSafeEqual(given, expected)
}
