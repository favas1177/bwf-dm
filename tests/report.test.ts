import { expect, test } from 'vitest'
import { byWeek, change, dayList, funnel, niceMax, peakHour, ranked, tally, totals, type Daily } from '@/lib/report'
import type { Rule, Stat } from '@/lib/types'

const now = Date.parse('2026-01-10T20:00:00Z') // already the 11th in India
const daily: Daily[] = [
  { day: '2026-01-11', event: 'comment_dm', total: 3 }, { day: '2026-01-11', event: 'keyword_dm', total: 1 }, { day: '2026-01-09', event: 'comment_dm', total: 2 },
  { day: '2026-01-11', event: 'link_click', total: 2 }, { day: '2026-01-08', event: 'comment_dm', total: 4 }, { day: '2026-01-06', event: 'comment_dm', total: 1 },
]
test('every day gets a place, in the visitor’s own time zone', () => {
  expect(dayList(3, 'Asia/Kolkata', now)).toEqual(['2026-01-09', '2026-01-10', '2026-01-11'])
  expect(dayList(2, 'UTC', now)).toEqual(['2026-01-09', '2026-01-10'])
  expect(dayList(90, 'America/New_York', now)).toHaveLength(90)
})
test('days survive a clock change', () => {
  const list = dayList(5, 'America/New_York', Date.parse('2026-03-10T03:30:00Z'))
  expect(list).toEqual(['2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08', '2026-03-09'])
})
test('totals for this period and the one before', () => {
  const t = totals(daily, 3, 'Asia/Kolkata', now)
  expect(t.days.map((d) => d.dms)).toEqual([2, 0, 4])
  expect([t.now.dms, t.before.dms, t.now.opened]).toEqual([6, 5, 2])
})
test('change is only a percentage when there is something to compare with', () => {
  expect(change(12, 10)).toEqual({ text: '20% more', up: true })
  expect(change(5, 10)).toEqual({ text: '50% fewer', up: false })
  expect(change(10, 10)).toEqual({ text: 'Same as', up: null })
  expect(change(4, 0)).toBeNull()
})
test('axis ends on a round number', () => expect([0, 1, 3, 7, 12, 48, 101, 2300].map(niceMax)).toEqual([4, 4, 4, 8, 20, 50, 200, 4000]))
const s = (event: string, rule_id: number | null, media_id: string | null, total: number): Stat => ({ event, rule_id, media_id, total })
test('funnel: a DM without a button already carries the link', () => {
  const rules = [{ id: 1, button_label: 'Go', track_clicks: true }, { id: 2, button_label: null, track_clicks: false }] as Rule[]
  expect(funnel([s('comment_dm', 1, 'a', 10), s('keyword_dm', 2, null, 5), s('file_delivered', 1, 'a', 6), s('link_click', 1, 'a', 4)], rules)).toEqual({ sent: 15, got: 11, opened: 4, uncounted: true })
})
test('funnel never grows: one person can tap twice', () => {
  const rules = [{ id: 1, button_label: 'Go', track_clicks: true }] as Rule[]
  expect(funnel([s('comment_dm', 1, 'a', 2), s('file_delivered', 1, 'a', 5), s('link_click', 1, 'a', 4)], rules)).toMatchObject({ sent: 2, got: 2, opened: 2 })
})
test('ranking adds up and drops what has nothing', () => {
  expect(ranked([s('comment_dm', 1, 'a', 2), s('comment_dm', 2, 'a', 3), s('comment_dm', 1, 'b', 9), s('link_click', 1, 'c', 50)], 'media_id', 5)).toEqual([{ key: 'b', total: 9 }, { key: 'a', total: 5 }])
})
test('busiest hour needs enough to go on', () => {
  const at = (hour: number, total: number) => ({ hour, total })
  expect(peakHour([at(20, 12), at(9, 3)])).toBe(20)
  expect(peakHour([at(20, 2)])).toBeNull()
})
test('weeks end today and lose nothing', () => {
  const days = dayList(90, 'UTC', now).map((day) => ({ day, dms: 1 })), weeks = byWeek(days)
  expect(weeks).toHaveLength(13)
  expect(weeks.at(-1)).toEqual({ from: '2026-01-04', to: '2026-01-10', dms: 7 })
  expect(weeks.reduce((n, w) => n + w.dms, 0)).toBe(90)
})

test('every button gets a bar, renamed ones keep their numbers', () => {
  const r = { got: 12, chose: 10, sent: 10, opened: 5, emails: 0, choices: [{ title: 'Android', chose: 6, opened: 4 }, { title: 'Old', chose: 2, opened: 0 }] }
  expect(tally(['iPhone', 'Android'], r)).toEqual([
    { title: 'Android', chose: 6, opened: 4, gone: false, share: 60 }, { title: 'Old', chose: 2, opened: 0, gone: true, share: 20 }, { title: 'iPhone', chose: 0, opened: 0, gone: false, share: 0 },
  ])
})
