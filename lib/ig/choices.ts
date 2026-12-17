import type { Choice, Rule } from '@/lib/types'
import { contains, keywordsOf } from './match'

export const MAX_CHOICES = 3 // Instagram's limit for buttons in one message

// A database from before this existed has no such column, so the value can be missing.
export const choicesOf = (r: Pick<Rule, 'choices'>): Choice[] => (Array.isArray(r.choices) ? r.choices : [])

// What a tap on one of the buttons sends. A button that was removed since falls back to the first.
export function forChoice(r: Rule, index: number | undefined): Rule {
  const all = choicesOf(r), c = all[index ?? 0] ?? all[0]
  return c ? { ...r, delivery_text: c.text || null, delivery_url: c.url } : r
}

// "android pls" means the Android button. Long messages are conversation, so those are left alone.
export function whichChoice(text: string, choices: Choice[]): number {
  if (text.trim().split(/\s+/).length > 5) return -1
  return choices.findIndex((c) => [c.title, ...keywordsOf(c.words ?? '')].some((w) => contains(text, w)))
}

export const hasEnded = (r: Pick<Rule, 'ends_at'>, now = Date.now()) => Boolean(r.ends_at) && Date.parse(r.ends_at!) <= now

// Automations past their end date only listen when they still have something to say.
export const listening = (rules: Rule[], now = Date.now()) => rules.filter((r) => !hasEnded(r, now) || r.ended_text)
