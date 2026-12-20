import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { cookieOptions, publicKey, supabaseUrl } from '@/lib/supabase/keys'

// Refreshes the login session on every request and sends logged-out visitors to /login.
const OPEN = ['/manifest.webmanifest', '/icons/192.png', '/icons/512.png', '/icons/maskable.png', '/icons/apple.png', '/api/webhook', '/api/webhook/facebook', '/api/daily', '/privacy', '/data-deletion'] // no login: phones, Meta, Vercel and the public use these

export async function proxy(request: NextRequest) {
  if (OPEN.includes(request.nextUrl.pathname) || request.nextUrl.pathname.startsWith('/go/')) return NextResponse.next()
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    supabaseUrl,
    publicKey,
    {
      cookieOptions,
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )

  const { data } = await supabase.auth.getClaims()
  const loggedIn = Boolean(data?.claims)
  const path = request.nextUrl.pathname
  const isPublic = path === '/login' || path === '/welcome' || path.startsWith('/auth/')

  // A redirect must carry the refreshed session along, or the browser keeps the old one and gets logged out.
  const send = (pathname: string) => {
    const redirect = NextResponse.redirect(new URL(pathname, request.url))
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c))
    return redirect
  }
  if (!loggedIn && !isPublic) return send('/login')
  if (loggedIn && (path === '/login' || path === '/welcome')) return send('/')
  return response
}

export const config = {
  // Everything except the site's own files. Keep this list exact: a page that matches it skips the login check.
  matcher: ['/((?!_next/static/|_next/image$|favicon\\.svg$).*)'],
}
