export type CommentEvent = { kind: 'comment'; commentId: string; mediaId: string; text: string; fromId: string; username: string }
export type PostbackEvent = { kind: 'postback'; senderId: string; payload: string; mid: string | null }
export type MessageEvent = { kind: 'message'; senderId: string; text: string; mid: string; on: 'dm' | 'story' }
export type IgEvent = CommentEvent | PostbackEvent | MessageEvent

/* eslint-disable @typescript-eslint/no-explicit-any */
const list = (x: unknown): any[] => (Array.isArray(x) ? x.filter(Boolean) : [])
const str = (x: unknown) => (x == null ? '' : String(x))

// Flattens Meta's webhook body into comments, button taps and messages. Everything else is ignored.
export function normalizeEvents(body: unknown): IgEvent[] {
  const out: IgEvent[] = []
  for (const entry of list((body as any)?.entry)) {
    for (const change of list(entry.changes)) {
      const v = change.value
      if (change.field !== 'comments' || !v?.id) continue
      out.push({ kind: 'comment', commentId: str(v.id), mediaId: str(v.media?.id), text: str(v.text), fromId: str(v.from?.id), username: str(v.from?.username) })
    }
    for (const m of list(entry.messaging)) {
      if (m.message?.is_echo || m.message?.is_deleted || !m.sender?.id) continue
      const payload = m.postback?.payload ?? m.message?.quick_reply?.payload
      if (payload) {
        out.push({ kind: 'postback', senderId: str(m.sender.id), payload: str(payload), mid: m.postback?.mid ?? m.message?.mid ?? null })
      } else if (m.message?.mid && m.message.text) {
        out.push({ kind: 'message', senderId: str(m.sender.id), text: str(m.message.text), mid: str(m.message.mid), on: m.message.reply_to?.story ? 'story' : 'dm' })
      }
    }
  }
  return out
}

// A reaction, sticker or photo has no words, so no keyword can match. Says where it came from, for the Setup page.
export function wordless(body: unknown): 'dm' | 'story' | null {
  for (const entry of list((body as any)?.entry)) {
    for (const { message } of list(entry.messaging)) {
      if (message?.mid && !message.text && !message.quick_reply && !message.is_echo && !message.is_deleted) return message.reply_to?.story ? 'story' : 'dm'
    }
  }
  return null
}
