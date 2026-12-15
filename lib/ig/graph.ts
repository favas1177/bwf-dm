// Thin client for the Instagram parts of Meta's Graph API. Calls never throw: check `ok`.
const BASE = 'https://graph.facebook.com/v27.0'
const MEDIA = 'id,caption,permalink,timestamp,media_product_type,media_type,thumbnail_url,media_url'
const FIELDS = 'comments,messages,messaging_postbacks'

export type GraphResult<T = unknown> = { ok: true; data: T } | { ok: false; code?: number; message: string }
export type IgMedia = { id: string; caption?: string; permalink?: string; timestamp?: string; media_product_type?: string; media_type?: string; thumbnail_url?: string; media_url?: string }
export type IgComment = { id: string; text?: string; timestamp?: string; username?: string; from?: { id?: string; username?: string } }
export type IgAccount = { id: string; username: string }
export type Graph = ReturnType<typeof createGraph>

export function createGraph(token: string, accountId: string, fetchImpl: typeof fetch = fetch) {
  async function call<T>(path: string, body?: object): Promise<GraphResult<T>> {
    try {
      const res = await fetchImpl(`${BASE}/${path}`, {
        method: body ? 'POST' : 'GET',
        headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(10_000),
        cache: 'no-store',
      })
      const json = await res.json().catch(() => null)
      if (res.ok && json && !json.error) return { ok: true, data: json as T }
      return { ok: false, code: json?.error?.code, message: json?.error?.message ?? `Instagram answered with status ${res.status}` }
    } catch (e) {
      return { ok: false, message: e instanceof Error ? e.message : 'Could not reach Instagram' }
    }
  }
  const id = encodeURIComponent

  return {
    privateReply: (commentId: string, message: object) => call(`${id(accountId)}/messages`, { recipient: { comment_id: commentId }, message }),
    sendDm: (igsid: string, message: object) => call(`${id(accountId)}/messages`, { recipient: { id: igsid }, message }),
    publicReply: (commentId: string, text: string) => call(`${id(commentId)}/replies`, { message: text }),
    async profile(igsid: string): Promise<GraphResult<{ username?: string; follows: boolean }>> {
      type Profile = { username?: string; is_user_follow_business?: boolean }
      let r = await call<Profile>(`${id(igsid)}?fields=username,is_user_follow_business`)
      // The name is a nicety, the follow check is not: ask again without it.
      if (!r.ok) r = await call<Profile>(`${id(igsid)}?fields=is_user_follow_business`)
      return r.ok ? { ok: true, data: { username: r.data.username, follows: r.data.is_user_follow_business === true } } : r
    },
    getMedia: (mediaId: string) => call<IgMedia>(`${id(mediaId)}?fields=${MEDIA}`),
    async listMedia(limit: number): Promise<GraphResult<IgMedia[]>> {
      const r = await call<{ data?: IgMedia[] }>(`${id(accountId)}/media?fields=${MEDIA}&limit=${limit}`)
      return r.ok ? { ok: true, data: r.data.data ?? [] } : r
    },
    whoAmI: () => call<IgAccount>(`${id(accountId)}?fields=id,username`),
    // Newest first, 50 at a time. `after` continues where the last page stopped.
    async listComments(mediaId: string, after?: string): Promise<GraphResult<{ comments: IgComment[]; after?: string }>> {
      const r = await call<{ data?: IgComment[]; paging?: { cursors?: { after?: string }; next?: string } }>(
        `${id(mediaId)}/comments?fields=id,text,timestamp,username,from&limit=50${after ? `&after=${id(after)}` : ''}`)
      return r.ok ? { ok: true, data: { comments: r.data.data ?? [], after: r.data.paging?.next ? r.data.paging.cursors?.after : undefined } } : r
    },
    get: <T>(path: string) => call<T>(path),
    subscribe: () => call(`${id(accountId)}/subscribed_apps`, { subscribed_fields: FIELDS }),
  }
}
