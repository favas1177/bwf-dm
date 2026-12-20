import 'server-only'
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto'
import { getState, setState, supabaseAdmin, type Admin } from '@/lib/supabase/admin'
import { secretKey } from '@/lib/supabase/keys'

// What the owner types on the Setup pages. Kept encrypted in the database, so changing a value needs no redeploy.
const ENV = {
  igToken: 'IG_ACCESS_TOKEN',
  appSecret: 'META_APP_SECRET',
  verifyToken: 'META_VERIFY_TOKEN',
  igAccountId: 'IG_ACCOUNT_ID',
  fbToken: 'FB_PAGE_TOKEN',
  fbPageId: 'FB_PAGE_ID',
  ownerName: 'OWNER_NAME',
  contactEmail: 'CONTACT_EMAIL',
  alertTopic: 'ALERT_TOPIC',
} as const
export type Config = Record<keyof typeof ENV, string>

// The database alone can't unlock these: the key comes from the Supabase secret key, which lives in Vercel.
const keyFrom = (secret: string) => Buffer.from(hkdfSync('sha256', secret, 'bwf-dm', 'config', 32))

export function seal(value: object, secret: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFrom(secret), iv)
  const body = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64')
}

export function open(sealed: unknown, secret: string): Partial<Config> | null {
  try {
    const raw = Buffer.from(String(sealed), 'base64')
    const decipher = createDecipheriv('aes-256-gcm', keyFrom(secret), raw.subarray(0, 12), { authTagLength: 16 })
    decipher.setAuthTag(raw.subarray(12, 28))
    return JSON.parse(decipher.update(raw.subarray(28), undefined, 'utf8') + decipher.final('utf8'))
  } catch {
    return null
  }
}

export const cleanToken = (v: string) => v.trim().replace(/^Bearer\s+/i, '')

export const mergeConfig = (saved: Partial<Config> | null): Config =>
  Object.fromEntries((Object.keys(ENV) as (keyof Config)[]).map((k) => [k, cleanToken(saved?.[k] || process.env[ENV[k]] || '')])) as Config

export async function getConfig(db?: Admin): Promise<Config> {
  if (!secretKey()) return mergeConfig(null)
  return mergeConfig(open(await getState(db ?? supabaseAdmin(), 'config'), secretKey()))
}

export async function saveConfig(values: Partial<Config>) {
  const db = supabaseAdmin()
  const saved = open(await getState(db, 'config'), secretKey())
  await setState(db, 'config', seal({ ...saved, ...values }, secretKey()))
}

export const isConnected = (c: Config) => Boolean(c.igToken && c.appSecret && c.igAccountId)
export const isPageConnected = (c: Config) => Boolean(c.fbToken && c.appSecret && c.fbPageId)
