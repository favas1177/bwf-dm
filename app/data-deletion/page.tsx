import type { Metadata } from 'next'
import { Legal, legalInfo } from '@/components/Legal'

export const metadata: Metadata = { title: 'Delete your data', description: 'How to delete the data this reply app holds about you.', robots: { index: true, follow: true } }
export const dynamic = 'force-dynamic'

export default async function DataDeletionPage() {
  const { owner, email } = await legalInfo()
  return (
    <Legal title="Delete your data" ready={Boolean(owner && email)}>
      <p>This page explains how to delete what the Instagram and Facebook reply app run by <strong>{owner}</strong> holds about you.</p>
      <ol>
        <li>Email <a href={`mailto:${email}?subject=Delete%20my%20data`}>{email}</a> with the subject “Delete my data”.</li>
        <li>Include your Instagram username, or your Facebook name and roughly when you wrote to us, so we can find your records.</li>
        <li>We delete every record linked to your account within 30 days and confirm by email.</li>
      </ol>
      <p>The records are your username or name and user ID, comment and post IDs, anything you typed when we asked, such as your email address or phone number, and a log of the messages we sent you. The <a href="/privacy">privacy policy</a> has the details.</p>
    </Legal>
  )
}
