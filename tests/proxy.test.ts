import { NextRequest } from 'next/server'
import { beforeEach, expect, test, vi } from 'vitest'

let claims: object | null = null
let refreshed = false
type Opts = { cookieOptions?: object; cookies: { setAll: (l: object[]) => void } }
let options: Opts
vi.mock('@supabase/ssr', () => ({ createServerClient: (_u: string, _k: string, o: Opts) => {
  options = o
  return { auth: { getClaims: async () => { if (refreshed) o.cookies.setAll([{ name: 'sb', value: 'new', options: { path: '/' } }]); return { data: claims && { claims } } } } }
} }))
const { proxy, config } = await import('@/proxy')
const go = (path: string) => proxy(new NextRequest('https://my.site' + path))
const covered = (path: string) => new RegExp('^' + config.matcher[0] + '$').test(path)

beforeEach(() => { claims = null; refreshed = false })

test('no address slips past the login check', () => {
  for (const p of ['/', '/rules/x.png', '/rules/1', '/people/csv', '/a.webp', '/setup.jpg', '/favicon.svg/x']) expect(covered(p), p).toBe(true)
  for (const p of ['/_next/static/a.js', '/favicon.svg']) expect(covered(p), p).toBe(false)
})
test('logged out: private pages go to login, public ones stay open', async () => {
  for (const p of ['/', '/rules/x.png', '/people/csv', '/setup', '/loginx', '/go', '/icons/other.png']) expect((await go(p)).headers.get('location'), p).toBe('https://my.site/login')
  for (const p of ['/manifest.webmanifest', '/icons/192.png', '/login', '/welcome', '/privacy', '/data-deletion', '/api/webhook', '/api/webhook/facebook', '/api/daily', '/go/abc']) expect((await go(p)).headers.get('location'), p).toBeNull()
})
test('a refreshed session survives a redirect', async () => {
  claims = { sub: '1' }; refreshed = true
  const r = await go('/login')
  expect(r.headers.get('location')).toBe('https://my.site/')
  expect(r.cookies.get('sb')?.value).toBe('new')
})
test('scripts on the page cannot read the session', async () => {
  await go('/')
  expect(options.cookieOptions).toMatchObject({ httpOnly: true, sameSite: 'lax' })
})
