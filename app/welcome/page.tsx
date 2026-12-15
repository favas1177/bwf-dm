import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { GateForm } from '@/components/GateForm'
import { canClaim } from '@/lib/claim'

export const metadata: Metadata = { title: 'Welcome' }
export const dynamic = 'force-dynamic'

export default async function WelcomePage() {
  if (!(await canClaim())) redirect('/login')
  return <GateForm fresh />
}
