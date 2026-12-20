import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Editor } from '@/components/Editor'
import { Glow } from '@/components/Glow'
import { Icon } from '@/components/Icon'
import { Thumb } from '@/components/Thumb'
import { fromRule } from '@/lib/draft'
import { editorData } from '@/lib/editor-data'
import { isWaiting, reelLabel } from '@/lib/next-reel'
import { keywordsOf, titleOf } from '@/lib/ig/match'

export const metadata: Metadata = { title: 'Automation' }

export default async function RulePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ saved?: string }> }) {
  const id = Number((await params).id), { saved } = await searchParams
  if (!Number.isSafeInteger(id) || id < 1) notFound()
  const { rules, posts, username, tester, facebook } = await editorData()
  const rule = rules.find((r) => r.id === id)
  if (!rule) notFound()
  const post = posts.find((p) => p.media_id === rule.media_id), word = keywordsOf(rule.keyword)[0]

  if (saved === 'live' && rule.active) {
    return (
      <div className="live focus">
        <Glow />
        <Link className="round" href="/" aria-label="Back to Home"><Icon name="close" /></Link>
        <div className="live-in">
          {rule.on_comment ? <Thumb post={post ?? posts[0]} any={isWaiting(rule) ? 'Next reel' : posts.length ? undefined : 'Your reel'} /> : <span className="thumb chat"><Icon name="home" size={54} /></span>}
          <h1>{isWaiting(rule) ? <>{word} is ready</> : <>{word} is live</>}</h1>
          {isWaiting(rule) && rule.on_comment ? <p>Now post your reel as usual. The first new one gets this by itself{rule.on_instagram !== false && rule.on_facebook ? ', and so does its Facebook copy' : ''}.</p> : <><p>Everyone who {rule.on_comment ? 'comments' : 'sends'} it now gets your DM.</p>
          <p>{rule.on_comment ? `Comment “${word}” from another account and watch the DM arrive.` : `Send “${word}” as a ${rule.on_dm ? 'DM' : 'story reply'} from another account and watch the answer arrive.`}</p></>}
        </div>
        <div className="feet"><Link className="btn quiet" href={`/rules/${id}/share`}><Icon name="share" size={20} />Share</Link><Link className="btn" href="/">Done</Link></div>
      </div>
    )
  }

  return (
    <Editor key={id} id={id} start={fromRule(rule)} active={rule.active} testing={rule.testing} tested={saved === 'test' && rule.testing} posts={posts} username={username} tester={tester} facebook={facebook}
      list={<nav className="others" aria-label="Your automations">{rules.map((r) => (
        <Link key={r.id} href={`/rules/${r.id}`} aria-current={r.id === id ? 'page' : undefined}>
          {r.on_comment !== false ? <Thumb post={posts.find((p) => p.media_id === r.media_id)} any={reelLabel(r)?.replace(' reel', '')} /> : <span className="thumb chat"><Icon name="home" size={18} /></span>}
          <span><b>{titleOf(r.keyword)}</b><small>{r.active ? 'Live' : r.testing ? 'Testing' : 'Off'}</small></span>
        </Link>
      ))}</nav>} />
  )
}
