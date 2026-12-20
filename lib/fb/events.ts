import { normalizeEvents, type CommentEvent, type IgEvent } from '@/lib/ig/normalize'
import { tail } from './page'

// Meta also reports likes, shares and new posts here. Only new comments matter, plus Messenger taps and messages.
export type PageEvent = Exclude<IgEvent, CommentEvent> | (CommentEvent & { postIds: string[] })

/* eslint-disable @typescript-eslint/no-explicit-any */
const list = (x: unknown): any[] => (Array.isArray(x) ? x.filter(Boolean) : [])
const str = (x: unknown) => (x == null ? '' : String(x))

export function pageEvents(body: unknown): PageEvent[] {
  if ((body as any)?.object !== 'page') return []
  const comments = list((body as any).entry).flatMap((entry) => list(entry.changes)).flatMap(({ field, value: v }): PageEvent[] => {
    if (field !== 'feed' || v?.item !== 'comment' || v.verb !== 'add' || !v.comment_id) return []
    const commentId = str(v.comment_id), postId = str(v.post_id)
    // The comment's own number starts with the post it's on, sometimes under the video's number.
    const postIds = [...new Set([tail(postId), commentId.includes('_') ? commentId.split('_')[0] : ''].filter(Boolean))]
    return [{ kind: 'comment', commentId, mediaId: postId, postIds, text: str(v.message), fromId: str(v.from?.id), username: str(v.from?.name) }]
  })
  return [...comments, ...normalizeEvents(body).filter((e) => e.kind !== 'comment')]
}
