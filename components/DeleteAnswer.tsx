'use client'

import { Icon } from './Icon'

export function DeleteAnswer({ id, value, action }: { id: number; value: string; action: (form: FormData) => Promise<void> }) {
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`Delete “${value}”? This can’t be undone.`)) e.preventDefault() }}>
      <input type="hidden" name="id" value={id} />
      <button className="bin" type="submit" aria-label={`Delete ${value}`}><Icon name="close" size={17} /></button>
    </form>
  )
}
