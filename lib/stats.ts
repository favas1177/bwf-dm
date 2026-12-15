import 'server-only'
import { supabaseServer } from '@/lib/supabase/server'
import type { Report } from './report'
import type { Stat } from '@/lib/types'

// All the numbers for the last `days` days in one call. Daily numbers reach back twice as far, to compare with.
export async function getReport(days: number, zone: string): Promise<Report> {
  const supabase = await supabaseServer()
  const { data, error } = await supabase.rpc('dm_report', { days, zone })
  if (!error) return data as Report
  if (error.code !== 'PGRST202') throw new Error(error.message)
  // The database script hasn't been run since this was added: show the totals, without the daily charts.
  const { data: by } = await supabase.rpc('dm_stats', { since: new Date(Date.now() - days * 864e5).toISOString() })
  return { by: (by as Stat[] | null) ?? [], daily: null, hours: [] }
}
