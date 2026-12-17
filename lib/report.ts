import { count, isDm, type Rule, type Stat } from './types'

export type Daily = { day: string; event: string; total: number } // day: 2026-01-31, in the visitor's time zone
export type Hour = { hour: number; total: number }
export type Report = { by: Stat[]; daily: Daily[] | null; hours: Hour[] } // daily is null until the database has dm_report()

const isoDay = (ms: number, timeZone: string) => new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(ms)

// The last n calendar days, oldest first, today included. Counted on the calendar, so a 23-hour day can't skip one.
export function dayList(n: number, timeZone: string, now = Date.now()): string[] {
  const today = Date.parse(`${isoDay(now, timeZone)}T00:00:00Z`)
  return Array.from({ length: n }, (_, i) => new Date(today - (n - 1 - i) * 864e5).toISOString().slice(0, 10))
}

type Sums = { dms: number; links: number; opened: number; emails: number; failed: number }
const sum = (rows: Daily[]): Sums => {
  const of = (match: (e: string) => boolean) => rows.reduce((n, r) => (match(r.event) ? n + r.total : n), 0)
  return { dms: of(isDm), links: of((e) => e === 'file_delivered'), opened: of((e) => e === 'link_click'), emails: of((e) => e === 'email_saved' || e === 'answer'), failed: of((e) => e === 'error') }
}

export function totals(daily: Daily[], n: number, timeZone: string, now = Date.now()) {
  const all = dayList(n * 2, timeZone, now), current = all.slice(n), earlier = new Set(all.slice(0, n)), inNow = new Set(current)
  return {
    days: current.map((day) => ({ day, ...sum(daily.filter((r) => r.day === day)) })),
    now: sum(daily.filter((r) => inNow.has(r.day))),
    before: sum(daily.filter((r) => earlier.has(r.day))),
  }
}

export function change(now: number, before: number): { text: string; up: boolean | null } | null {
  if (!before) return null
  const pct = Math.round((Math.abs(now - before) / before) * 100)
  return pct === 0 ? { text: 'Same as', up: null } : { text: `${pct}% ${now > before ? 'more' : 'fewer'}`, up: now > before }
}

// A clean top for the axis that also halves cleanly.
export function niceMax(v: number): number {
  if (v <= 4) return 4
  const unit = 10 ** Math.floor(Math.log10(v))
  return [1, 2, 4, 5, 8, 10].map((m) => m * unit).find((m) => m >= v && m % 2 === 0)!
}

// From DM to open. Each step is capped by the one before: the same person can tap twice.
export function funnel(by: Stat[], rules: Pick<Rule, 'id' | 'button_label' | 'track_clicks'>[]) {
  const direct = new Set(rules.filter((r) => !r.button_label).map((r) => r.id))
  const sent = count(by, (s) => isDm(s.event))
  const got = Math.min(sent, count(by, (s) => s.event === 'file_delivered' || (isDm(s.event) && s.rule_id !== null && direct.has(s.rule_id))))
  return { sent, got, opened: Math.min(got, count(by, (s) => s.event === 'link_click')), uncounted: rules.some((r) => !r.track_clicks) }
}

export function ranked(by: Stat[], key: 'rule_id' | 'media_id', limit: number) {
  const sums = new Map<string | number, number>()
  for (const s of by) if (isDm(s.event) && s[key] !== null) sums.set(s[key]!, (sums.get(s[key]!) ?? 0) + Number(s.total))
  return [...sums].map(([k, total]) => ({ key: k, total })).sort((a, b) => b.total - a.total).slice(0, limit)
}

export function peakHour(hours: Hour[]): number | null {
  if (hours.reduce((n, h) => n + h.total, 0) < 10) return null // a handful of comments isn't a pattern
  return hours.reduce((best, h) => (h.total > best.total ? h : best)).hour
}

export const hourName = (h: number) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`

// Weeks counted back from today, so the newest one is always whole. The oldest may be short.
export function byWeek(days: { day: string; dms: number }[]) {
  const weeks: { from: string; to: string; dms: number }[] = []
  for (let end = days.length; end > 0; end -= 7) {
    const week = days.slice(Math.max(0, end - 7), end)
    weeks.unshift({ from: week[0].day, to: week.at(-1)!.day, dms: week.reduce((n, d) => n + d.dms, 0) })
  }
  return weeks
}

export type RuleReport = { got: number; chose: number; sent: number; opened: number; emails: number; choices: { title: string; chose: number; opened: number }[] }

// One bar per button, biggest first. Buttons that were renamed or removed keep their numbers.
export function tally(titles: string[], r: RuleReport) {
  const rows = titles.map((title) => ({ title, chose: 0, opened: 0, gone: false, ...r.choices.find((c) => c.title === title) }))
  const gone = r.choices.filter((c) => c.chose && !titles.includes(c.title)).map((c) => ({ ...c, gone: true }))
  return [...rows, ...gone].map((c) => ({ ...c, share: r.chose ? Math.min(100, Math.round((c.chose / r.chose) * 100)) : 0 })).sort((a, b) => b.chose - a.chose)
}
