import { askName } from './ig/ask'
import type { Rule } from './types'

// Instagram refuses messages over these sizes, so it's better to hear it while typing than from a failed DM.
const WITH_BUTTON = 640 // characters
const PLAIN = 1000 // bytes: most Malayalam letters take 3, an emoji 4

const bytes = (...parts: (string | null)[]) => new TextEncoder().encode(parts.filter(Boolean).join('\n\n')).length
const PLAIN_HINT = `Instagram allows ${PLAIN} bytes per message. English letters count as 1, Malayalam letters as 3.`

type Texts = Pick<Rule, 'dm_text' | 'button_label' | 'delivery_text' | 'delivery_url' | 'follow_text' | 'email_text' | 'track_clicks'> & Partial<Pick<Rule, 'choices' | 'ended_text' | 'collect'>>

export function tooLong(r: Texts): string | null {
  if (bytes(r.ended_text ?? null) > PLAIN) return `The message for after the end date is too long. ${PLAIN_HINT}`
  if (!r.button_label) return bytes(r.dm_text, r.delivery_url) > PLAIN ? `The DM and its link are too long together. ${PLAIN_HINT}` : null
  if (r.dm_text.length > WITH_BUTTON) return `Shorten the DM by ${r.dm_text.length - WITH_BUTTON} characters. With a button, Instagram allows ${WITH_BUTTON}.`
  if ((r.follow_text?.length ?? 0) > WITH_BUTTON) return `Shorten the follow message to ${WITH_BUTTON} characters.`
  if (bytes(r.email_text) > PLAIN) return `The email question is too long. ${PLAIN_HINT}`
  for (const a of r.collect ?? []) if (bytes(a.text) > PLAIN) return `The question for “${askName(a)}” is too long. ${PLAIN_HINT}`
  for (const c of r.choices ?? []) if (bytes(c.text, c.url) > PLAIN) return `The message for “${c.title}” is too long. ${PLAIN_HINT}`
  if (bytes(r.delivery_text, r.delivery_url) > PLAIN) return `The message with the link is too long. ${PLAIN_HINT}`
  return null
}
