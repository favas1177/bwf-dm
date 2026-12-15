// Days and dates in the visitor's own time. Vercel works the time zone out from their connection.
export function zoneOf(h: Headers): string {
  const zone = h.get('x-vercel-ip-timezone') ?? 'Asia/Kolkata'
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone })
    return zone
  } catch {
    return 'UTC'
  }
}
