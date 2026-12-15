import 'server-only'
import { randomBytes } from 'node:crypto'
import { getConfig, isConnected, saveConfig, type Config } from '@/lib/config'
import { createGraph, type IgAccount } from '@/lib/ig/graph'
import { getState, setState, supabaseAdmin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'
import type { Facts, LastMessage } from './setup'

export async function databaseReady(): Promise<boolean> {
  if (!secretKey()) return false
  const db = supabaseAdmin()
  const checks = await Promise.all([
    db.from('ig_rules').select('track_clicks').limit(1),
    db.from('contacts').select('id').limit(1),
    db.from('links').select('code').limit(1),
    db.from('processed_events').select('event_id').limit(1),
    db.from('app_state').select('key').limit(1),
  ])
  return checks.every((c) => !c.error)
}

// Call only once the database is ready.
export async function gatherFacts(): Promise<{ facts: Facts; config: Config; lastMessage: LastMessage | null }> {
  const db = supabaseAdmin()
  let config = await getConfig(db)
  if (!config.verifyToken) {
    config = { ...config, verifyToken: randomBytes(18).toString('base64url') }
    await saveConfig({ verifyToken: config.verifyToken })
  }
  const [account, verifiedAt, lastWebhook, lastBadSignature, lastMessage] = await Promise.all([
    isConnected(config) ? createGraph(config.igToken, config.igAccountId).whoAmI() : null,
    getState<string>(db, 'webhook_verified_at'),
    getState<string>(db, 'last_webhook_at'),
    getState<string>(db, 'last_bad_signature_at'),
    getState<LastMessage>(db, 'last_message'),
  ])
  if (account?.ok) await setState(db, 'account', { id: config.igAccountId, username: account.data.username } satisfies IgAccount)
  return { config, lastMessage, facts: { account, verifiedAt, lastWebhook, lastBadSignature, legalReady: Boolean(config.ownerName && config.contactEmail) } }
}
