// Report a fault (FR-TKT-01). Opened from a device's page with its details
// filled in, or from the menu for a fault without a labelled device.
// Works offline: the ticket is saved on the phone and sent later.
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useCurrentUser } from '../mocks/mockAuth.js'
import { RESPONSE_TARGETS } from '../mocks/slaTargets.js'
import { db } from '../offline/db.js'
import { PendingMark } from '../offline/PendingMark.jsx'
import { shrinkPhoto } from '../offline/photo.js'
import { useSyncState } from '../offline/SyncStatus.jsx'
import { createTicket } from '../offline/ticketActions.js'
import { MAX_PHOTOS, PRIORITIES } from '../offline/ticketRules.js'

const SAVED_OFFLINE = 'Saved on this device. It sends when you are back online.'

export function ReportPage() {
  const { tag } = useParams() // no tag = no labelled device
  const user = useCurrentUser()
  const data = useLiveQuery(async () => {
    const asset = tag ? await db.assets.where('tag').equals(tag).first() : null
    return {
      tag,
      asset,
      downloaded: Boolean(await db.meta.get('lastRefresh')),
      categories: await db.categories.toArray(),
      locations: await db.locations.toArray(),
      tickets: asset ? await db.tickets.where('assetId').equals(asset.id).toArray() : [],
    }
  }, [tag])

  if (!data || data.tag !== tag) return <p className="ds-muted">Loading…</p>
  if (!data.downloaded) return <p role="status">Getting the form ready. If this stays here, check your connection.</p>
  if (tag && !data.asset) return <p>No device with tag {tag}. <Link to="/report">Report a fault without a device</Link></p>
  if (data.asset?.status === 'Retired') return <p>{tag} is retired, so faults can no longer be reported.</p>
  // The key gives each device and person a fresh form; a background refresh
  // does not wipe what the person is typing.
  return <ReportForm key={`${user.id} ${tag}`} user={user} {...data} />
}

function ReportForm({ user, asset, categories, locations, tickets }) {
  const offline = useSyncState() === 'offline'
  const [values, setValues] = useState(() => {
    const category = categories.find((c) => c.name === asset?.type) // a projector: "Projector"
    return {
      categoryId: category?.id ?? '',
      locationId: asset?.locationId ?? '',
      priority: category?.defaultPriority ?? 'Medium',
      description: '',
    }
  })
  const [urgencyChosen, setUrgencyChosen] = useState(false)
  const [photos, setPhotos] = useState([])
  const [readingPhoto, setReadingPhoto] = useState(false)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)
  const [sentId, setSentId] = useState(null)

  if (sentId) return <Sent id={sentId} asset={asset} />

  // A requester's phone only holds their own tickets, so this cannot show
  // them somebody else's report (FR-ACC-02).
  const open = tickets.find((t) =>
    !t._refused && !['Resolved', 'Closed'].includes(t.status) && (user.role !== 'requester' || t.requesterId === user.id))

  function chooseCategory(id) {
    const usual = categories.find((c) => c.id === id)?.defaultPriority
    setValues({ ...values, categoryId: id, priority: urgencyChosen || !usual ? values.priority : usual })
  }

  async function addPhoto(event) {
    const file = event.target.files[0]
    event.target.value = '' // so the same photo can be chosen again
    if (!file) return
    setErrors({ ...errors, photos: '' })
    setReadingPhoto(true)
    try {
      const photo = await shrinkPhoto(file)
      setPhotos((list) => [...list, photo].slice(0, MAX_PHOTOS))
    } catch {
      setErrors((now) => ({ ...now, photos: 'That photo could not be used. Try another one.' }))
    } finally {
      setReadingPhoto(false)
    }
  }

  async function send(event) {
    event.preventDefault()
    setProblem('')
    setErrors({})
    setSaving(true)
    try {
      setSentId(await createTicket(user, { ...values, assetId: asset?.id, photos }))
    } catch (err) {
      setErrors(err.fieldErrors ?? {})
      setProblem(err.fieldErrors ? err.message : 'This device could not save the report. Free some space or remove a photo, then try again.')
      setSaving(false)
    }
  }

  const invalid = (name) => ({
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `report-${name}-error` : undefined,
  })
  const error = (name) => errors[name] && <p className="ds-error" id={`report-${name}-error`}>{errors[name]}</p>

  return (
    <form onSubmit={send} noValidate>
      <h2 style={{ marginTop: 0 }}>Report a fault</h2>
      {problem && <div className="ds-notice ds-notice--error" role="alert"><div>{problem}</div></div>}

      <div className="ds-card ds-row ds-row--between">
        {asset
          ? <div><b>{asset.tag}</b> · {asset.type}<div className="ds-card__meta">{asset.model}</div></div>
          : <div>No device chosen</div>}
        <Link className="ds-btn ds-btn--ghost ds-btn--sm" to="/scan">{asset ? 'Change' : 'Scan a label'}</Link>
      </div>

      {open && (
        <div className="ds-notice ds-notice--warn" style={{ marginTop: 'var(--ds-space-4)' }}>
          <div>
            There is already an open ticket{open.reference && <b> {open.reference}</b>} for this device.
            Send only if this is a different fault.
          </div>
        </div>
      )}

      <label className="ds-label" htmlFor="report-category">Category</label>
      <select className="ds-select" id="report-category" value={values.categoryId}
        onChange={(e) => chooseCategory(e.target.value)} {...invalid('categoryId')}>
        <option value="">Choose…</option>
        {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
      </select>
      {error('categoryId')}

      <label className="ds-label" htmlFor="report-location">Location</label>
      <select className="ds-select" id="report-location" value={values.locationId}
        onChange={(e) => setValues({ ...values, locationId: e.target.value })} {...invalid('locationId')}>
        <option value="">Choose…</option>
        {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.building}, {l.room})</option>)}
      </select>
      {error('locationId')}

      <span className="ds-label" id="report-urgency">How urgent? (time to first response)</span>
      <div className="ds-seg" role="group" aria-labelledby="report-urgency">
        {PRIORITIES.map((p) => (
          <button type="button" className="ds-seg__option" key={p} aria-pressed={values.priority === p}
            onClick={() => { setUrgencyChosen(true); setValues({ ...values, priority: p }) }}>
            {p}<small>{RESPONSE_TARGETS[p]}</small>
          </button>
        ))}
      </div>
      {error('priority')}

      <label className="ds-label" htmlFor="report-description">What is wrong?</label>
      <textarea className="ds-textarea" id="report-description" rows="3" value={values.description}
        onChange={(e) => setValues({ ...values, description: e.target.value })} {...invalid('description')} />
      {error('description')}

      <span className="ds-label">Photos (optional, up to {MAX_PHOTOS})</span>
      <div className="ds-upload">
        {Array.from({ length: MAX_PHOTOS }, (_, i) => photos[i]
          ? (
            <button type="button" className="ds-upload__slot ds-upload__slot--filled" key={i}
              style={{ backgroundImage: `url(${photos[i]})` }} aria-label={`Remove photo ${i + 1}`}
              onClick={() => setPhotos(photos.filter((_, n) => n !== i))}>
              <span className="ds-chip">Remove</span>
            </button>
          ) : (
            <label className="ds-upload__slot" key={i}>
              {readingPhoto && i === photos.length ? 'Adding…' : '+ add'}
              <input className="ds-visually-hidden" type="file" accept="image/*" aria-label={`Add photo ${i + 1}`}
                disabled={readingPhoto} onChange={addPhoto} />
            </label>
          ))}
      </div>
      {error('photos')}

      <div className="ds-sticky-actions" style={{ marginTop: 'var(--ds-space-5)' }}>
        <button className="ds-btn ds-btn--block" disabled={saving || readingPhoto}>{saving ? 'Saving…' : 'Send ticket'}</button>
        {offline && <p className="ds-help" style={{ textAlign: 'center' }}>You are offline. This will be saved on this device and sent when you are back online.</p>}
      </div>
    </form>
  )
}

// Follows the ticket live: first "saved", then its real reference number.
function Sent({ id, asset }) {
  const offline = useSyncState() === 'offline'
  const ticket = useLiveQuery(() => db.tickets.get(id), [id])
  if (!ticket) return <p className="ds-muted">Saving…</p>
  return (
    <section>
      <h2 style={{ marginTop: 0 }}>{ticket._pending ? 'Report saved' : 'Report sent'}</h2>
      <div className={ticket._pending ? 'ds-card ds-ticket ds-ticket--pending' : 'ds-card'} role="status">
        <div className="ds-row ds-row--between">
          <b>{ticket.reference ?? 'Not sent yet'}</b>
          {ticket._pending ? <PendingMark row={ticket} /> : <span className="ds-chip">{ticket.status}</span>}
        </div>
        <p>{ticket.description}</p>
        <p className="ds-muted">
          {!ticket._pending && 'IT has your report. Quote this number if you contact them.'}
          {ticket._pending && !ticket._refused && (offline ? SAVED_OFFLINE : 'Sending…')}
          {ticket._refused && 'The server did not accept this report. Open "Not accepted" to see why.'}
        </p>
      </div>
      <div className="ds-actions" style={{ marginTop: 'var(--ds-space-4)' }}>
        {asset && <Link className="ds-btn" to={`/assets/${asset.tag}`}>Back to {asset.tag}</Link>}
        <Link className="ds-btn ds-btn--secondary" to="/scan">Scan another label</Link>
      </div>
    </section>
  )
}
