// One device (FR-AST-02): what opens when someone scans its QR label.
// Reads the local copy, so it also works offline.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../offline/db.js'
import { canEditAssets, useCurrentUser } from '../mocks/mockAuth.js'
import { PendingMark } from '../offline/PendingMark.jsx'
import { statusWithPending } from '../offline/ticketActions.js'
import { Warranty } from './AssetList.jsx'

const day = (iso) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

export function AssetPage() {
  const { tag } = useParams()
  const user = useCurrentUser()
  const data = useLiveQuery(async () => {
    const asset = await db.assets.where('tag').equals(tag).first()
    return {
      tag,
      asset,
      downloaded: Boolean(await db.meta.get('lastRefresh')),
      location: asset && await db.locations.get(asset.locationId),
      tickets: asset ? await db.tickets.where('assetId').equals(asset.id).toArray() : [],
    }
  }, [tag])

  // The second check avoids showing the previous device for a moment.
  if (!data || data.tag !== tag) return <p className="ds-muted">Loading…</p>
  const { asset, downloaded, location, tickets } = data
  if (!asset) {
    // A phone scanning its first label has no data yet. That is not "not found".
    return downloaded
      ? <p>No device with tag {tag}. Check the label, or <Link to="/scan">scan it again</Link>.</p>
      : <p role="status">Getting the device details. If this stays here, check your connection.</p>
  }

  const isStaff = user.role !== 'requester'
  // A requester only sees their own tickets (FR-ACC-02).
  const shown = tickets
    .filter((t) => isStaff || t.requesterId === user.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <section>
      <div className="ds-row ds-row--between">
        <h2 style={{ marginTop: 0 }}>{asset.tag}</h2>
        <span className="ds-chip">{asset.status}</span>
      </div>

      <div className="ds-card">
        <h3 className="ds-card__title">{asset.type} · {asset.model}</h3>
        <div className="ds-field-grid">
          <Detail name="Location">
            {location ? `${location.name} (${location.building}, ${location.room})` : 'Unknown'}
          </Detail>
          {isStaff && (
            <>
              <Detail name="Serial">{asset.serial}</Detail>
              <Detail name="Custodian">{asset.custodian}</Detail>
              <Detail name="Warranty"><Warranty end={asset.warrantyEnd} /></Detail>
            </>
          )}
        </div>
        <div className="ds-actions" style={{ marginTop: 'var(--ds-space-5)' }}>
          {asset.status === 'Retired'
            ? <p className="ds-muted">This device is retired, so faults can no longer be reported.</p>
            : <Link className="ds-btn" to={`/assets/${asset.tag}/report`}>Report a fault</Link>}
          {canEditAssets(user) && (
            <>
              <Link className="ds-btn ds-btn--secondary" to={`/assets/${asset.tag}/edit`}>Edit</Link>
              <Link className="ds-btn ds-btn--secondary" to={`/labels?tag=${asset.tag}`}>Print label</Link>
            </>
          )}
        </div>
      </div>

      <h3 style={{ marginTop: 'var(--ds-space-6)' }}>{isStaff ? 'Fault history' : 'Your reports for this device'}</h3>
      {shown.length === 0 && (
        <p className="ds-muted">{isStaff ? 'No faults reported.' : 'You have not reported a fault on this device.'}</p>
      )}
      <div className="ds-stack">
        {shown.map((t) => <Fault key={t.id} ticket={t} />)}
      </div>
    </section>
  )
}

function Detail({ name, children }) {
  return (
    <div>
      <div className="ds-label">{name}</div>
      <div>{children}</div>
    </div>
  )
}

// One past or current fault, with what was done about it.
function Fault({ ticket }) {
  const data = useLiveQuery(async () => ({
    updates: await db.ticketUpdates.where('ticketId').equals(ticket.id).sortBy('deviceTime'),
    users: await db.users.toArray(),
  }), [ticket.id])
  const steps = data?.updates.filter((u) => u.type !== 'created') ?? []

  return (
    <article className={ticket._pending ? 'ds-card ds-ticket ds-ticket--pending' : 'ds-card'}>
      <div className="ds-row ds-row--between">
        <b>{ticket.reference ?? 'Not sent yet'}</b>
        {ticket._pending
          ? <PendingMark row={ticket} />
          : <span className="ds-chip">{statusWithPending(ticket, data?.updates ?? [])}</span>}
      </div>
      <p>{ticket.description}</p>
      <p className="ds-timestamp">Reported {day(ticket.createdAt)}</p>
      {ticket.photoCount > 0 && !ticket._pending && <Photos ticket={ticket} />}
      {steps.length > 0 && (
        <ol className="ds-timeline">
          {steps.map((u) => (
            <li className="ds-timeline__item" key={u.id}>
              {u.newStatus && <div>{u.oldStatus} → {u.newStatus}</div>}
              {u.note && <div>{u.note}</div>}
              <div className="ds-timestamp">
                {day(u.deviceTime)} · {data.users.find((p) => p.id === u.authorId)?.name ?? 'Unknown'}
              </div>
              <PendingMark row={u} />
            </li>
          ))}
        </ol>
      )}
    </article>
  )
}

// Photos are large, so they are only downloaded when someone asks for them.
function Photos({ ticket }) {
  const [photos, setPhotos] = useState(null)
  const [failed, setFailed] = useState(false)

  async function load() {
    setFailed(false)
    try {
      const res = await fetch(`/api/ticketPhotos?ticketId=${encodeURIComponent(ticket.id)}`)
      if (!res.ok) throw new Error()
      setPhotos(await res.json())
    } catch {
      setFailed(true)
    }
  }

  if (photos) {
    return (
      <div className="ds-row">
        {photos.map((p, i) => <img className="ds-photo" key={p.id} src={p.data} alt={`Photo ${i + 1} of ${ticket.reference}`} />)}
      </div>
    )
  }
  return (
    <>
      <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={load}>
        Show {ticket.photoCount} {ticket.photoCount === 1 ? 'photo' : 'photos'}
      </button>
      {failed && <p className="ds-muted">Connect to see the photos.</p>}
    </>
  )
}
