import type { Post } from '@/lib/types'

export function Thumb({ post, any }: { post?: Pick<Post, 'thumbnail_url'> | null; any?: string }) {
  if (any) return <div className="thumb any"><span>{any}</span></div>
  if (!post?.thumbnail_url) return <div className="thumb" aria-hidden="true" />
  // eslint-disable-next-line @next/next/no-img-element
  return <div className="thumb"><img src={post.thumbnail_url} alt="" referrerPolicy="no-referrer" loading="lazy" decoding="async" /></div>
}
