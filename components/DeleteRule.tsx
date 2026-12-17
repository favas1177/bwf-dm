'use client'

export function DeleteRule({ id, name, action }: { id: number; name: string; action: (form: FormData) => Promise<void> }) {
  return (
    <form action={action} className="remove" onSubmit={(e) => { if (!confirm(`Delete “${name}”? Buttons in DMs you already sent will stop working. This can’t be undone.`)) e.preventDefault() }}>
      <input type="hidden" name="id" value={id} />
      <button className="link bad" type="submit">Delete this automation</button>
    </form>
  )
}
