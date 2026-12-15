import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { GateForm } from '@/components/GateForm'
import { canClaim } from '@/lib/claim'

export const metadata: Metadata = { title: 'Log in' }
export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  if (await canClaim()) redirect('/welcome')
  return <GateForm fresh={false} />
}
