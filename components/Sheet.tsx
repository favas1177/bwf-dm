'use client'

import { useEffect, useRef } from 'react'
import { Icon } from './Icon'

// A panel that slides up on a phone and sits in the middle on a computer. The browser handles focus and the Esc key.
export function Sheet({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { if (!ref.current?.open) ref.current?.showModal() }, [])
  return (
    <dialog ref={ref} className="sheet" aria-labelledby="sheet-title" onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current?.close() }}>
      <div className="sheet-in">
        <header><h2 id="sheet-title">{title}</h2><button type="button" className="round" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" size={20} /></button></header>
        <div className="sheet-body">{children}</div>
        <div className="sheet-foot">{foot ?? <button type="button" className="btn" onClick={() => ref.current?.close()}>Done</button>}</div>
      </div>
    </dialog>
  )
}

export function Toggle({ on, set, title, hint, icon, tint }: { on: boolean; set: (on: boolean) => void; title: string; hint?: string; icon?: React.ReactNode; tint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} className="row" onClick={() => set(!on)}>
      {icon ? <span className="tile" style={{ background: tint }}>{icon}</span> : null}
      <span className="row-text"><b>{title}</b>{hint ? <small>{hint}</small> : null}</span>
      <i className="sw" aria-hidden="true" />
    </button>
  )
}
