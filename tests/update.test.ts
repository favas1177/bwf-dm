import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { isNewer, latestVersion, UPDATER, updateLinks, VERSION } from '@/lib/update'

test('knows a newer version from an older one', () => {
  expect(isNewer('1.10.0', '1.9.3')).toBe(true)
  for (const v of ['1.9.3', '1.9.2', '0.99.0', '', null, undefined, 'v2', '2.0.0-beta', '<b>', 5]) expect(isNewer(v, '1.9.3'), String(v)).toBe(false)
  expect(isNewer('999.0.0')).toBe(true)
  expect(isNewer(VERSION)).toBe(false)
})
test('no answer, or a strange one, is no news', async () => {
  const say = (r: () => Response) => latestVersion((async () => r()) as never)
  expect(await say(() => Response.json({ version: '3.1.0' }))).toBe('3.1.0')
  expect(await say(() => new Response('oops', { status: 500 }))).toBeNull()
  expect(await say(() => Response.json({ version: '<script>' }))).toBeNull()
  expect(await say(() => { throw new Error('offline') })).toBeNull()
})
test('links to the owner’s own copy, with the updater filled in', () => {
  const l = updateLinks('someone', 'bwf-dm', 'main')!
  const u = new URL(l.add)
  expect(u.origin + u.pathname).toBe('https://github.com/someone/bwf-dm/new/main')
  expect(u.searchParams.get('filename')).toBe('.github/workflows/update-bwf-dm.yml')
  expect(u.searchParams.get('value')).toBe(UPDATER)
  expect(l.add.length).toBeLessThan(6000)
  expect(updateLinks('', '')).toBeNull()
  expect(updateLinks('favas1177', 'bwf-dm')).toBeNull() // the original has nothing to update from
})
test('the guide shows the same updater', () => {
  expect(readFileSync('docs/setup-guide.md', 'utf8').replace(/\r/g, '')).toContain(UPDATER)
})
