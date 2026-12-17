import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { ShareRecipe } from '@/components/ShareRecipe'
import { editorData } from '@/lib/editor-data'
import { choicesOf } from '@/lib/ig/choices'
import { toRecipe } from '@/lib/recipe'

export const metadata: Metadata = { title: 'Share' }

export default async function SharePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { rules, username } = await editorData()
  const r = rules.find((x) => String(x.id) === id)
  if (!r) notFound()
  const buttons = choicesOf(r).length ? choicesOf(r).map((c) => c.title) : r.button_label ? [r.button_label] : []
  return <ShareRecipe id={r.id} by={username} question={r.dm_text} buttons={buttons} code={toRecipe({ ...r, choices: choicesOf(r) }, username)} />
}
