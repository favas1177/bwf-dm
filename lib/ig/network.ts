import type { Network, Rule } from '@/lib/types'

// Facebook doesn't tell apps who follows a Page, so "follow first" can't be checked there and is left out.
export const withoutFollow = (r: Rule): Rule => ({ ...r, require_follow: false })

// The automation as each app sees it, or null when it doesn't run there. Story replies are Instagram only.
export const onInstagram = (r: Rule): Rule | null => (r.on_instagram === false ? null : r)
export const onFacebook = (r: Rule): Rule | null => (r.on_facebook ? withoutFollow({ ...r, on_story: false }) : null)

// How to name someone in a list. Facebook gives a name or nothing, Instagram a username with a profile behind it.
export function personOf(p: { username?: string | null; network?: Network | null }): { name: string; link?: string } {
  if (p.network === 'facebook') return { name: p.username || 'Someone on Facebook' }
  return p.username ? { name: `@${p.username}`, link: `https://www.instagram.com/${encodeURIComponent(p.username)}/` } : { name: 'Someone' }
}
