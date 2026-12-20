import pkg from '@/package.json'

export const VERSION: string = pkg.version
const HOME = 'favas1177/bwf-dm', FILE = 'update-bwf-dm.yml'

// 1.10.0 is newer than 1.9.3. Anything that isn't a plain version counts as no news.
export function isNewer(latest: unknown, mine: string = VERSION): boolean {
  const read = (v: unknown) => (typeof v === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(v) ? v.split('.').map(Number) : null)
  const a = read(latest), b = read(mine)
  if (!a || !b) return false
  const i = a.findIndex((n, k) => n !== b[k])
  return i >= 0 && a[i] > b[i]
}

// The newest version on GitHub, or null. Says nothing about this site.
export async function latestVersion(fetchImpl: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl(`https://raw.githubusercontent.com/${HOME}/main/package.json`, { signal: AbortSignal.timeout(5000), cache: 'no-store' })
    const { version } = (await res.json()) as { version?: unknown }
    return res.ok && typeof version === 'string' && isNewer(version, '0.0.0') ? version : null
  } catch {
    return null
  }
}

// Vercel makes a copy of the code that GitHub doesn't connect to the original, so "Sync fork" isn't there. This small
// GitHub job does the same. It only runs when the owner adds it or starts it. .github is left alone: jobs may not change it.
export const UPDATER = `name: Update BWF-DM
on:
  workflow_dispatch:
  push:
    paths: ['.github/workflows/${FILE}']
permissions:
  contents: write
jobs:
  update:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - run: |
          git fetch --depth 1 https://github.com/${HOME} main
          git rm -rq --ignore-unmatch -- . ':!.github'
          git checkout FETCH_HEAD -- . ':!.github'
          git config user.name "$GITHUB_ACTOR"
          git config user.email "$GITHUB_ACTOR_ID+$GITHUB_ACTOR@users.noreply.github.com"
          git diff --cached --quiet && echo "Already the newest version" && exit 0
          git commit -qm "Update BWF-DM" && git push
`

// Links into the owner's own copy on GitHub, or null when Vercel didn't say where that is.
export function updateLinks(owner = process.env.VERCEL_GIT_REPO_OWNER, repo = process.env.VERCEL_GIT_REPO_SLUG, branch = process.env.VERCEL_GIT_COMMIT_REF) {
  if (!owner || !repo || `${owner}/${repo}` === HOME) return null
  const base = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
  return { add: `${base}/new/${encodeURIComponent(branch || 'main')}?${new URLSearchParams({ filename: `.github/workflows/${FILE}`, value: UPDATER })}`, run: `${base}/actions/workflows/${FILE}` }
}
export const GUIDE = `https://github.com/${HOME}/blob/main/docs/setup-guide.md#updating`
