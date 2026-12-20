import type { Metadata } from 'next'
import Link from 'next/link'
import { Editor } from '@/components/Editor'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { UseRecipe } from '@/components/UseRecipe'
import { fromRule, newDraft } from '@/lib/draft'
import { editorData } from '@/lib/editor-data'
import { titleOf } from '@/lib/ig/match'

export const metadata: Metadata = { title: 'New automation' }

// Straight to the first question. Recipes and copies are a small link below it.
export default async function NewPage({ searchParams }: { searchParams: Promise<{ media?: string; copy?: string; from?: string }> }) {
  const { media = '', copy, from } = await searchParams
  const { rules, ...shared } = await editorData()

  if (from === 'recipe') return <UseRecipe {...shared} />
  if (from === 'copy') {
    return (
      <div className="begin focus">
        <Glow />
        <Link className="round" href="/rules/new" aria-label="Back"><Icon name="back" /></Link>
        <h1>Which one?</h1>
        <p className="muted">You get a copy to change. The original stays as it is.</p>
        {rules.length ? <div className="card rows">{rules.map((r) => <Link key={r.id} className="row" href={`/rules/new?copy=${r.id}`}><span className="row-text"><b>{titleOf(r.keyword)}</b><small>{r.dm_text}</small></span><Icon name="next" size={19} /></Link>)}</div> : <p className="note">You don’t have any yet. Make your first one, then you can copy it.</p>}
      </div>
    )
  }
  const original = rules.find((r) => String(r.id) === copy)
  return original
    ? <Editor key="copy" {...shared} start={{ ...fromRule(original), keyword: '', media_id: '', ends_at: '' }} />
    : <Editor key="new" {...shared} fresh start={newDraft(shared.posts.some((p) => p.media_id === media) ? media : '', shared.facebook)} />
}
