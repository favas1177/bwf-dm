import { createCall, type GraphResult } from '@/lib/ig/call'
import type { Chat } from '@/lib/ig/graph'
import { mergePage, type PagePost } from './pair'

const FIELDS = 'feed,messages,messaging_postbacks'
// Reels, videos, photos and shared links. New cover photos and the like aren't posts anyone comments a keyword on.
const SKIP = ['cover_photo', 'profile_media']

type Raw = { id: string; message?: string; created_time?: string; permalink_url?: string; full_picture?: string; attachments?: { data?: { type?: string; description?: string; title?: string; target?: { id?: string } }[] } }

type RawReel = { id: string; description?: string; created_time?: string; permalink_url?: string; picture?: string }
const POST = 'id,message,created_time,permalink_url,full_picture,attachments{type,description,target}'
const onFacebook = (link?: string) => (link?.startsWith('/') ? `https://www.facebook.com${link}` : link ?? null)
const toReel = (v: RawReel): PagePost => ({ id: v.id, ids: [v.id], text: v.description ?? '', at: v.created_time ?? '', link: onFacebook(v.permalink_url), picture: v.picture ?? null, reel: true })

export const tail = (id: string) => id.split('_').at(-1) ?? id

export function toPagePost(p: Raw): PagePost | null {
  const a = p.attachments?.data?.[0]
  const text = p.message || a?.description || ''
  if ((!a && !text) || SKIP.includes(a?.type ?? '')) return null
  // A reel has two numbers: the post's and the video's. Events may name either.
  return { id: p.id, ids: [...new Set([tail(p.id), a?.target?.id].filter(Boolean) as string[])], text, at: p.created_time ?? '', link: p.permalink_url ?? null, picture: p.full_picture ?? null }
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
      const [posts, reels] = await Promise.all([
        call<{ data?: Raw[] }>(`${id(pageId)}/feed?fields=${POST}&limit=50`),
        call<{ data?: RawReel[] }>(`${id(pageId)}/video_reels?fields=id,description,created_time,permalink_url,picture&limit=50`),
      ])
      if (!posts.ok) return posts
      return { ok: true, data: mergePage((posts.data.data ?? []).flatMap((p) => toPagePost(p) ?? []), reels.ok ? (reels.data.data ?? []).map(toReel) : []) }
    },
    // A single post, by whichever number an event used for it.
    getPost: (postId: string) => call<{ created_time?: string }>(`${id(postId)}?fields=created_time`),
    subscribe: () => call(`${id(pageId)}/subscribed_apps`, { subscribed_fields: FIELDS }),
    unsubscribe: () => call(`${id(pageId)}/subscribed_apps`, undefined, 'DELETE'),
  }
}
