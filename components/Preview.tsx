import { keywordsOf } from '@/lib/ig/match'
import type { Post } from '@/lib/types'
import type { Draft } from './RuleEditor'
import { Thumb } from './Thumb'

// The conversation as the other person sees it.
export function Preview({ v, post, username, host }: { v: Draft; post: Post | null; username: string; host: string }) {
  const me = username || 'you', keyword = keywordsOf(v.keyword)[0] ?? 'keyword', button = v.button_label.trim()
  const reply = v.public_reply.split('\n').map((l) => l.trim()).find(Boolean)
  const link = <u>{v.track_clicks ? `${host}/go/x7Kp2mQa` : v.delivery_url.replace(/^https?:\/\//, '') || 'your link'}</u>
  return (
    <aside className="phone" aria-label="Preview">
      <header><i aria-hidden="true" />{me}</header>
      {v.on_comment ? (
        <div className="on-post">
          <Thumb post={post} any={post ? undefined : 'Your reel'} />
          <div>
            <p><b>someone</b> {keyword}</p>
            {reply ? <p><b>{me}</b> {reply}</p> : null}
          </div>
        </div>
      ) : null}
      <div className="chat">
        {v.on_comment ? null : <p className="bubble them">{keyword}</p>}
        <p className="bubble">
          {v.dm_text || 'Your message'}
          {button ? <span className="tap">{button}</span> : <>{'\n\n'}{link}</>}
        </p>
        {button ? (
          <>
            <p className="bubble them">{button}</p>
            {v.require_follow ? (
              <>
                <p className="hint">If they don’t follow you yet</p>
                <p className="bubble">{v.follow_text || `Follow @${me} first, then tap the button below and I will send it right away 👇`}<span className="tap">I followed ✅</span></p>
                <p className="hint">Once they follow</p>
              </>
            ) : null}
            {v.ask_email ? (
              <>
                <p className="bubble">{v.email_text || 'Last step: what’s your email? Type it here and I’ll send the link right away.'}</p>
                <p className="bubble them">me@example.com</p>
              </>
            ) : null}
            <p className="bubble">{v.delivery_text ? <>{v.delivery_text}{'\n\n'}</> : null}{link}</p>
          </>
        ) : null}
      </div>
    </aside>
  )
}
