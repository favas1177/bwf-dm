import 'server-only'
import { getConfig, isConnected, type Config } from '@/lib/config'
import { getState, setState, supabaseAdmin, type Admin } from '@/lib/supabase/admin'
import { supabaseDb } from './db'
import { createGraph, type Graph, type IgAccount } from './graph'
import type { Deps } from './handlers'

// The username is needed to skip our own comments. It's looked up once, then remembered.
async function getAccount(db: Admin, graph: Graph, id: string): Promise<IgAccount> {
  const saved = await getState<IgAccount>(db, 'account')
  if (saved?.id === id && saved.username) return saved
  const me = await graph.whoAmI()
  if (!me.ok) return { id, username: '' }
  const account = { id, username: me.data.username }
  await setState(db, 'account', account)
  return account
}

// Everything the Instagram code needs, or null until Instagram is connected.
export async function getRuntime(origin: string, known?: Config): Promise<(Deps & { admin: Admin; graph: Graph }) | null> {
  const admin = supabaseAdmin()
  const config = known ?? (await getConfig(admin))
  if (!isConnected(config)) return null
  const graph = createGraph(config.igToken, config.igAccountId)
  const [account, tester] = await Promise.all([getAccount(admin, graph, config.igAccountId), getState<string>(admin, 'tester')])
  return { admin, origin, graph, db: supabaseDb(admin), account, tester: tester ?? '' }
}
