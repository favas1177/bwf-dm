import type { ReactNode } from 'react'
import { getConfig } from '@/lib/config'

export async function legalInfo() {
  const { ownerName, contactEmail } = await getConfig()
  return { owner: ownerName, email: contactEmail }
}

export function Legal({ title, ready, children }: { title: string; ready: boolean; children: ReactNode }) {
  return (
    <main className="legal">
      <h1>{title}</h1>
      {ready ? children : <p>This page isn’t ready yet. The owner still needs to finish setting up this site.</p>}
    </main>
  )
}
