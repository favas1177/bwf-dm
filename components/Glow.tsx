'use client'

import { useEffect, useRef } from 'react'
import { vivid } from '@/lib/tone'

// The soft light at the top of a page. One plain gradient: nothing moves and nothing is blurred, so it costs no speed.
export function Glow({ tone, cover }: { tone: string; cover?: string | null }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!cover) return
    const img = new Image()
    img.crossOrigin = 'anonymous' // without Instagram's permission to read it, the plain tone stays
    img.referrerPolicy = 'no-referrer'
    img.onload = () => {
      const c = document.createElement('canvas').getContext('2d')
      if (!c) return
      c.canvas.width = c.canvas.height = 1
      try {
        c.drawImage(img, 0, 0, 1, 1)
        const [r, g, b] = c.getImageData(0, 0, 1, 1).data, colour = vivid(r, g, b)
        if (colour) ref.current?.style.setProperty('--tone', colour)
      } catch {}
    }
    img.src = cover
    return () => { img.onload = null }
  }, [cover])
  return <div ref={ref} className="glow" style={{ '--tone': tone } as React.CSSProperties} aria-hidden="true" />
}
