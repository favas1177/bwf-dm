// Picks the email out of whatever someone typed: "sure, it's me@example.com!"
export function findEmail(text: string): string | null {
  const m = text.match(/[\w.+-]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(?![\w@-])/i)
  return m && m[0].length <= 254 ? m[0].toLowerCase() : null
}
