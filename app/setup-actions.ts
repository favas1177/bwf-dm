'use server'

import { randomBytes } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { headers } from 'next/headers'
import { sendAlert } from '@/lib/alert'
import { cleanToken, getConfig, saveConfig } from '@/lib/config'
import { connect } from '@/lib/ig/connect'
import { explainGraphError } from '@/lib/ig/explain'
import { createGraph, type IgAccount } from '@/lib/ig/graph'
import { originOf } from '@/lib/origin'
import { pulseOf } from '@/lib/setup'
import { isOwner } from '@/lib/owner'
import { syncPostsIfStale } from '@/lib/posts'
import { getState, setState, supabaseAdmin } from '@/lib/supabase/admin'

export type ConnectState = { error?: string; field?: 'token' | 'secret' | 'account'; choose?: IgAccount[]; done?: boolean }
const read = (form: FormData, name: string) => cleanToken(String(form.get(name) ?? ''))

// Step 1. Checks the two pasted values with Meta, then saves them. An empty box keeps the saved value.
export async function connectInstagram(_prev: ConnectState, form: FormData): Promise<ConnectState> {
  if ((await isOwner()) !== true) return { error: 'Log in again, then retry.' }
  const saved = await getConfig()
  let accountId = read(form, 'account')

  if (!accountId) {
    const token = read(form, 'token') || saved.igToken, secret = read(form, 'secret') || saved.appSecret
    if (!token) return { field: 'token', error: 'Paste the token from your Meta app.' }
    if (!secret) return { field: 'secret', error: 'Paste the app secret from App settings → Basic.' }
    const result = await connect(token, secret)
    if (!result.ok) return { field: result.field, error: result.message }
    await saveConfig({ igToken: token, appSecret: secret, igAccountId: '' })
    if (result.accounts.length !== 1) return { choose: result.accounts }
    accountId = result.accounts[0].id
  }
  if (!/^\d+$/.test(accountId)) return { choose: [], field: 'account', error: 'The account ID is a long number.' }

  const { igToken } = await getConfig()
  const graph = createGraph(igToken, accountId)
  const me = await graph.whoAmI()
  if (!me.ok || !me.data.username) return { choose: [], field: 'account', error: me.ok ? 'That ID isn’t an Instagram account.' : explainGraphError(me.code, me.message) }

  await saveConfig({ igAccountId: accountId })
  const db = supabaseAdmin()
  await Promise.all([setState(db, 'account', { id: accountId, username: me.data.username }), setState(db, 'last_bad_signature_at', null), setState(db, 'problem', null)])
  await graph.subscribe() // asks Meta to send this account's events; the Meta switch does the same, so a failure is fine
  await syncPostsIfStale(0)
  revalidatePath('/', 'layout')
  return { done: true }
}

export type LegalState = { error?: string; done?: boolean }

export async function saveLegal(_prev: LegalState, form: FormData): Promise<LegalState> {
  if ((await isOwner()) !== true) return { error: 'Log in again, then retry.' }
  const ownerName = String(form.get('name') ?? '').trim(), contactEmail = String(form.get('email') ?? '').trim()
  if (!ownerName) return { error: 'Add your name or brand.' }
  if (!/^\S+@\S+\.\S+$/.test(contactEmail)) return { error: 'Add an email people can write to.' }
  await saveConfig({ ownerName, contactEmail })
  revalidatePath('/setup')
  return { done: true }
}

export async function turnOnEvents(): Promise<{ ok: boolean }> {
  if ((await isOwner()) !== true) return { ok: false }
  const { igToken, igAccountId } = await getConfig()
  return { ok: (await createGraph(igToken, igAccountId).subscribe()).ok }
}

// The Setup page asks this while it waits for Meta. A changed answer means: show the page again.
export async function setupPulse(): Promise<string> {
  if ((await isOwner()) !== true) return ''
  const db = supabaseAdmin()
  const [verified, webhook, bad] = await Promise.all(['webhook_verified_at', 'last_webhook_at', 'last_bad_signature_at'].map((k) => getState<string>(db, k)))
  return pulseOf(verified, webhook, bad)
}

export async function startAlerts(): Promise<string> {
  if ((await isOwner()) !== true) return ''
  const alertTopic = `bwf-dm-${randomBytes(12).toString('hex')}`
  await saveConfig({ alertTopic })
  return alertTopic
}

export async function stopAlerts() {
  if ((await isOwner()) === true) await saveConfig({ alertTopic: '' })
}

export async function testAlert(): Promise<boolean> {
  if ((await isOwner()) !== true) return false
  const { alertTopic } = await getConfig()
  return alertTopic ? sendAlert(alertTopic, 'Alerts work. You’ll only hear from me when something needs you.', originOf(await headers())) : false
}
