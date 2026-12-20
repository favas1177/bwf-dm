// One button of an automation that asks people to choose.
export type Choice = { title: string; text: string; url: string; words: string } // words: what people may type instead of tapping

// Something people give before they get the link. label: what "other" is, like City. text: the question, empty for the usual one.
export type Ask = { kind: 'email' | 'phone' | 'other'; label: string; text: string }

export type Network = 'instagram' | 'facebook'

export type Rule = {
  id: number
  keyword: string
  media_id: string | null
  next_since: string | null // waits for the first reel posted after this, then that becomes media_id
  public_reply: string | null
  dm_text: string
  button_label: string | null
  delivery_text: string | null
  delivery_url: string | null
  require_follow: boolean
  follow_text: string | null
  active: boolean
  priority: number
  on_comment: boolean
  on_dm: boolean
  on_story: boolean
  ask_email: boolean
  email_text: string | null
  track_clicks: boolean
  dm_exact: boolean
  once_a_day: boolean
  collect: Ask[]
  choices: Choice[] // two or three buttons, each with its own link. Empty: the single button above
  ends_at: string | null
  ended_text: string | null // what people get after the end date. Empty: nothing
  on_instagram: boolean
  on_facebook: boolean // on the connected Facebook Page too
  testing: boolean // while not active: only the owner's test account gets an answer
  created_at: string
  updated_at: string
}

export type Post = {
  media_id: string
  caption: string | null
  caption_preview: string | null
  link: string | null
  thumbnail_url: string | null
  media_type: string | null // FACEBOOK: it's only on the Page
  fb_ids?: string[] | null // the same reel's numbers on Facebook
  posted_at: string | null
}

export type LogRow = {
  id: number
  created_at: string
  event: 'comment_dm' | 'keyword_dm' | 'file_delivered' | 'link_click' | 'follow_gate' | 'email_ask' | 'email_saved' | 'ask' | 'answer' | 'repeat' | 'choice' | 'ended' | 'test' | 'error' | string
  status: string
  ig_user_id: string | null
  username: string | null
  comment_id: string | null
  media_id: string | null
  keyword: string | null
  rule_id: number | null
  detail: string | null
  network?: Network | null // empty: Instagram
}

export type Answer = { id: number; kind: Ask['kind']; label: string; value: string; username: string | null; keyword: string | null; rule_id: number | null; media_id: string | null; created_at: string; network?: Network | null }

// One line of dm_stats(): how often something happened, per rule and post.
export type Stat = { event: LogRow['event']; rule_id: number | null; media_id: string | null; total: number }
export const isDm = (event: string) => event === 'comment_dm' || event === 'keyword_dm'
export const count = (stats: Stat[], match: (s: Stat) => boolean) => stats.reduce((n, s) => (match(s) ? n + Number(s.total) : n), 0)

export function timeAgo(iso: string) {
  const s = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000))
  if (s < 60) return `${s}s ago`
  const m = Math.round(s / 60)
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  const d = Math.round(h / 24)
  return d === 1 ? 'yesterday' : `${d} days ago`
}
