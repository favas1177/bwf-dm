import 'server-only'
import { sendAlert } from '@/lib/alert'
import { getConfig, isConnected, isPageConnected } from '@/lib/config'
import { createPage } from '@/lib/fb/page'
import { explainGraphError, isBusy } from '@/lib/ig/explain'
import { createGraph, type GraphResult, type IgAccount } from '@/lib/ig/graph'
import { pruneOld, syncPostsIfStale } from '@/lib/posts'
import { latestVersion } from '@/lib/update'
import { getState, setState, supabaseAdmin } from '@/lib/supabase/admin'

// What the owner should know, or null when all is well. A hiccup on the way to Meta isn't worth waking anyone.
export function findProblem(account: GraphResult<IgAccount>, sent: number, failed: number): string | null {
  if (!account.ok && account.code !== undefined && !isBusy(account.code)) return explainGraphError(account.code, account.message)
  if (failed >= 5 && failed > sent) return `${failed} messages failed in the last day, and only ${sent} went out. Analytics shows why.`
  return null
}

export const findPageProblem = (page: GraphResult | null): string | null =>
  page && !page.ok && page.code !== undefined && !isBusy(page.code) ? explainGraphError(page.code, page.message, 'Facebook') : null

// The page that helps with a problem, judged by its own words. Home links there too.
export const whereToFix = (problem: string) => (problem.includes('Analytics') ? '/activity?show=failed#latest' : problem.includes('Facebook') ? '/setup/facebook' : '/setup')

// Runs once a day. The visit also keeps a free Supabase project from looking unused.
export async function dailyCheck(origin: string): Promise<'done' | 'already ran' | 'not set up'> {
  const db = supabaseAdmin()
  const last = await getState<string>(db, 'daily_at')
  if (last && Date.now() - Date.parse(last) < 20 * 36e5) return 'already ran' // the address is public, so calling it twice does nothing
  await setState(db, 'daily_at', new Date().toISOString())

  await pruneOld()
  const latest = await latestVersion()
  if (latest) await setState(db, 'latest_version', latest)
  const config = await getConfig(db)
  if (!isConnected(config)) return 'not set up'
  const since = new Date(Date.now() - 864e5).toISOString()
  const tally = (events: string[]) => db.from('ig_dm_log').select('id', { count: 'exact', head: true }).gte('created_at', since).in('event', events).then((r) => r.count ?? 0)
  const [account, sent, failed, page] = await Promise.all([
    createGraph(config.igToken, config.igAccountId).whoAmI(),
    tally(['comment_dm', 'keyword_dm', 'file_delivered']),
    tally(['error']),
    isPageConnected(config) ? createPage(config.fbToken, config.fbPageId).whoAmI() : null,
    syncPostsIfStale(0),
  ])
  const problem = findProblem(account, sent, failed) ?? findPageProblem(page)
  await setState(db, 'problem', problem)
  if (problem && config.alertTopic) await sendAlert(config.alertTopic, problem, `${origin}${whereToFix(problem)}`)
  return 'done'
}
