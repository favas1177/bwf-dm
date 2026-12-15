import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { databaseReady } from '@/lib/setup-facts'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'

// A fresh deploy has no login yet. Whoever knows the APP_PASSWORD set in Vercel claims the site, once.
const appPassword = () => process.env.APP_PASSWORD ?? ''

const unclaimed = async () => (await getState(supabaseAdmin(), 'owner')) === null

// Which screen to show. If the database doesn't answer, claimSite below explains it and checks again.
export async function canClaim(): Promise<boolean> {
  if (!appPassword() || !secretKey()) return false
  return unclaimed().catch(() => true)
}

const digest = (s: string) => createHash('sha256').update(s).digest()

export async function claimSite(email: string, password: string): Promise<{ error?: string }> {
  if (!(await canClaim())) return { error: 'This site already has an owner. Log in instead.' }
  if (!timingSafeEqual(digest(password), digest(appPassword()))) {
    await new Promise((r) => setTimeout(r, 1500)) // slows down guessing
    return { error: 'That isn’t the password. Use the APP_PASSWORD you chose when you deployed.' }
  }
  if (!(await databaseReady())) return { error: 'The database isn’t ready. In Vercel, check that Supabase is connected under Storage, then redeploy.' }
  if (!(await unclaimed())) return { error: 'This site already has an owner. Log in instead.' }
  const db = supabaseAdmin()
  let id: string | undefined
  const created = await db.auth.admin.createUser({ email, password, email_confirm: true })
  if (created.data.user) id = created.data.user.id
  else if (created.error?.code === 'email_exists') {
    // An account made earlier in Supabase: take it over.
    const { data } = await db.auth.admin.listUsers({ perPage: 1000 })
    id = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())?.id
    if (id) {
      const { error } = await db.auth.admin.updateUserById(id, { password, email_confirm: true })
      if (error) return { error: error.message }
    }
  }
  if (!id) return { error: created.error?.message ?? 'Could not create the login. Try again.' }

  const { error } = await db.from('app_state').insert({ key: 'owner', value: id }) // insert, not upsert: only the first one wins
  if (error) return { error: error.code === '23505' ? 'This site already has an owner. Log in instead.' : error.message }
  return {}
}
