import { explainGraphError } from '@/lib/ig/explain'
import type { GraphResult, IgAccount } from '@/lib/ig/graph'

export type Facts = {
  account: GraphResult<IgAccount> | null // null: nothing pasted yet
  verifiedAt: string | null // Meta checked the webhook address
  lastWebhook: string | null // an event arrived
  lastBadSignature: string | null
  legalReady: boolean // name and email for the privacy page
}
export type Step = { id: 'connect' | 'webhook' | 'live' | 'test'; state: 'done' | 'now' | 'later'; problem?: string }

// The first unfinished step is "now". Broken keys always reopen step 1, whatever comes after.
export function buildSteps(f: Facts): Step[] {
  const badSecret = f.lastBadSignature !== null && (!f.lastWebhook || f.lastBadSignature > f.lastWebhook)
  const problem = badSecret
    ? 'Something called your webhook, but its signature didn’t match your app secret. Copy the secret again from App settings → Basic.'
    : f.account && !f.account.ok ? explainGraphError(f.account.code, f.account.message) : undefined
  const done = { connect: Boolean(f.account?.ok) && !badSecret, webhook: Boolean(f.verifiedAt || f.lastWebhook), live: f.legalReady, test: Boolean(f.lastWebhook) }
  const ids = Object.keys(done) as Step['id'][]
  const now = ids.find((id) => !done[id])
  return ids.map((id) => ({ id, state: done[id] ? 'done' : id === now ? 'now' : 'later', ...(id === 'connect' && problem ? { problem } : {}) }))
}

// What the Setup page waits for, in one short string. It changes when a step may have moved.
export const pulseOf = (verifiedAt: string | null, lastWebhook: string | null, lastBad: string | null) =>
  [verifiedAt, lastWebhook, lastBad].map((v) => (v ? 1 : 0)).join('')

// What became of the newest DM or story reply. Never holds its text or who sent it.
export type LastMessage = { at: string; on: 'dm' | 'story'; result: 'sent' | 'failed' | 'email' | 'answer' | 'off' | 'sentence' | 'no keyword' | 'no words'; keyword?: string }

export function explainMessage(m: LastMessage): string {
  const here = m.on === 'story' ? 'Story replies' : 'DMs'
  switch (m.result) {
    case 'sent': return `It had “${m.keyword}” in it and got the DM.`
    case 'failed': return `It had “${m.keyword}” in it, but Instagram refused the answer. Analytics shows why, under Failed.`
    case 'email': case 'answer': return 'It was an answer someone gave to get their link.'
    case 'off': return `It had “${m.keyword}” in it, but “${here}” isn’t ticked on that automation.`
    case 'sentence': return `It had “${m.keyword}” inside a longer message. That automation only answers DMs when the keyword is the whole message.`
    case 'no keyword': return 'None of your live keywords were in it, so it was left for you.'
    case 'no words': return 'It was a reaction, sticker or photo. Only written replies can match a keyword.'
  }
}
