import type { Metadata } from 'next'
import { Legal, legalInfo } from '@/components/Legal'

export const metadata: Metadata = { title: 'Privacy policy', description: 'How this reply app uses your information.', robots: { index: true, follow: true } }
export const dynamic = 'force-dynamic'

export default async function PrivacyPage() {
  const { owner, email } = await legalInfo()
  const mail = <a href={`mailto:${email}`}>{email}</a>
  return (
    <Legal title="Privacy policy" ready={Boolean(owner && email)}>
      <p>This policy covers the Instagram and Facebook reply app run by <strong>{owner}</strong> (“we”). When you comment a keyword on one of our posts, or send it to us in a message, the app sends you the link you asked for, using Meta’s official APIs.</p>

      <h2>What we collect</h2>
      <p>Only what Instagram or Facebook gives us when you comment on our posts, message us or tap a button in our messages:</p>
      <ul>
        <li>Your username or name, and the user ID Instagram or Facebook gives our app</li>
        <li>The ID of your comment, the post you commented on and the keyword you used</li>
        <li>Your email address, if we ask for it and you choose to send it</li>
        <li>The date and time, whether you opened our link, and whether our message was delivered</li>
      </ul>
      <p>The app reads your comment or message to look for a keyword, but doesn’t store its text. If we ask you to follow us first, Instagram tells the app whether you do. If we ask you for something before sending the link, such as your email address, phone number or city, we keep the answer you type. We never see your password or messages with other people.</p>

      <h2>How we use it</h2>
      <ul>
        <li>To send you the link or file you asked for, and reply to your comment</li>
        <li>To avoid sending you the same message twice</li>
        <li>To contact you about what you asked for, if you gave us your email address or phone number</li>
        <li>To fix delivery problems and see which posts are useful</li>
      </ul>
      <p>We don’t sell your information or use it for advertising.</p>

      <h2>Where it’s kept, and for how long</h2>
      <p>Records are stored in a private database hosted by Supabase, and the app runs on Vercel. Both process data only to run this service. Meta handles your comments and messages under its <a href="https://privacycenter.instagram.com/policy">own privacy policy</a>. We delete records after 12 months. Email addresses, phone numbers and other answers you gave us stay until you ask us to delete them.</p>

      <h2>Your choices</h2>
      <p>You can ask for a copy of your records, or ask us to correct or delete them, by emailing {mail}. See <a href="/data-deletion">how to delete your data</a>. To stop messages, don’t comment our keywords, or block the account on Instagram or Facebook.</p>

      <h2>Children</h2>
      <p>This app isn’t meant for children under 13, or the minimum age for Instagram or Facebook in your country.</p>

      <h2>Contact</h2>
      <p>{owner}, {mail}</p>
    </Legal>
  )
}
