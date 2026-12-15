import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import { cookieOptions, publicKey, supabaseUrl } from './keys'

export async function supabaseServer() {
  const cookieStore = await cookies()
  return createServerClient(
    supabaseUrl,
    publicKey,
    {
      cookieOptions,
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options))
          } catch {
            // Called from a Server Component: the proxy refreshes the session instead.
          }
        },
      },
    },
  )
}
