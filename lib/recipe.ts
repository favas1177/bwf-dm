import { asksOf, KINDS } from '@/lib/ig/ask'
import { MAX_CHOICES } from '@/lib/ig/choices'
import { keywordsOf } from '@/lib/ig/match'
import type { Ask, Choice, Rule } from '@/lib/types'

// An automation someone else can load into their own copy. Links, posts and numbers never go in.
export type Recipe = Pick<Rule, 'keyword' | 'public_reply' | 'dm_text' | 'button_label' | 'delivery_text' | 'require_follow' | 'follow_text' | 'ask_email' | 'email_text' | 'collect' | 'on_comment' | 'on_story' | 'on_dm' | 'once_a_day'> & { choices: Choice[]; by: string }

const TAG = 'BWFDM1.'
const noLinks = (s: string | null) => s?.replace(/\b(?:https?:\/\/|www\.)\S+/gi, '…') ?? null

const toBase64 = (s: string) => btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromBase64 = (s: string) => new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)))

export function toRecipe(r: Omit<Recipe, 'by'>, by: string): string {
  return TAG + toBase64(JSON.stringify({
    by, keyword: r.keyword, public_reply: noLinks(r.public_reply), dm_text: noLinks(r.dm_text), button_label: r.button_label, delivery_text: noLinks(r.delivery_text),
    require_follow: r.require_follow, follow_text: noLinks(r.follow_text), collect: asksOf(r).map((a) => ({ kind: a.kind, label: noLinks(a.label), text: noLinks(a.text) })),
    on_comment: r.on_comment, on_story: r.on_story, on_dm: r.on_dm, once_a_day: r.once_a_day,
    choices: r.choices.map((c) => ({ title: c.title, text: noLinks(c.text), words: c.words })),
  }))
}

// Recipes from before phone numbers only know ask_email.
function readAsks(o: Record<string, unknown>): Ask[] {
  const list = Array.isArray(o.collect) ? o.collect : o.ask_email === true ? [{ kind: 'email', text: o.email_text }] : []
  const cut = (v: unknown, max: number) => (typeof v === 'string' ? noLinks(v.slice(0, max))!.trim() : '')
  return KINDS.flatMap((kind) => {
    const a = list.find((x) => x?.kind === kind), label = kind === 'other' ? cut(a?.label, 60) : ''
    return a && (kind !== 'other' || label) ? [{ kind, label, text: cut(a.text, 640) }] : []
  })
}

// Someone else wrote this, so nothing in it is trusted: every field is checked, cut to size or dropped.
export function fromRecipe(pasted: string): Recipe | null {
  const code = pasted.match(/BWFDM1\.([\w-]{10,12000})/)?.[1]
  if (!code) return null
  try {
    const o = JSON.parse(fromBase64(code)) as Record<string, unknown>
    const text = (v: unknown, max: number) => (typeof v === 'string' ? noLinks(v.slice(0, max))!.trim() : '')
    const dm_text = text(o.dm_text, 640)
    if (!dm_text) return null
    const choices = (Array.isArray(o.choices) ? o.choices : []).slice(0, MAX_CHOICES)
      .map((c) => ({ title: text(c?.title, 20), text: text(c?.text, 900), url: '', words: text(c?.words, 200) })).filter((c) => c.title)
    return {
      by: text(o.by, 30).replace(/[^\w.]/g, ''), keyword: keywordsOf(text(o.keyword, 300)).slice(0, 20).join(', '), dm_text, choices: choices.length > 1 ? choices : [],
      public_reply: text(o.public_reply, 1000) || null, button_label: text(o.button_label, 20) || null, delivery_text: text(o.delivery_text, 900) || null,
      require_follow: o.require_follow === true, follow_text: text(o.follow_text, 640) || null, ask_email: false, email_text: null, collect: readAsks(o),
      on_comment: o.on_comment !== false, on_story: o.on_story === true, on_dm: o.on_dm === true, once_a_day: o.once_a_day !== false,
    }
  } catch {
    return null
  }
}
