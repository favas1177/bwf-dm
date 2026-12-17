'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Glow } from './Glow'
import { Icon } from './Icon'

const TITLE = 'Comment a word, get the right link.'

// The card as a picture for stories: 1080 × 1350, drawn here so nothing is uploaded anywhere.
async function draw(question: string, buttons: string[], by: string): Promise<Blob | null> {
  await document.fonts.ready
  const c = document.createElement('canvas'), x = c.getContext('2d')
  if (!x) return null
  c.width = 1080; c.height = 1350
  const font = getComputedStyle(document.body).fontFamily
  const light = x.createRadialGradient(920, 0, 0, 920, 0, 1500)
  for (const [at, colour] of [[0, '#8fa4ff'], [0.5, '#3a53df'], [1, '#1b2fb0']] as const) light.addColorStop(at, colour)
  x.fillStyle = light; x.fillRect(0, 0, 1080, 1350)
  const wrap = (t: string, width: number, most: number) => {
    const lines = ['']
    for (const w of t.replace(/\s+/g, ' ').split(' ')) { const next = `${lines.at(-1)} ${w}`.trim(); if (x.measureText(next).width > width && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = next }
    return lines.length > most ? [...lines.slice(0, most - 1), `${lines[most - 1]}…`] : lines
  }
  const box = (left: number, top: number, w: number, h: number, r: number | number[], fill: string) => { x.fillStyle = fill; x.beginPath(); x.roundRect(left, top, w, h, r); x.fill() }
  x.textBaseline = 'top'
  x.font = `700 92px ${font}`; x.fillStyle = '#fff'
  let y = 96
  for (const l of wrap(TITLE, 880, 4)) { x.fillText(l, 90, y); y += 104 }
  y += 70; x.font = `500 46px ${font}`
  const says = wrap(question, 700, 4), wide = Math.max(...says.map((l) => x.measureText(l).width))
  box(90, y, wide + 84, says.length * 60 + 60, [50, 50, 50, 16], 'rgba(255,255,255,.17)'); x.fillStyle = '#fff'
  for (const [i, l] of says.entries()) x.fillText(l, 132, y + 34 + i * 60)
  y += says.length * 60 + 80
  x.font = `650 46px ${font}`; x.textAlign = 'center'
  for (const b of buttons) { box(90, y, 780, 108, 34, '#fff'); x.fillStyle = '#0a0a0a'; x.fillText(b, 480, y + 32); y += 124 }
  x.font = `650 40px ${font}`; x.fillStyle = '#fff'; x.textAlign = 'left'
  if (by) x.fillText(`@${by}`, 90, 1240)
  x.textAlign = 'right'; x.fillText('Made with BWF-DM', 990, 1240)
  return new Promise((done) => c.toBlob(done, 'image/png'))
}

export function ShareRecipe({ id, by, question, buttons, code }: { id: number; by: string; question: string; buttons: string[]; code: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => { try { await navigator.clipboard.writeText(code); setCopied(true) } catch { setCopied(false) } }
  const picture = async () => {
    const blob = await draw(question, buttons, by)
    if (!blob) return
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob); a.download = 'bwf-dm-recipe.png'; a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
  }
  return (
    <div className="begin focus">
      <Glow tone="#3550ff" />
      <Link className="round" href={`/rules/${id}/results`} aria-label="Back"><Icon name="back" /></Link>
      <h1>Let others use<br />your setup</h1>
      <div className="feature recipe">
        <b>{TITLE}</b>
        <span className="demo2"><i>{question}</i><span>{buttons.map((b) => <u key={b}>{b}</u>)}</span></span>
        <p><span>{by ? `@${by}` : ''}</span><span>Made with BWF-DM</span></p>
      </div>
      <p className="muted">They paste the code in their own copy, under <b>+</b>, then <b>Use a recipe</b>. Your links, results and contacts are never in it.</p>
      <details className="codebox"><summary>See the code</summary><code>{code}</code></details>
      <div className="feet"><button type="button" className="btn quiet" onClick={picture}>Save picture</button><button type="button" className="btn" onClick={copy}>{copied ? 'Copied' : 'Copy recipe'}</button></div>
    </div>
  )
}
