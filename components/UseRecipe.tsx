'use client'

import Link from 'next/link'
import { useState } from 'react'
import { fromRecipeDraft } from '@/lib/draft'
import { fromRecipe, type Recipe } from '@/lib/recipe'
import { Editor, type EditorProps } from './Editor'
import { Glow } from './Glow'
import { Icon } from './Icon'

export function UseRecipe(shared: Pick<EditorProps, 'posts' | 'username' | 'tester' | 'facebook'>) {
  const [code, setCode] = useState(''), [wrong, setWrong] = useState(false), [recipe, setRecipe] = useState<Recipe | null>(null)
  if (recipe) return <Editor {...shared} start={{ ...fromRecipeDraft(recipe), on_facebook: shared.facebook }} from={recipe.by || 'someone'} />
  return (
    <form className="begin focus" onSubmit={(e) => { e.preventDefault(); const r = fromRecipe(code); setRecipe(r); setWrong(!r) }}>
      <Glow />
      <Link className="round" href="/rules/new" aria-label="Back"><Icon name="back" /></Link>
      <h1>Use a recipe</h1>
      <p className="muted">Paste the code someone shared. You get their messages and buttons, and add your own links.</p>
      <textarea className="inp code" aria-label="Recipe code" rows={6} placeholder="BWFDM1.…" value={code} onChange={(e) => { setCode(e.target.value); setWrong(false) }} autoFocus />
      {wrong ? <p className="note bad" role="alert">That isn’t a complete recipe. Copy the whole code, from BWFDM1 to the end.</p> : null}
      <div className="feet"><button className="btn" disabled={!code.trim()}>Open it</button></div>
    </form>
  )
}
