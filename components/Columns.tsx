import { byWeek, niceMax } from '@/lib/report'

export type Column = { key: string; value: number; name: string; tick?: string }

// A smooth line through the middle of every column. It never dips below or rises above the real values.
function Curve({ shares }: { shares: number[] }) {
  const p = shares.map((v, i) => [((i + 0.5) / shares.length) * 100, 100 - v * 100])
  const path = p.map(([x, y], i) => { if (!i) return `M${x.toFixed(2)} ${y.toFixed(2)}`; const [a, b] = p[i - 1], m = ((a + x) / 2).toFixed(2); return `C${m} ${b.toFixed(2)} ${m} ${y.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)}` }).join('')
  return (
    <svg className="curve" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#6f87ff" stopOpacity=".45" /><stop offset="1" stopColor="#6f87ff" stopOpacity="0" /></linearGradient></defs>
      <path d={`${path}L${p.at(-1)![0]} 100L${p[0][0]} 100Z`} fill="url(#fade)" />
      <path d={path} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

// A column chart in plain HTML: no script to load. Hovering or tapping a column names it, and the table holds every value.
export function Columns({ data, unit, title, height = 180, line }: { data: Column[]; unit: [one: string, many: string]; title: string; height?: number; line?: boolean }) {
  const top = niceMax(Math.max(...data.map((d) => d.value)))
  const say = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? unit[0] : unit[1]}`
  return (
    <figure className="chart">
      <div className={line ? 'plot line' : 'plot'} style={{ height }} role="img" aria-label={`${title}. The table below has every value.`}>
        <div className="grid" aria-hidden="true">{[top, top / 2, 0].map((t) => <span key={t}>{t.toLocaleString('en-IN')}</span>)}</div>
        {line ? <Curve shares={data.map((d) => d.value / top)} /> : null}
        <div className="cols" aria-hidden="true">
          {data.map((d, i) => (
            <div key={d.key} className={i < data.length * 0.2 ? 'col left' : i > data.length * 0.8 ? 'col right' : 'col'}>
              {line ? <u style={{ bottom: `${(d.value / top) * 100}%` }} /> : d.value ? <i style={{ height: `${(d.value / top) * 100}%` }} /> : null}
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
    <Columns line title={`DMs sent per ${weekly ? 'week' : 'day'}, last ${count} days`} unit={['DM', 'DMs']} height={height} data={groups.map((g, i) => ({
      key: g.from, value: g.dms,
      name: weekly ? `${dayName(g.from, { day: 'numeric', month: 'short' })} to ${dayName(g.to, { day: 'numeric', month: 'short' })}` : dayName(g.from, { weekday: 'short', day: 'numeric', month: 'short' }),
      // Counted back from today, so the last column always has its date.
      tick: (groups.length - 1 - i) % every === 0 ? dayName(g.to, count <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' }) : undefined,
    }))} />
  )
}
