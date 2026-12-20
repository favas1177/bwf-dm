import { appsOf } from '@/lib/fb/pair'
import type { Post } from '@/lib/types'

export function Thumb({ post, any }: { post?: Pick<Post, 'thumbnail_url'> | null; any?: string }) {
  if (any) return <div className="thumb any"><span>{any}</span></div>
  if (!post?.thumbnail_url) return <div className="thumb" aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element
  return <div className="thumb"><img src={post.thumbnail_url} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /></div>
}

// IG, FB or both: where this video was posted.
export function Tags({ post }: { post: Pick<Post, 'media_type' | 'fb_ids'> }) {
  const on = appsOf(post)
  return <span className="tags">{on.instagram ? <abbr title="Instagram">IG</abbr> : null}{on.facebook ? <abbr title="Facebook">FB</abbr> : null}</span>
}
