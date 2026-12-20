# BWF-DM

Someone comments your keyword on your Instagram reel or Facebook Page. They get your link in a DM. Free, open source, and running on your own accounts.

A free tool by [@buildwithfavas](https://www.instagram.com/buildwithfavas/).

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Ffavas1177%2Fbwf-dm&project-name=bwf-dm&repository-name=bwf-dm&env=APP_PASSWORD&envDescription=Make%20up%20a%20password%20of%20at%20least%2010%20characters.%20You%20log%20in%20with%20it.&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%7D%5D)

![The home page: DMs per day and your automations](docs/images/home.jpg)

## What it does

- **Comments, story replies and DMs.** One keyword works in all three, or only where you want it.
- **Instagram and Facebook.** Connect your Facebook Page too, and one automation answers on both. Each video shows once, tagged IG, FB or both.
- **Ready before you post.** Choose “My next reel”, go live and post as usual. The automation attaches itself, on Facebook too.
- **A keyword per reel,** or one for every post. Give an automation several, like `build, kit, link`. Any language, Malayalam included.
- **No spam.** One DM per person a day, if you want, and DMs can need the keyword on its own so chats are left alone.
- **Easy to build.** Five simple questions, one per screen, and you’re live. Made for phones.
- **Let them choose.** Ask “Which one do you need?” with up to 3 buttons. Each sends only its own link, and typing the answer works too.
- **A button in the DM.** They tap it, then get the link. Or send the link straight away.
- **Try it first.** Test with your second account before anyone else gets a DM.
- **End dates.** Stop on Sunday at 9, and tell latecomers it’s over.
- **Recipes.** Share your setup as a code or a picture. Others load it and add their own links.
- **Followers only, if you want.** People who don't follow you are asked to, then tap again.
- **Collect what you need.** Ask for an email, a phone number or anything else before the link. See it all under People, filter by keyword, reel or date, and download it.
- **See who opens it.** Counts real people, not link previews.
- **Public replies that rotate,** so your comments don't look copy-pasted.
- **Catch-up.** Added the keyword after the reel took off? Find everyone from the last 7 days who missed out, and send them all a DM.
- **Analytics.** DMs per day, where people drop off, your best reels and keywords, your busiest hours, and why anything failed.
- **Phone alerts.** It checks itself every morning and tells you if something stopped working.

It uses Meta's official APIs. You never give anyone your Instagram or Facebook password.

![An automation in plain words, with the chat beside it](docs/images/editor.jpg)

<p>
  <img src="docs/images/editor-phone.jpg" width="270" alt="The editor on a phone">
  <img src="docs/images/results-phone.jpg" width="270" alt="How many people chose each button">
</p>

On your phone, open your site and choose **Add to Home Screen**. It then opens like an app.

## Set it up

You need a public Instagram **professional** account, a second account to test with, a computer, and free accounts at [Vercel](https://vercel.com), [GitHub](https://github.com) and [Meta for Developers](https://developers.facebook.com).

1. **Deploy.** The button copies the code, creates the database and asks for one password you make up.
2. **Open your new site** and claim it with that password.
3. **Follow the Setup page.** It takes you through Meta one step at a time, checks what you paste and ticks each step when it works.
4. **Add Facebook** if you want it, under **Account → Facebook Page**.

You don't need to write code, and you don't need Meta's App Review for your own account.

The [setup guide](docs/setup-guide.md) has every step in detail, and what to do when something goes wrong.

Vercel's free plan is for non-commercial use. Check their terms if you sell through it.

## Limits set by Meta

- One DM per comment, within 7 days of the comment
- About 750 comment DMs an hour. Anyone over that can be reached with catch-up.
- After someone writes to you or taps a button, you can message them for 24 hours
- Button text is 20 characters at most
- On Facebook: Pages only, no personal profiles. Apps can't see who follows a Page, so "Followers only" is skipped there

## Updating

Your site tells you under **Account** when a new version is out, and gives you a button to get it. Your automations, messages and lists stay. [How it works](docs/setup-guide.md#updating).

## Run it on your computer

```
npm install
cp .env.example .env.local
npm run dev
npm run check
```

Built with Next.js and Supabase. The Instagram logic is in `lib/ig/`, the Facebook part in `lib/fb/`.

## Security and contributing

Found a security problem? See [SECURITY.md](SECURITY.md). Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Use it, change it, share it.
