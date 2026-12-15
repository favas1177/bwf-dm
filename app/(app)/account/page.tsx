import type { Metadata } from 'next'
import { signOut } from '@/app/auth-actions'
import { MadeBy } from '@/components/MadeBy'
import { Alerts } from '@/components/Alerts'
import { PasswordForm } from '@/components/PasswordForm'
import { getConfig } from '@/lib/config'
import { isOwner } from '@/lib/owner'
import { supabaseServer } from '@/lib/supabase/server'

export const metadata: Metadata = { title: 'Account' }

export default async function AccountPage() {
  const { data } = await (await supabaseServer()).auth.getUser()
  const owner = (await isOwner()) === true
  return (
    <>
      <header className="head"><div><h1>Account</h1><p>Logged in as <strong>{data.user?.email}</strong>. You stay logged in on this device.</p></div></header>
      {owner ? <Alerts saved={(await getConfig()).alertTopic} /> : null}
      <PasswordForm />
      <form action={signOut} className="stack phone-only">
        <button className="btn quiet" type="submit">Log out</button>
        <MadeBy />
      </form>
    </>
  )
}
