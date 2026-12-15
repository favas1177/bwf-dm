import 'server-only'

// Sends a phone notification through ntfy.sh, a free app that needs no account. Whoever knows the topic can read it,
// so the topic is long and random and the message never names anyone.
export async function sendAlert(topic: string, message: string, link: string): Promise<boolean> {
  try {
    const res = await fetch('https://ntfy.sh', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ topic, title: 'BWF-DM', message, click: link }),
    })
    return res.ok
  } catch {
    return false
  }
}
