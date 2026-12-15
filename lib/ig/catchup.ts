import type { Rule } from '@/lib/types'
import type { IgAccount } from './graph'
import { isMe } from './handlers'
import { matchRule } from './match'

export type Found = { commentId: string; mediaId: string; text: string; username: string; fromId: string; at: string }
type Context = {
  rule: Rule
  rules: Rule[] // every active rule, sorted by priority
  account: IgAccount
  handled: Set<string> // comment IDs already dealt with
  reached: Set<string> // lowercase usernames this rule already messaged
  now?: number
}

const WINDOW = 7 * 864e5 - 30 * 60_000 // Instagram allows 7 days; stop half an hour early

// Comments this rule should have answered but didn't. Oldest first, because their time runs out first.
export function pickMissed(comments: Found[], { rule, rules, account, handled, reached, now = Date.now() }: Context): Found[] {
  const people = new Set(reached)
  return [...comments]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .filter((c) => {
      const person = (c.username || c.fromId).toLowerCase()
      if (now - Date.parse(c.at) > WINDOW || handled.has(c.commentId) || people.has(person) || isMe(c, account)) return false
      if (matchRule(c.text, c.mediaId, rules)?.id !== rule.id) return false
      people.add(person)
      return true
    })
}
