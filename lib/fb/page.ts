import { createCall, type GraphResult } from '@/lib/ig/call'
import type { Chat } from '@/lib/ig/graph'
import type { PagePost } from './pair'

const FIELDS = 'feed,messages,messaging_postbacks'
// Reels, videos, photos and shared links. New cover photos and the like aren't posts anyone comments a keyword on.
const SKIP = ['cover_photo', 'profile_media']

type Raw = { id: string; message?: string; created_time?: string; permalink_url?: string; full_picture?: string; attachments?: { data?: { type?: string; target?: { id?: string } }[] } }

export const tail = (id: string) => id.split('_').at(-1) ?? id

export function toPagePost(p: Raw): PagePost | null {
  const a = p.attachments?.data?.[0]
  if ((!a && !p.message) || SKIP.includes(a?.type ?? '')) return null
  // A reel has two numbers: the post's and the video's. Events may name either.
  return { id: p.id, ids: [...new Set([tail(p.id), a?.target?.id].filter(Boolean) as string[])], text: p.message ?? '', at: p.created_time ?? '', link: p.permalink_url ?? null, picture: p.full_picture ?? null }
}

// The Facebook Page, answering the same calls as the Instagram account, so one set of handlers serves both.
// canReply: the token may write public comments.
export function createPage(token: string, pageId: string, canReply = true, fetchImpl?: typeof fetch) {
  const call = createCall(token, 'Facebook', fetchImpl), id = encodeURIComponent
  const chat: Chat = {
    privateReply: (commentId, message) => call(`${id(pageId)}/messages`, { recipient: { comment_id: commentId }, message }),
    sendDm: (psid, message) => call(`${id(pageId)}/messages`, { recipient: { id: psid }, messaging_type: 'RESPONSE', message }),
    publicReply: async (commentId, message) => (canReply ? call(`${id(commentId)}/comments`, { message }) : { ok: true, data: null }),
    // Facebook never says who follows a Page, so nobody is held back for it.
    async profile(psid) {
      const r = await call<{ name?: string }>(`${id(psid)}?fields=name`)
      return r.ok ? { ok: true, data: { username: r.data.name, follows: true } } : r
    },
  }
  return {
    ...chat,
    whoAmI: () => call<{ id: string; name: string }>(`${id(pageId)}?fields=id,name`),
    async listPosts(): Promise<GraphResult<PagePost[]>> {
      const r = await call<{ data?: Raw[] }>(`${id(pageId)}/feed?fields=id,message,created_time,permalink_url,full_picture,attachments{type,target}&limit=50`)
      return r.ok ? { ok: true, data: (r.data.data ?? []).flatMap((p) => toPagePost(p) ?? []) } : r
    },
    subscribe: () => call(`${id(pageId)}/subscribed_apps`, { subscribed_fields: FIELDS }),
    unsubscribe: () => call(`${id(pageId)}/subscribed_apps`, undefined, 'DELETE'),
  }
}
