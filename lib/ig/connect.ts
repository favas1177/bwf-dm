import { createHmac } from 'node:crypto'
import { explainGraphError } from './explain'
import { createGraph, type IgAccount } from './graph'

type Result = { ok: true; accounts: IgAccount[] } | { ok: false; field: 'token' | 'secret'; message: string }
const ME = 'me?fields=id' // not username: Meta refuses that for system-user tokens

// Checks a pasted token and app secret together, then finds the Instagram account they belong to.
export async function connect(token: string, secret: string, fetchImpl?: typeof fetch): Promise<Result> {
  const graph = createGraph(token, '', fetchImpl)
  const me = await graph.get<{ id?: string }>(ME)
  if (!me.ok) return { ok: false, field: 'token', message: explainGraphError(me.code, me.message) }

  // Meta only accepts this proof when the secret belongs to the app that made the token.
  const proof = createHmac('sha256', secret).update(token).digest('hex')
  const proven = await graph.get(`${ME}&appsecret_proof=${proof}`)
  if (!proven.ok) {
    return proven.message.includes('appsecret_proof')
      ? { ok: false, field: 'secret', message: 'This app secret doesn’t belong to the app that made the token. Copy it again from App settings → Basic.' }
      : { ok: false, field: 'token', message: explainGraphError(proven.code, proven.message) }
  }

  return { ok: true, accounts: await findAccounts(graph) }
}

// Where the account shows up depends on how the token was made, so each way is tried in turn.
async function findAccounts(graph: ReturnType<typeof createGraph>): Promise<IgAccount[]> {
  type Found = Partial<IgAccount>
  const list = async (path: string) => {
    const r = await graph.get<{ data?: Found[] }>(path)
    return r.ok ? r.data.data ?? [] : []
  }
  let found = await list('me/assigned_instagram_accounts?fields=id,username')
  if (!found.length) found = await list('me/assigned_instagram_accounts')
  if (!found.length) {
    const pages = await graph.get<{ data?: { instagram_business_account?: Found }[] }>('me/accounts?fields=instagram_business_account{id,username}')
    if (pages.ok) found = (pages.data.data ?? []).flatMap((p) => p.instagram_business_account ?? [])
  }
  if (!found.length) {
    const me = await graph.get<Found>('me?fields=id,username') // a token made for the Instagram account itself
    if (me.ok && me.data.username) found = [me.data]
  }

  const accounts: IgAccount[] = []
  for (const { id, username } of found) {
    if (!id) continue
    const name = username ?? (await graph.get<Found>(`${id}?fields=id,username`).then((r) => (r.ok ? r.data.username : undefined)))
    if (name) accounts.push({ id, username: name })
  }
  return accounts
}
