import { byWeek, niceMax } from '@/lib/report'

export type Column = { key: string; value: number; name: string; tick?: string }

// A column chart in plain HTML: no script to load. Hovering or tapping a column names it, and the table holds every value.
export function Columns({ data, unit, title, height = 180 }: { data: Column[]; unit: [one: string, many: string]; title: string; height?: number }) {
  const top = niceMax(Math.max(...data.map((d) => d.value)))
  const say = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? unit[0] : unit[1]}`
  return (
    <figure className="chart">
      <div className="plot" style={{ height }} role="img" aria-label={`${title}. The table below has every value.`}>
        <div className="grid" aria-hidden="true">{[top, top / 2, 0].map((t) => <span key={t}>{t.toLocaleString('en-IN')}</span>)}</div>
        <div className="cols" aria-hidden="true">
          {data.map((d, i) => (
            <div key={d.key} className={i < data.length * 0.2 ? 'col left' : i > data.length * 0.8 ? 'col right' : 'col'}>
              {d.value ? <i style={{ height: `${(d.value / top) * 100}%` }} /> : null}
              <span className="tip"><b>{say(d.value)}</b>{d.name}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="ticks" aria-hidden="true">{data.map((d) => <span key={d.key}>{d.tick}</span>)}</div>
      <details className="as-table">
        <summary>Show as a table</summary>
        <table>
          <caption className="sr-only">{title}</caption>
          <tbody>{data.map((d) => <tr key={d.key}><th scope="row">{d.name}</th><td>{d.value.toLocaleString('en-IN')}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  )
}

const dayName = (day: string, options: Intl.DateTimeFormatOptions) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { ...options, timeZone: 'UTC' })

// One column per day, or per week once there are too many days to tell apart.
export function DayColumns({ days, height }: { days: { day: string; dms: number }[]; height?: number }) {
  const weekly = days.length > 31, count = days.length
  const groups = weekly ? byWeek(days) : days.map((d) => ({ from: d.day, to: d.day, dms: d.dms }))
  const every = weekly ? 4 : count <= 7 ? 1 : 7
  return (
    <Columns title={`DMs sent per ${weekly ? 'week' : 'day'}, last ${count} days`} unit={['DM', 'DMs']} height={height} data={groups.map((g, i) => ({
      key: g.from, value: g.dms,
      name: weekly ? `${dayName(g.from, { day: 'numeric', month: 'short' })} to ${dayName(g.to, { day: 'numeric', month: 'short' })}` : dayName(g.from, { weekday: 'short', day: 'numeric', month: 'short' }),
      // Counted back from today, so the last column always has its date.
      tick: (groups.length - 1 - i) % every === 0 ? dayName(g.to, count <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }) : undefined,
    }))} />
  )
}
