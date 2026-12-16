// Changes saved on this device that the server does not have yet. Opened from
// the badge. Refused changes stay here until the person decides.
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db.js'
import { PendingMark } from './PendingMark.jsx'
import { discard, retry } from './queue.js'
import { syncNow } from './refresh.js'
import { useSyncState } from './SyncStatus.jsx'

export function UnsentPage() {
  const state = useSyncState()
  const items = useLiveQuery(async () => {
    const ops = await db.outbox.orderBy('seq').toArray()
    return Promise.all(ops.map(async (op) => ({ op, ticket: await db.tickets.get(op.ticketId) })))
  }, [])
  if (!items) return <p className="ds-muted">Loading…</p>
  const waiting = items.filter(({ op }) => op.state === 'waiting').length

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Unsent changes</h2>
      {items.length === 0 && <p className="ds-muted">Everything has been sent.</p>}
      {waiting > 0 && state === 'offline' && (
        <div className="ds-notice ds-notice--info">
          <div>
            You are offline. {waiting} {waiting === 1 ? 'change is' : 'changes are'} saved on this device and will send automatically.
          </div>
        </div>
      )}
      <div className="ds-stack">
        {items.map(({ op, ticket }) => (
          <article className="ds-card ds-ticket ds-ticket--pending" key={op.seq}>
            <div className="ds-row ds-row--between">
              <b>{op.kind === 'tickets' ? 'New ticket' : `Update to ${ticket?.reference ?? 'an unsent ticket'}`}</b>
              <PendingMark row={{ _pending: true, _refused: op.state === 'refused' }} />
            </div>
            <p>{op.body.description || [op.body.newStatus && `Change to ${op.body.newStatus}.`, op.body.note].filter(Boolean).join(' ')}</p>
            <p className="ds-timestamp">Written {new Date(op.body.deviceTime).toLocaleString('en-GB')}</p>
            {op.state === 'refused' && (
              <>
                <p className="ds-error">{op.problem}</p>
                <div className="ds-actions">
                  <button className="ds-btn ds-btn--secondary" onClick={() => retry(op.ticketId).then(syncNow)}>Try again</button>
                  <button className="ds-btn ds-btn--ghost" onClick={() => {
                    if (window.confirm('Delete this change? It was never sent, so it cannot be recovered.')) discard(op)
                  }}>Delete</button>
                </div>
              </>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
