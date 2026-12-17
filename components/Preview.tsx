import { Thumb } from './Thumb'

export type Example = { keyword: string; reply: string; asks: string; buttons: string[]; picks: string; answer: string; url: string }

// What the other person sees. Shown beside the login form.
export function Preview({ v }: { v: Example }) {
  return (
    <aside className="phone">
      <div className="on-post"><Thumb any="Your reel" /><div><p><b>someone</b> {v.keyword}</p><p><b>you</b> {v.reply}</p></div></div>
      <div className="chat2">
        <p className="bub">{v.asks}</p>
        <div className="opts">{v.buttons.map((b) => <span key={b} className="opt" aria-pressed={b === v.picks}><span>{b}</span></span>)}</div>
        <p className="bub me">{v.picks}</p>
        <p className="bub">{v.answer}{'\n'}<u>{v.url}</u></p>
      </div>
    </aside>
  )
}
