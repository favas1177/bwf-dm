import { GUIDE, isNewer, updateLinks, VERSION } from '@/lib/update'

// Says when a new version is out, and how to get it.
export function Update({ latest }: { latest: string | null }) {
  const fresh = isNewer(latest), links = updateLinks()
  return (
    <details className="card pad update" open={fresh}>
      <summary><b>Update</b><small>{fresh ? `Version ${latest} is out. You have ${VERSION}` : `Version ${VERSION}${latest ? ', the newest' : ''}`}</small></summary>
      <p className="muted">Your automations, messages and lists stay.</p>
      {links ? (
        <ol className="todo">
          <li><span>First time? <a href={links.add} target="_blank" rel="noreferrer">Add the updater</a> and click <b>Commit changes</b> on GitHub, twice. It updates straight away.</span></li>
          <li><span>Did that before? <a href={links.run} target="_blank" rel="noreferrer">Run the updater</a>, then click <b>Run workflow</b> twice.</span></li>
          <li><span>Wait a few minutes, then reload this page.</span></li>
        </ol>
      ) : null}
      <a className="link" href={GUIDE} target="_blank" rel="noreferrer">How updating works</a>
    </details>
  )
}
