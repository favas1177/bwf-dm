import { expect, test, vi } from 'vitest'
vi.stubEnv('SUPABASE_SECRET_KEY', 'k')
const store: Record<string, unknown> = {}
let broken = false
vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({ from: () => ({
  select: () => ({ eq: (_: string, k: string) => ({ maybeSingle: async () => (broken ? { data: null, error: { message: 'timeout' } } : { data: k in store ? { value: store[k] } : null, error: null }) }) }),
  upsert: async (r: { key: string; value: unknown }) => { store[r.key] = r.value; return { error: null } },
}) }) }))
test('a database hiccup while saving must not wipe the saved keys', async () => {
  const { getConfig, saveConfig } = await import('@/lib/config')
  await saveConfig({ igToken: 'tok', appSecret: 'sec' })
  broken = true
  await saveConfig({ verifyToken: 'v' }).catch(() => {})
  broken = false
  expect(await getConfig()).toMatchObject({ igToken: 'tok', appSecret: 'sec' })
})
