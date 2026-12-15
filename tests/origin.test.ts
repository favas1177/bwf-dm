import { afterEach, expect, it, vi } from 'vitest'
import { originOf } from '@/lib/origin'

const at = (host: string) => new Headers({ 'x-forwarded-host': host, 'x-forwarded-proto': 'https' })

afterEach(() => vi.unstubAllEnvs())

it('gives the public address when opened on a private Vercel one', () => {
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'my-dm.vercel.app')
  expect(originOf(at('my-dm-git-main-me.vercel.app'))).toBe('https://my-dm.vercel.app')
})

it('keeps a custom domain as it is', () => {
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'my-dm.vercel.app')
  expect(originOf(at('dm.example.com'))).toBe('https://dm.example.com')
})

it('works without Vercel', () => {
  vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '')
  expect(originOf(at('my-dm.vercel.app'))).toBe('https://my-dm.vercel.app')
  expect(originOf(new Headers({ host: 'localhost:3000' }))).toBe('http://localhost:3000')
})
