// A leading = + - @ would run as a formula in Excel and Sheets, so it gets a ' in front. The first character marks UTF-8.
const cell = (v: string | null) => {
  const s = (v ?? '').replace(/^[=+\-@\t\r]/, "'$&")
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
export const csv = (rows: (string | null)[][]) => '﻿' + rows.map((r) => r.map(cell).join(',') + '\r\n').join('')
