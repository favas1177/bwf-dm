import type { Metadata } from 'next'
import Link from 'next/link'
import { deleteEmail } from '@/app/actions'
import { DeleteEmail } from '@/components/DeleteEmail'
import { Glow } from '@/components/Glow'
import { supabaseServer } from '@/lib/supabase/server'
import { timeAgo, type Contact } from '@/lib/types'

export const metadata: Metadata = { title: 'Emails' }

export default async function EmailsPage() {
  const { data, count } = await (await supabaseServer()).from('contacts').select('*', { count: 'exact' }).order('created_at', { ascending: false }).limit(200)
  const people = (data as Contact[] | null) ?? []
  const total = count ?? people.length
  return (
    <>
      <Glow tone="#12a06e" />
      <Link className="back" href="/activity">← Analytics</Link>
      <header className="head">
        <div>
          <h1>Emails</h1>
          {total ? <p><strong>{total === 1 ? '1 person' : `${total} people`}</strong> gave you their email{total > people.length ? `. The newest ${people.length} are shown; the download has everyone` : ''}.</p> : null}
        </div>
        {total ? <a className="btn" href="/emails/csv" download>Download CSV</a> : null}
      </header>

      {people.length ? (
        <ul className="feed emails">
          {people.map((c) => (
            <li key={c.id}>
              <div><b>{c.email}</b><br /><span className="muted">{c.username ? `@${c.username}` : 'Someone'}{c.keyword ? `, from ${c.keyword}` : ''}, {timeAgo(c.created_at)}</span></div>
              <DeleteEmail id={c.id} email={c.email} action={deleteEmail} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="empty">
          <h2>No emails yet</h2>
          <p>Open an automation that has a button and switch on “Ask for their email”. People type it in the chat, then get the link.</p>
          <Link className="btn" href="/">Open automations</Link>
        </div>
      )}
    </>
  )
}
