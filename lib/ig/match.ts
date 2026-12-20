import type { Rule } from '@/lib/types'

// How a keyword is stored: lowercase, no #, single spaces.
export const normalizeKeyword = (raw: string) => raw.toLowerCase().replace(/#/g, '').replace(/\s+/g, ' ').trim()

// An automation can have several keywords, with commas between them.
export const keywordsOf = (keyword: string) => keyword.split(/[,،\n]/).map(normalizeKeyword).filter(Boolean)
export const normalizeKeywords = (raw: string) => [...new Set(keywordsOf(raw))].join(', ')

// Short enough for a list: "build and 2 more".
export function titleOf(keyword: string): string {
  const all = keywordsOf(keyword)
  return all.length > 1 ? `${all[0]} and ${all.length - 1} more` : keyword
}

// Letters, numbers and the marks that belong to them (Malayalam and Hindi vowel signs, joiners). The rest separates words.
const words = (s: string) => s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\p{M}‌‍]+/gu, ' ').trim()

export function contains(text: string, keyword: string) {
  const kw = words(keyword)
  if (kw) return ` ${words(text)} `.includes(` ${kw} `)
  const symbol = normalizeKeyword(keyword) // an emoji, for example
  return symbol !== '' && text.includes(symbol)
}

// The keyword and nothing else. Punctuation, # and emoji around it are fine.
function isOnly(text: string, keyword: string) {
  const kw = words(keyword)
  return kw ? words(text) === kw : text.trim() === normalizeKeyword(keyword)
}

export type Where = 'comment' | 'dm' | 'story'
const listens = (r: Rule, on: Where) => (on === 'comment' ? r.on_comment !== false : on === 'dm' ? r.on_dm === true : r.on_story === true)

// `rules` come sorted by priority, so the first match wins. The chosen post only matters for comments.
export function matchRule(text: string, mediaId: string | null, rules: Rule[], on: Where = 'comment'): Rule | null {
  return rules.find((r) => listens(r, on) && (on !== 'comment' || (r.media_id ? r.media_id === mediaId : !r.next_since)) && keywordsOf(r.keyword).some((k) => (on === 'dm' && r.dm_exact ? isOnly : contains)(text, k))) ?? null
}

// Who answers when several automations fit: the lower number, then the one made for that post, then the older one.
export const inOrder = (rules: Rule[]) =>
  [...rules].sort((a, b) => a.priority - b.priority || Number(!a.media_id) - Number(!b.media_id) || a.id - b.id)

// Which of an automation's keywords someone used. Without a match, such as after a button tap: the first one.
export function whichKeyword(text: string, keyword: string): string {
  const all = keywordsOf(keyword)
  return all.find((k) => contains(text, k)) ?? all[0] ?? keyword
}
