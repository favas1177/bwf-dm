import type { Metadata } from 'next'
import Link from 'next/link'
import { Editor } from '@/components/Editor'
import { Glow } from '@/components/Glow'
import { Icon, type IconName } from '@/components/Icon'
import { UseRecipe } from '@/components/UseRecipe'
import { fromRule, newDraft, START, type Start } from '@/lib/draft'
import { editorData } from '@/lib/editor-data'
import { titleOf } from '@/lib/ig/match'
import { toneOf } from '@/lib/tone'

export const metadata: Metadata = { title: 'New automation' }

const OTHERS: { start: Start; icon: IconName; title: string; hint: string }[] = [
  { start: 'link', icon: 'link', title: 'Send a link', hint: 'They tap once, then get it' },
  { start: 'email', icon: 'mail', title: 'Collect emails', hint: 'Their email first, then the link' },
  { start: 'follow', icon: 'follow', title: 'Followers first', hint: 'Ask people to follow you' },
]

export default async function NewPage({ searchParams }: { searchParams: Promise<{ start?: string; media?: string; copy?: string; from?: string }> }) {
  const { start, media = '', copy, from } = await searchParams
  const { rules, posts, username, tester } = await editorData()
  const tone = toneOf(Math.max(0, ...rules.map((r) => r.id)) + 1), shared = { posts, username, tester, tone }

  if (from === 'recipe') return <UseRecipe {...shared} />
  const original = rules.find((r) => String(r.id) === copy)
  if (original) return <Editor {...shared} start={{ ...fromRule(original), keyword: '', media_id: media, ends_at: '' }} />
  if (START.includes(start as Start)) return <Editor {...shared} start={newDraft(start as Start, media)} />

  const go = (q: Record<string, string>) => `/rules/new?${new URLSearchParams({ ...q, ...(media ? { media } : {}) })}`
  if (from === 'copy') {
    return (
      <div className="begin focus">
        <Glow tone={tone} />
        <Link className="round" href={go({})} aria-label="Back"><Icon name="back" /></Link>
        <h1>Which one?</h1>
        <p className="muted">You get a copy to change. The original stays as it is.</p>
        <div className="card rows">{rules.map((r) => <Link key={r.id} className="row" href={go({ copy: String(r.id) })}><span className="row-text"><b>{titleOf(r.keyword)}</b><small>{r.dm_text}</small></span><Icon name="next" size={19} /></Link>)}</div>
      </div>
    )
  }
  return (
    <div className="begin focus">
      <Glow tone={tone} />
      <Link className="round" href="/" aria-label="Back to Home"><Icon name="close" /></Link>
      <h1>What should<br />it do?</h1>
      <Link className="feature" href={go({ start: 'choose' })}>
        <span className="demo2" aria-hidden="true"><i>Which one do you need?</i><span><u>iPhone</u><u>Android</u><u>GitHub</u></span></span>
        <b>Let them choose</b><small>Up to 3 buttons, each with its own link</small>
      </Link>
      {OTHERS.map((o) => <Link key={o.start} className="card row alone" href={go({ start: o.start })}><span className="tile"><Icon name={o.icon} /></span><span className="row-text"><b>{o.title}</b><small>{o.hint}</small></span><Icon name="next" size={19} /></Link>)}
      <div className="feet"><Link className="btn quiet" href={go({ from: 'recipe' })}>Use a recipe</Link>{rules.length ? <Link className="btn quiet" href={go({ from: 'copy' })}>Copy mine</Link> : null}</div>
    </div>
  )
}
