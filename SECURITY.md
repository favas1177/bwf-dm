# Security

Found a way to read someone's data, skip the login or send messages you shouldn't be able to? Please **don't open a public issue**. Use **Security → Report a vulnerability** on this repository, or email contact@buildwithfavas.com. You'll get an answer within a week.

Fixes go into the newest version only, so keep your copy up to date.

## How your copy protects you

- Only the owner can log in and read anything. Row-level security enforces it in the database, not just on the pages.
- Your Instagram and Facebook tokens and your app secret are encrypted in your own database. The key never leaves Vercel.
- Every event is checked against Meta's signature before anything happens.
- The browser only runs this site's own code, and scripts can't read your login.

## Keep yours safe

- Never share `SUPABASE_SECRET_KEY`, `POSTGRES_URL`, `APP_PASSWORD`, your Instagram or Facebook token, or your app secret. Blur them in screenshots and videos.
- If one leaks, make a new one at its source straight away: Supabase, Vercel or Meta.
