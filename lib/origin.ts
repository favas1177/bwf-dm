// The address people reach this site on, whatever sits in front of it.
export function originOf(h: Headers): string {
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? ''
  return `${h.get('x-forwarded-proto') ?? (host.startsWith('localhost') ? 'http' : 'https')}://${host}`
}
