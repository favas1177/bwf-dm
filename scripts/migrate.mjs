// Runs supabase/setup.sql before each build, so a new deploy sets up its own database and an update upgrades it.
// Never fails the build: if this can't run, the Setup page says what to do.
import { readFileSync } from 'node:fs'
import postgres from 'postgres'

const raw = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL
if (!raw) {
  console.log('Database: no POSTGRES_URL, so nothing to do here. Run supabase/setup.sql by hand if you have not yet.')
} else {
  const url = new URL(raw)
  const local = ['localhost', '127.0.0.1'].includes(url.hostname)
  // Passed one by one: the connection string carries extra options that Postgres rejects.
  const sql = postgres({
    host: url.hostname, port: Number(url.port || 5432), database: url.pathname.slice(1) || 'postgres',
    username: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl: local ? false : 'require', max: 1, prepare: false, connect_timeout: 15, onnotice: () => {},
  })
  try {
    const setup = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8')
    await sql.unsafe(`begin; select pg_advisory_xact_lock(7203); ${setup}\ncommit;`).simple()
    console.log('Database: ready.')
  } catch (e) {
    console.warn(`Database: setup did not finish (${e.message}). Run supabase/setup.sql by hand in the Supabase SQL editor.`)
  } finally {
    await sql.end({ timeout: 5 }).catch(() => {})
  }
}
