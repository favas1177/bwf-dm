import type { Rule } from '@/lib/types'
import { keywordsOf } from './match'

export type Listener = Pick<Rule, 'keyword' | 'media_id' | 'on_comment' | 'on_story' | 'on_dm' | 'priority'> & Partial<Pick<Rule, 'on_instagram' | 'on_facebook' | 'next_since'>>

// The word both would answer, or null. Different priorities mean the owner already chose who goes first, and one made
// for a single post always beats one for any post.
export function clash(a: Listener, b: Listener): string | null {
  if (a.priority !== b.priority) return null
  if (!(a.on_instagram !== false && b.on_instagram !== false) && !(a.on_facebook && b.on_facebook)) return null // different apps never meet
  const waits = (a.next_since && !a.media_id) || (b.next_since && !b.media_id) // its reel doesn't exist yet, so nobody else answers there
  const comments = !waits && a.on_comment !== false && b.on_comment !== false && (a.media_id || null) === (b.media_id || null)
  if (!comments && !(a.on_story && b.on_story) && !(a.on_dm && b.on_dm)) return null
  const theirs = new Set(keywordsOf(b.keyword))
  return keywordsOf(a.keyword).find((k) => theirs.has(k)) ?? null
}
