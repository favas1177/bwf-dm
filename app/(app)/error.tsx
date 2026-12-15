'use client'

export default function ErrorPage({ retry, reset }: { retry?: () => void; reset?: () => void }) {
  return (
    <div className="empty" role="alert">
      <h2>This page didn’t load</h2>
      <p>The database may be waking up or busy. Your automations keep running while it answers.</p>
      <button type="button" className="btn" onClick={() => (retry ?? reset ?? (() => location.reload()))()}>Try again</button>
    </div>
  )
}
