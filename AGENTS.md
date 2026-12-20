# BWF-DM

Free, self-hosted comment-to-DM tool by @buildwithfavas. One Next.js app on Vercel over Supabase: it receives Meta's webhook, sends the DMs and holds the dashboard. Each creator runs their own copy.

| Task | Go to |
|---|---|
| Instagram logic (matching, DM flow, catch-up, Graph API) | `lib/ig/` (pure parts are tested in `tests/`) |
| Webhook | `lib/webhook.ts` (signature, answer to Meta), `app/api/webhook/route.ts`, then `lib/ig/process.ts` |
| Facebook Page | `lib/fb/`: `connect.ts` (token), `events.ts`, `page.ts` (answers the same calls as Instagram, so `lib/ig/handlers.ts` serves both), `pair.ts` (which reel is which). Its own webhook: `app/api/webhook/facebook/`. Setup: `app/(app)/setup/facebook/` |
| Meta keys and settings (encrypted in the database) | `lib/config.ts` |
| Guided setup | `lib/setup.ts` (which step is next), `app/(app)/setup/`, `app/setup-actions.ts` |
| Daily check and phone alerts | `lib/daily.ts`, `lib/alert.ts` (ntfy.sh), `vercel.json` |
| New versions | `version` in `package.json` (raise it with every release), `lib/update.ts`, `components/Update.tsx`. Vercel's copies have no workflows and aren't forks, so the owner adds the updater once |
| Counted links | `app/go/[code]/route.ts`, `linkFor` in `lib/ig/handlers.ts` |
| Numbers and charts | `lib/report.ts` (maths, tested), `dm_report()` in `supabase/setup.sql`, `components/Columns.tsx` (plain HTML, no script) |
| First login on a fresh site | `lib/claim.ts`, `app/welcome/` |
| Database | `supabase/setup.sql`, run by `scripts/migrate.mjs` before every build. Must stay safe to run again. |
| The editor | `components/Editor.tsx`: one question per screen (`STEPS`), then `check`, the whole automation in plain words. Keep it easy enough for a child: one thing at a time, everything optional under "More options". It works on a `Draft` (`lib/draft.ts`); `app/actions.ts` checks and saves it |
| Choice buttons, typed answers, end dates | `lib/ig/choices.ts`, then `deliver()` in `lib/ig/handlers.ts` |
| Asking for an email, phone number or anything else | `lib/ig/ask.ts`, `handleAnswer()` in `lib/ig/handlers.ts`, table `answers`, page `app/(app)/people/` |
| “My next reel” | `lib/next-reel.ts` (who gets which reel), `attachNext()` and `meetReel()` in `lib/posts.ts`. `next_since` is set while it waits and `media_id` is empty; it must never count as “any reel” |
| Two automations with the same word | `lib/ig/clash.ts` |
| Recipes (sharing an automation) | `lib/recipe.ts`. A pasted recipe is untrusted: `fromRecipe` checks every field. Links never go in. |
| Look | `app/globals.css`: only blue, black, white and grey, dark only, one soft blue light per page. No blur, no video, no UI library. Status and errors are told by words and icons, never by another colour. |

- A new column must be optional everywhere: people deploy before they run `setup.sql`. `saveRule` drops unknown columns, or refuses when the option would change what people get.
- Facebook: a reel keeps its Instagram number everywhere, and `ig_posts.fb_ids` holds its Facebook ones. No follow check, story replies or test mode there (`lib/ig/network.ts`). The commenter is often hidden, so the person is known by `recipient_id` from the DM. `network` is empty for Instagram.
- `getState()` throws on a database error; null only means "never saved". Never treat an error as empty before saving.
- The login check lives in `proxy.ts`. Its matcher must stay exact: a page it doesn't cover is open to anyone.
- Security headers are in `next.config.ts`. A new outside service in the browser needs an entry there.
- Run `npm test` and `npm run build` before committing.
- Never commit `.env.local` or print a secret.
- Anything using `supabaseAdmin()` skips row-level security: check `isOwner()` first if a visitor can trigger it.
- Keep it light: no UI or chart libraries, no Supabase code in the browser. Pages must not wait for Instagram.
- Must work on Vercel's free plan: no jobs more often than once a day, no request over 60 seconds.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
