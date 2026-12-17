import type { Ask, Rule } from '@/lib/types'

export const KINDS = ['email', 'phone', 'other'] as const

// What people are asked for before they get the link, in order. Older automations only know email.
export function asksOf(r: Pick<Rule, 'collect' | 'ask_email' | 'email_text'>): Ask[] {
  if (Array.isArray(r.collect) && r.collect.length) return r.collect
  return r.ask_email ? [{ kind: 'email', label: '', text: r.email_text ?? '' }] : []
}

// How an answer is remembered, so nobody is asked twice for the same thing.
export const askKey = (a: Pick<Ask, 'kind' | 'label'>) => (a.kind === 'other' ? `other:${a.label.trim().toLowerCase()}` : a.kind)
export const askName = (a: Pick<Ask, 'kind' | 'label'>) => (a.kind === 'email' ? 'email' : a.kind === 'phone' ? 'phone number' : a.label)

export const defaultQuestion = (a: Pick<Ask, 'kind' | 'label'>) =>
  a.kind === 'email' ? 'What’s your email? Type it here and I’ll send it right away 👇'
    : a.kind === 'phone' ? 'What’s your phone number? Type it here with the country code 👇'
      : `One quick question: ${a.label.replace(/[?:\s]+$/, '')}? Type it here 👇`

// Picks the email out of whatever someone typed: "sure, it's me@example.com!"
export function findEmail(text: string): string | null {
  const m = text.match(/[\w.+-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?![\w@-])/i)
  return m && m[0].length <= 254 ? m[0].toLowerCase() : null
}

// "it's +91 98765-43210" becomes +919876543210. Real numbers have 7 to 15 digits.
export function findPhone(text: string): string | null {
  const plain = text.normalize('NFKC').replace(/[\u0966-\u096F\u0D66-\u0D6F]/g, (d) => String((d.charCodeAt(0) - 0x0966) % 16)) // Hindi and Malayalam digits
  for (const m of plain.match(/\+?\d[\d\s().-]{5,24}\d/g) ?? []) {
    const digits = m.replace(/\D/g, '')
    if (digits.length >= 7 && digits.length <= 15) return (m.startsWith('+') ? '+' : digits.startsWith('00') ? '+' : '') + (digits.startsWith('00') ? digits.slice(2) : digits)
  }
  return null
}

// What a message means as an answer: the value, "again" when it was a failed try, or null when it's just chat.
export function readAnswer(a: Ask, text: string): { value: string } | 'again' | null {
  if (a.kind === 'email') { const value = findEmail(text); return value ? { value } : text.includes('@') ? 'again' : null }
  if (a.kind === 'phone') { const value = findPhone(text); return value ? { value } : (text.match(/\p{Nd}/gu) ?? []).length >= 4 ? 'again' : null }
  const value = text.trim().slice(0, 300)
  return value ? { value } : null
}
