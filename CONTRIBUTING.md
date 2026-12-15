# Contributing

Ideas and fixes are welcome. For anything bigger than a small fix, open an issue first so we can agree on it.

```
npm install
npm run check   # types and tests
npm run dev
```

- Write a test for every change in `lib/`.
- Keep it light: no new packages unless there's no reasonable way around it.
- It has to work on Vercel's free plan and Supabase's free plan.
- `supabase/setup.sql` must stay safe to run again on a database that's in use.
- Write for creators, not developers: short sentences, no jargon.

[AGENTS.md](AGENTS.md) explains where things are.
