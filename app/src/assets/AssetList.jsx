// Asset register (FR-AST-01): searchable list of every device.
// Reads the local copy, so it also works offline.
import { useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../offline/db.js'
import { canEditAssets, useCurrentUser } from '../mocks/mockAuth.js'
import { ASSET_STATUSES, warrantyState } from './assetRules.js'

export function AssetList() {
  const user = useCurrentUser()
  const savedMessage = useLocation().state?.message
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const assets = useLiveQuery(() => db.assets.orderBy('tag').toArray(), [])
  const locations = useLiveQuery(() => db.locations.toArray(), [])

  // Requesters reach one device at a time by scanning, not the whole register.
  if (user.role === 'requester') {
    return (
      <section>
        <h2>Asset register</h2>
        <p>The register is for IT staff. To report a faulty device, scan its label.</p>
        <Link className="ds-btn" to="/scan">Scan a device label</Link>
      </section>
    )
  }
  if (!assets || !locations) return <p className="ds-muted">Loading…</p>

  const placeOf = Object.fromEntries(locations.map((l) => [l.id, l]))
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const shown = assets.filter((a) => {
    const place = placeOf[a.locationId]
    const text = [a.tag, a.type, a.model, a.serial, a.custodian, place?.name, place?.building, place?.room]
      .join(' ')
      .toLowerCase()
    return (!status || a.status === status) && words.every((w) => text.includes(w))
  })
  const canEdit = canEditAssets(user)

  return (
    <section>
      <div className="ds-row ds-row--between">
        <h2 style={{ marginTop: 0 }}>Asset register</h2>
        {canEdit && <Link className="ds-btn" to="/assets/new">+ Add device</Link>}
      </div>

      {savedMessage && <div className="ds-notice ds-notice--success" role="status"><div>{savedMessage}</div></div>}

      <div className="ds-field-grid">
        <div>
          <label className="ds-label" htmlFor="asset-search">Search devices</label>
          <input className="ds-input" id="asset-search" type="search" placeholder="Tag, serial, model, room…"
            value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <div>
          <label className="ds-label" htmlFor="asset-status">Status</label>
          <select className="ds-select" id="asset-status" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            {ASSET_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <p className="ds-help" role="status">{shown.length} of {assets.length} devices</p>

      <div className="ds-card ds-table-scroll" style={{ padding: 0 }}>
        <table className="ds-table">
          <thead>
            <tr>
              <th>Tag</th><th>Type / model</th><th>Serial</th><th>Location</th>
              <th>Custodian</th><th>Warranty</th><th>Status</th>
              {canEdit && <th aria-label="Actions" />}
            </tr>
          </thead>
          <tbody>
            {shown.map((a) => (
              <tr key={a.id}>
                <td className="ds-nowrap"><Link to={`/assets/${a.tag}`}><b>{a.tag}</b></Link></td>
                <td>{a.type} · {a.model}</td>
                <td className="ds-tabular ds-nowrap">{a.serial}</td>
                <td>{placeOf[a.locationId]?.name ?? 'Unknown'}</td>
                <td>{a.custodian}</td>
                <td className="ds-nowrap"><Warranty end={a.warrantyEnd} /></td>
                <td><span className="ds-chip">{a.status}</span></td>
                {canEdit && (
                  <td className="ds-nowrap">
                    <Link className="ds-btn ds-btn--ghost ds-btn--sm" to={`/assets/${a.tag}/edit`}
                      aria-label={`Edit ${a.tag}`}>Edit</Link>
                    <Link className="ds-btn ds-btn--ghost ds-btn--sm" to={`/labels?tag=${a.tag}`}
                      aria-label={`Label for ${a.tag}`}>Label</Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {shown.length === 0 && (
          <p className="ds-empty">
            {assets.length ? 'No device matches your search.' : 'No devices on this device yet. Connect once to download the register.'}
          </p>
        )}
      </div>
    </section>
  )
}

export function Warranty({ end }) {
  const state = warrantyState(end)
  if (state === 'none') return <span className="ds-muted">Not recorded</span>
  const date = new Date(end).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' })
  if (state === 'ok') return <span className="ds-tabular">{date}</span>
  return <span className="ds-sla ds-sla--at-risk">{state === 'ended' ? 'Ended' : 'Ends'} {date}</span>
}
