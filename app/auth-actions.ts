'use server'

import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { claimSite } from '@/lib/claim'
import { supabaseServer } from '@/lib/supabase/server'

export type AuthState = { error?: string; done?: string; email?: string }
const read = (form: FormData, name: string) => String(form.get(name) ?? '')

export async function login(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = read(form, 'email').trim()
  const supabase = await supabaseServer()

  if (form.get('how') === 'link') {
    if (!email) return { error: 'Type your email first.' }
    const h = await headers()
    const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('x-forwarded-host') ?? h.get('host')}`
    const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${origin}/auth/callback` } })
    if (error) return { email, error: /signups not allowed/i.test(error.message) ? 'This email has no login here.' : error.message }
    return { email, done: `Check ${email} for a login link. Open it in this browser.` }
  }

  const { error } = await supabase.auth.signInWithPassword({ email, password: read(form, 'password') })
  if (error) return { email, error: /invalid/i.test(error.message) ? 'The email or password is wrong.' : error.message }
  redirect('/')
}

export async function claim(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = read(form, 'email').trim(), password = read(form, 'password')
  if (!/^\S+@\S+\.\S+$/.test(email)) return { email, error: 'Type a full email address.' }
  const { error } = await claimSite(email, password)
  if (error) return { email, error }
  const signedIn = await (await supabaseServer()).auth.signInWithPassword({ email, password })
  redirect(signedIn.error ? '/login' : '/setup')
}

export async function savePassword(_prev: AuthState, form: FormData): Promise<AuthState> {
  const password = read(form, 'password')
  if (password.length < 10) return { error: 'Use at least 10 characters.' }
  if (password !== read(form, 'again')) return { error: 'The two passwords don’t match.' }
  const { error } = await (await supabaseServer()).auth.updateUser({ password })
  return error ? { error: error.message } : { done: 'Password saved. Use it next time you log in.' }
}

export async function signOut() {
  await (await supabaseServer()).auth.signOut()
  redirect('/login')
}
