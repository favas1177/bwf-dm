import Link from 'next/link'

export default function NotFound() {
  return (
    <main className="gate">
      <div className="card">
        <h1>Nothing here</h1>
        <p>This page doesn’t exist, or the automation was deleted.</p>
        <Link className="btn" href="/">Open BWF-DM</Link>
      </div>
    </main>
  )
}
