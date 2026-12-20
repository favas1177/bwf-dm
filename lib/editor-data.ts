import 'server-only'
import type { SavedPage } from '@/lib/fb/process'
import type { IgAccount } from '@/lib/ig/graph'
import { keepPostsFresh } from '@/lib/posts'
import { getState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import { supabaseServer } from '@/lib/supabase/server'
import type { Post, Rule } from '@/lib/types'

// What every page around the editor needs. The proxy has checked the login; row-level security checks the owner.
export async function editorData() {
  const supabase = await supabaseServer(), admin = secretKey() ? supabaseAdmin() : null
  const [{ data: rules, error }, { data: posts }, account, tester, page] = await Promise.all([
    supabase.from('ig_rules').select('*').order('active', { ascending: false }).order('id', { ascending: false }),
    supabase.from('ig_posts').select('*').order('posted_at', { ascending: false }).limit(50),
    admin && getState<IgAccount>(admin, 'account').catch(() => null),
    admin && getState<string>(admin, 'tester').catch(() => null),
    admin && getState<SavedPage>(admin, 'fb_page').catch(() => null),
  ])
  if (error) throw new Error(error.message)
  await keepPostsFresh(Boolean(posts?.length))
  // Someone who isn't the owner sees no automations, so they don't get the test account's name either.
  return {
    rules: rules as Rule[], facebook: Boolean(page),
    // Only what the picker shows: captions would make the page heavy.
    posts: ((posts as Post[] | null) ?? []).map(({ media_id, caption_preview, thumbnail_url, media_type, fb_ids }) => ({ media_id, caption_preview, thumbnail_url, media_type, fb_ids }) as Post), username: account?.username ?? '', tester: tester ?? '',
  }
}
