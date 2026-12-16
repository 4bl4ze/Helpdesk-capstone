// Printable QR label sheet (FR-AST-02). Uses the designers' A4 label layout.
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../offline/db.js'
import { canEditAssets, useCurrentUser } from '../mocks/mockAuth.js'
import { isLocalOnly } from './assetLink.js'
import { QrCode } from './QrCode.jsx'

export function LabelSheet() {
  const user = useCurrentUser()
  const [params] = useSearchParams()
  const onlyTag = params.get('tag') // set by the "Label" link in the register
  const data = useLiveQuery(async () => ({
    assets: await db.assets.orderBy('tag').toArray(),
    locations: await db.locations.toArray(),
  }), [])
  const [picked, setPicked] = useState(null) // null = nothing changed by hand yet

  if (!canEditAssets(user)) return <p>Only the asset officer or IT manager can print labels.</p>
  if (!data) return <p className="ds-muted">Loading…</p>

  const { assets, locations } = data
  // To begin with: the one asked for, or every device still in use.
  const chosen = picked ?? new Set(
    assets.filter((a) => (onlyTag ? a.tag === onlyTag : a.status !== 'Retired')).map((a) => a.tag))
  const toPrint = assets.filter((a) => chosen.has(a.tag))

  function toggle(tag) {
    const next = new Set(chosen)
    if (!next.delete(tag)) next.add(tag)
    setPicked(next)
  }

  return (
    <section>
      <div className="ds-no-print">
        <div className="ds-row ds-row--between">
          <h2 style={{ marginTop: 0 }}>QR labels</h2>
          <button className="ds-btn" disabled={toPrint.length === 0} onClick={() => window.print()}>
            Print {toPrint.length} {toPrint.length === 1 ? 'label' : 'labels'}
          </button>
        </div>

        {isLocalOnly() && (
          <div className="ds-notice ds-notice--warn">
            <div>
              Test labels only. These codes open on this computer but not on a phone.
              Set the hosted address in assetLink.js before printing the final labels.
            </div>
          </div>
        )}

        <fieldset className="ds-card">
          <legend className="ds-label">Devices to print</legend>
          <div className="ds-row">
            <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setPicked(new Set(assets.map((a) => a.tag)))}>Select all</button>
            <button className="ds-btn ds-btn--ghost ds-btn--sm" onClick={() => setPicked(new Set())}>Select none</button>
          </div>
          <div className="ds-field-grid">
            {assets.map((a) => (
              <label className="ds-check" key={a.id}>
                <input type="checkbox" checked={chosen.has(a.tag)} onChange={() => toggle(a.tag)} />
                <span>{a.tag} · {a.type}{a.status === 'Retired' && ' (retired)'}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <h3 style={{ marginTop: 'var(--ds-space-6)' }}>Preview</h3>
      </div>

      {toPrint.length === 0 && <p className="ds-empty ds-no-print">Choose at least one device.</p>}
      <div className="ds-labels">
        {toPrint.map((a) => (
          <div className="ds-label-card" key={a.id}>
            <div className="ds-label-card__tag">{a.tag}</div>
            <div className="ds-label-card__qr"><QrCode tag={a.tag} /></div>
            <div className="ds-label-card__foot">
              {a.type} · {locations.find((l) => l.id === a.locationId)?.name ?? 'Unknown location'}
              <br />Scan to view history or report a fault
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
