import 'server-only'
import { supabaseServer } from '@/lib/supabase/server'

// true: the owner. false: someone else's account. null: can't tell, the database isn't set up yet.
export async function isOwner(): Promise<boolean | null> {
  const { data, error } = await (await supabaseServer()).rpc('is_owner')
  return error ? null : data === true
}
