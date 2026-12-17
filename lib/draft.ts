import type { Recipe } from './recipe'
import { choicesOf } from './ig/choices'
import type { Choice, Rule } from './types'

// What the editor works on. One button or three, they all live in `choices`; `direct` means no button at all.
export type Draft = {
  keyword: string; media_id: string; public_reply: string; dm_text: string; choices: Choice[]; direct: boolean
  require_follow: boolean; follow_text: string; ask_email: boolean; email_text: string; track_clicks: boolean; dm_exact: boolean; once_a_day: boolean
  on_comment: boolean; on_story: boolean; on_dm: boolean; ends_at: string; ended_text: string
}

// People copy "mysite.com" without the https:// in front. That's fine.
export const withHttps = (url: string) => (/^[^\s:/]+\.[^\s]+$/.test(url.trim()) ? `https://${url.trim()}` : url.trim())

export const START = ['choose', 'link', 'email', 'follow'] as const
export type Start = (typeof START)[number]

const button = (title: string, text = '', url = '', words = ''): Choice => ({ title, text, url, words })

export function newDraft(start: Start, media = ''): Draft {
  return {
    keyword: '', media_id: media, public_reply: 'Sent it to your DMs 📩\nCheck your DMs 👀\nIt’s in your inbox ✅',
    dm_text: start === 'choose' ? 'Hey! Which one do you need?' : 'Hey! Want the link from the reel?',
    choices: start === 'choose' ? [button('iPhone', 'Here you go 👇'), button('Android', 'Here you go 👇')] : [button('Send it to me', 'Here you go 👇')],
    direct: false, require_follow: start === 'follow', follow_text: '', ask_email: start === 'email', email_text: '', track_clicks: true, dm_exact: true, once_a_day: true,
    on_comment: true, on_story: false, on_dm: false, ends_at: '', ended_text: '',
  }
}

export function fromRule(r: Rule): Draft {
  const several = choicesOf(r)
  return {
    keyword: r.keyword, media_id: r.media_id ?? '', public_reply: r.public_reply ?? '', dm_text: r.dm_text,
    choices: several.length ? several : [button(r.button_label ?? '', r.delivery_text ?? '', r.delivery_url ?? '')], direct: !several.length && !r.button_label,
    require_follow: r.require_follow, follow_text: r.follow_text ?? '', ask_email: r.ask_email, email_text: r.email_text ?? '', track_clicks: r.track_clicks === true,
    dm_exact: r.on_dm ? r.dm_exact === true : true, // the safe choice whenever DMs get switched on
    once_a_day: r.once_a_day === true, on_comment: r.on_comment !== false, on_story: r.on_story, on_dm: r.on_dm, ends_at: r.ends_at ?? '', ended_text: r.ended_text ?? '',
  }
}

export function fromRecipeDraft(r: Recipe): Draft {
  return {
    ...newDraft('link'), keyword: r.keyword, public_reply: r.public_reply ?? '', dm_text: r.dm_text,
    choices: r.choices.length ? r.choices : [button(r.button_label ?? '', r.delivery_text ?? '')], direct: !r.choices.length && !r.button_label,
    require_follow: r.require_follow, follow_text: r.follow_text ?? '', ask_email: r.ask_email, email_text: r.email_text ?? '',
    once_a_day: r.once_a_day, on_comment: r.on_comment, on_story: r.on_story, on_dm: r.on_dm,
  }
}

export function toForm(d: Draft, id: number | undefined, go: 'live' | 'test' | 'save', wins = ''): FormData {
  const f = new FormData(), choices = (d.direct ? d.choices.slice(0, 1) : d.choices).map((c) => ({ ...c, url: withHttps(c.url) }))
  for (const [k, v] of Object.entries({ ...d, choices: JSON.stringify(choices), id: id ?? '', go, wins })) {
    if (typeof v === 'boolean') { if (v) f.set(k, 'on') } else f.set(k, String(v))
  }
  return f
}
