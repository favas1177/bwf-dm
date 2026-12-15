// The address people reach this site on, whatever sits in front of it.
export function originOf(h: Headers): string {
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  // Vercel's longer addresses ask for a Vercel login, so Meta and Instagram users can't open them.
  const main = process.env.VERCEL_PROJECT_PRODUCTION_URL
  if (main && host.endsWith('.vercel.app')) return `https://${main}`
  return `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`
}
