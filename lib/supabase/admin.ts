import 'server-only'
import { createClient } from '@supabase/supabase-js'
import { secretKey, supabaseUrl } from './keys'

// Skips row-level security. Only for the webhook, post sync and setup checks, never for anything a visitor controls.
export const supabaseAdmin = () =>
  createClient(supabaseUrl, secretKey(), { auth: { persistSession: false, autoRefreshToken: false } })

export type Admin = ReturnType<typeof supabaseAdmin>

// null means "never saved". A database error throws instead: mistaking one for the other once could have
// overwritten the saved Meta keys.
export async function getState<T>(db: Admin, key: string): Promise<T | null> {
  const { data, error } = await db.from('app_state').select('value').eq('key', key).maybeSingle()
  if (error) throw new Error(`app_state: ${error.message}`)
  return (data?.value as T) ?? null
}

export async function setState(db: Admin, key: string, value: unknown) {
  const { error } = await db.from('app_state').upsert({ key, value, updated_at: new Date().toISOString() })
  if (error) throw new Error(`app_state: ${error.message}`)
}
