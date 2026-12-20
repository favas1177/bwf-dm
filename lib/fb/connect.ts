import { createHmac } from 'node:crypto'
import { createCall, type Call } from '@/lib/ig/call'
import { explainGraphError } from '@/lib/ig/explain'

export type Page = { id: string; name: string }
export type Connected = Page & { token: string; appId: string; canReply: boolean; expires: number } // expires: 0 is never
type Result = { ok: true; page: Connected } | { ok: false; message: string; choose?: Page[] }

export const NEEDED = ['pages_show_list', 'pages_messaging', 'pages_read_engagement', 'pages_read_user_content', 'pages_manage_metadata', 'pages_manage_engagement', 'business_management'] as const
const REPLY = 'pages_manage_engagement' // only for the public reply: everything else works without it
const no = (message: string, choose?: Page[]): Result => ({ ok: false, message, choose })

// Takes the short token from Meta's Graph API Explorer, or a system-user one, and returns a lasting token for one Page.
export async function connectPage(token: string, secret: string, pageId = '', fetchImpl?: typeof fetch): Promise<Result> {
  const user = createCall(token, 'Facebook', fetchImpl)
  const me = await user<{ id?: string }>('me?fields=id')
  if (!me.ok) return no(explainGraphError(me.code, me.message, 'Facebook'))
  // Comments are signed with the app's secret, so the token has to come from that same app.
  const proven = await user(`me?fields=id&appsecret_proof=${createHmac('sha256', secret).update(token).digest('hex')}`)
  if (!proven.ok) return no(proven.message.includes('appsecret_proof') ? 'This token was made with a different Meta app. Under “Meta App”, choose the one you use for Instagram, then make the token again.' : explainGraphError(proven.code, proven.message, 'Facebook'))

  const perms = await user<{ data?: { permission: string; status: string }[] }>('me/permissions')
  const granted = perms.ok ? (perms.data.data ?? []).filter((p) => p.status === 'granted').map((p) => p.permission) : null
  const missing = granted ? NEEDED.filter((p) => p !== REPLY && !granted.includes(p)) : []
  if (missing.length) return no(`The token is missing: ${missing.join(', ')}. Add ${missing.length === 1 ? 'it' : 'them'} and make the token again.`)

  const app = await user<{ id?: string }>('app?fields=id')
  if (!app.ok || !app.data.id) return no(app.ok ? 'Facebook didn’t say which app this token is from. Make a new one and try again.' : explainGraphError(app.code, app.message, 'Facebook'))
  const appId = app.data.id

  // The Explorer's token dies within hours. A Page token made from the long one lasts.
  const long = await user<{ access_token?: string }>(`oauth/access_token?${new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: appId, client_secret: secret, fb_exchange_token: token })}`)
  const lasting = long.ok && long.data.access_token ? createCall(long.data.access_token, 'Facebook', fetchImpl) : user

  const pages = await findPages(lasting)
  if (!pages.length) return no('No Page came with this token. Make it again, and tick your Page when Facebook asks.')
  const page = pageId ? pages.find((p) => p.id === pageId) : pages.length === 1 ? pages[0] : undefined
  if (!page) return no('', pages.map(({ id, name }) => ({ id, name })))

  const about = await createCall(`${appId}|${secret}`, 'Facebook', fetchImpl)<{ data?: { expires_at?: number } }>(`debug_token?input_token=${encodeURIComponent(page.access_token)}`)
  const expires = (about.ok && about.data.data?.expires_at) || 0
  if (expires && expires * 1000 < Date.now() + 864e5) return no('Facebook only gave a token that stops today. Make a new one and try again.')
  return { ok: true, page: { id: page.id, name: page.name, token: page.access_token, appId, canReply: !granted || granted.includes(REPLY), expires } }
}

type Found = Page & { access_token: string }

// Pages inside a business portfolio can be missing from the normal list, so those are looked up there.
async function findPages(call: Call): Promise<Found[]> {
  const pages = new Map<string, Found>()
  const read = async (path: string) => {
    const r = await call<{ data?: Partial<Found>[] }>(`${path}?fields=id,name,access_token&limit=100`)
    for (const p of r.ok ? r.data.data ?? [] : []) if (p.id && p.access_token) pages.set(p.id, { id: p.id, name: p.name ?? 'Your Page', access_token: p.access_token })
  }
  await read('me/accounts')
  if (pages.size) return [...pages.values()]
  const businesses = await call<{ data?: { id: string }[] }>('me/businesses?fields=id')
  for (const b of businesses.ok ? (businesses.data.data ?? []).slice(0, 10) : []) await Promise.all([read(`${b.id}/owned_pages`), read(`${b.id}/client_pages`)])
  return [...pages.values()]
}

// Tells Meta where to send Page events. Meta checks the address at once, so it has to be a public one.
export const subscribeApp = (appId: string, secret: string, callback_url: string, verify_token: string, fetchImpl?: typeof fetch) =>
  createCall(`${appId}|${secret}`, 'Facebook', fetchImpl)(`${appId}/subscriptions`, { object: 'page', callback_url, verify_token, fields: 'feed,messages,messaging_postbacks' })
