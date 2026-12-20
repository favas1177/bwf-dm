'use server'

import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { getConfig, saveConfig } from '@/lib/config'
import { connectPage, subscribeApp, type Page } from '@/lib/fb/connect'
import { createPage } from '@/lib/fb/page'
import type { SavedPage } from '@/lib/fb/process'
import { explainGraphError } from '@/lib/ig/explain'
import { originOf } from '@/lib/origin'
import { isOwner } from '@/lib/owner'
import { syncPostsIfStale } from '@/lib/posts'
import { gatherFacts } from '@/lib/setup-facts'
import { setState, supabaseAdmin } from '@/lib/supabase/admin'

export type PageState = { error?: string; choose?: Page[] }

// Checks the pasted token with Meta, keeps a lasting one for the Page, and asks Meta to send its comments here.
export async function connectFacebook(token: string, pageId = ''): Promise<PageState> {
  if ((await isOwner()) !== true) return { error: 'Log in again, then retry.' }
  const clean = String(token).trim().replace(/^Bearer\s+/i, '')
  if (!clean) return { error: 'Paste the token first.' }
  try {
    const db = supabaseAdmin()
    const ready = await Promise.all([db.from('ig_rules').select('on_facebook').limit(1), db.from('ig_posts').select('fb_ids').limit(1), db.from('ig_dm_log').select('network').limit(1), db.from('answers').select('network').limit(1)])
    if (ready.some((r) => r.error)) return { error: 'Your database needs a small update first. Run supabase/setup.sql again in the Supabase SQL editor, then try again.' }
    const { appSecret } = await getConfig()
    if (!appSecret) return { error: 'Connect Instagram first. Facebook uses the same Meta app.' }
    const result = await connectPage(clean, appSecret, String(pageId))
    if (!result.ok) return result.choose ? { choose: result.choose } : { error: result.message }
    const { token: fbToken, id, name, appId, canReply, expires } = result.page

    const on = await createPage(fbToken, id).subscribe()
    if (!on.ok) return { error: explainGraphError(on.code, on.message, 'Facebook') }
    await saveConfig({ fbToken, fbPageId: id })
    const { config } = await gatherFacts() // makes the verify token if there is none yet
    const told = await subscribeApp(appId, appSecret, `${originOf(await headers())}/api/webhook/facebook`, config.verifyToken)
    await Promise.all([setState(db, 'fb_page', { id, name, canReply, expires, auto: told.ok } satisfies SavedPage), setState(db, 'fb_bad_signature_at', null), setState(db, 'problem', null)])
    await syncPostsIfStale(0)
    revalidatePath('/', 'layout')
    return {}
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Something went wrong. Try again.' }
  }
}

// Stops Facebook only. Instagram, the automations and everything people gave stay.
export async function disconnectFacebook() {
  if ((await isOwner()) !== true) return
  const { fbToken, fbPageId } = await getConfig()
  if (fbToken && fbPageId) await createPage(fbToken, fbPageId).unsubscribe()
  await saveConfig({ fbToken: '', fbPageId: '' })
  const db = supabaseAdmin()
  await Promise.all(['fb_page', 'fb_last_comment_at', 'fb_verified_at', 'problem'].map((k) => setState(db, k, null)))
  revalidatePath('/', 'layout')
}
