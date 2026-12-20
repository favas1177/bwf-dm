export type GraphResult<T = unknown> = { ok: true; data: T } | { ok: false; code?: number; message: string }
export type Call = <T>(path: string, body?: object, method?: 'DELETE') => Promise<GraphResult<T>>

const BASE = 'https://graph.facebook.com/v27.0'

// One request to Meta's Graph API. Never throws: check `ok`.
export const createCall = (token: string, who: 'Instagram' | 'Facebook', fetchImpl: typeof fetch = fetch): Call => async <T>(path: string, body?: object, method?: 'DELETE') => {
  try {
    const res = await fetchImpl(`${BASE}/${path}`, {
      method: method ?? (body ? 'POST' : 'GET'),
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(10_000),
      cache: 'no-store',
    })
    const json = await res.json().catch(() => null)
    if (res.ok && json && !json.error) return { ok: true, data: json as T }
    return { ok: false, code: json?.error?.code, message: json?.error?.message ?? `${who} answered with status ${res.status}` }
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : `Could not reach ${who}` }
  }
}
