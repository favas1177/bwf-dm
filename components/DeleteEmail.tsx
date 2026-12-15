'use client'

export function DeleteEmail({ id, email, action }: { id: number; email: string; action: (form: FormData) => Promise<void> }) {
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`Delete ${email}? This can’t be undone.`)) e.preventDefault() }}>
      <input type="hidden" name="id" value={id} />
      <button className="plain" type="submit" aria-label={`Delete ${email}`}>Delete</button>
    </form>
  )
}
