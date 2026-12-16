// Add or edit one asset (FR-AST-01). Asset officer, or IT manager (section 4.1).
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../offline/db.js'
import { canEditAssets, useCurrentUser } from '../mocks/mockAuth.js'
import { ASSET_FIELDS, ASSET_STATUSES, ASSET_TYPES, checkAsset, cleanAsset } from './assetRules.js'
import { addAsset, editAsset, getAssetHistory } from './assetApi.js'

const EMPTY = { type: '', model: '', serial: '', locationId: '', custodian: '', warrantyEnd: '', status: 'Active' }
const FIELD_NAMES = {
  type: 'Type', model: 'Model', serial: 'Serial', locationId: 'Location',
  custodian: 'Custodian', warrantyEnd: 'Warranty end', status: 'Status',
}

export function AssetFormPage() {
  const { tag } = useParams() // no tag = adding a new device
  const user = useCurrentUser()
  const data = useLiveQuery(async () => ({
    asset: tag ? await db.assets.where('tag').equals(tag).first() : null,
    locations: await db.locations.toArray(),
    users: await db.users.toArray(),
  }), [tag])

  if (!canEditAssets(user)) return <p>Only the asset officer or IT manager can change the register.</p>
  if (!data) return <p className="ds-muted">Loading…</p>
  if (tag && !data.asset) return <p>No device with tag {tag}. <Link to="/assets">Back to the register</Link></p>
  // The key gives each device a fresh form; a background refresh does not
  // wipe what the person is typing.
  return <AssetForm key={tag ?? 'new'} user={user} {...data} />
}

function AssetForm({ user, asset, locations, users }) {
  const navigate = useNavigate()
  // What the form opened with, so we can send only what the person changed.
  const [original] = useState(() =>
    Object.fromEntries(ASSET_FIELDS.map((f) => [f, asset?.[f] ?? EMPTY[f]])))
  const [values, setValues] = useState(original)
  const [errors, setErrors] = useState({})
  const [problem, setProblem] = useState('')
  const [saving, setSaving] = useState(false)

  const field = (name) => ({
    id: `asset-${name}`,
    value: values[name],
    onChange: (e) => setValues({ ...values, [name]: e.target.value }),
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `asset-${name}-error` : undefined,
  })

  async function save(event) {
    event.preventDefault()
    setProblem('')
    const clean = cleanAsset(values)
    // Quick check against the local copy; the server checks again.
    const others = (await db.assets.toArray()).filter((a) => a.id !== asset?.id)
    const found = checkAsset(clean, others)
    setErrors(found)
    if (Object.keys(found).length) return

    const changes = Object.fromEntries(Object.entries(clean).filter(([f, v]) => v !== original[f]))
    if (asset && Object.keys(changes).length === 0) return setProblem('Nothing has changed yet.')

    setSaving(true)
    try {
      const saved = asset ? await editAsset(user, asset.id, changes) : await addAsset(user, clean)
      navigate('/assets', { state: { message: `${saved.tag} ${asset ? 'updated' : 'added to the register'}.` } })
    } catch (err) {
      setErrors(err.fieldErrors ?? {})
      setProblem(err.message)
      setSaving(false)
    }
  }

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>{asset ? `Edit ${asset.tag}` : 'Add a device'}</h2>
      <form className="ds-card" onSubmit={save} noValidate>
        {problem && <div className="ds-notice ds-notice--error" role="alert"><div>{problem}</div></div>}
        {!asset && <p className="ds-help">The tag (AST-0000) is created when you save.</p>}
        <div className="ds-field-grid">
          <Field name="type" errors={errors}>
            <input className="ds-input" list="asset-types" {...field('type')} />
            <datalist id="asset-types">{ASSET_TYPES.map((t) => <option key={t} value={t} />)}</datalist>
          </Field>
          <Field name="model" errors={errors}><input className="ds-input" {...field('model')} /></Field>
          <Field name="serial" errors={errors}>
            <input className="ds-input" autoCapitalize="characters" autoComplete="off" {...field('serial')} />
          </Field>
          <Field name="locationId" errors={errors}>
            <select className="ds-select" {...field('locationId')}>
              <option value="">Choose…</option>
              {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.building}, {l.room})</option>)}
            </select>
          </Field>
          <Field name="custodian" errors={errors}><input className="ds-input" {...field('custodian')} /></Field>
          <Field name="warrantyEnd" errors={errors} hint="Leave blank if there is none.">
            <input className="ds-input" type="date" {...field('warrantyEnd')} />
          </Field>
          <Field name="status" errors={errors}>
            <select className="ds-select" {...field('status')}>
              {ASSET_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
        </div>
        <div className="ds-actions" style={{ marginTop: 'var(--ds-space-5)' }}>
          <button className="ds-btn" disabled={saving}>{saving ? 'Saving…' : 'Save device'}</button>
          <Link className="ds-btn ds-btn--secondary" to="/assets">Cancel</Link>
        </div>
      </form>
      {asset && <EarlierValues asset={asset} locations={locations} users={users} />}
    </section>
  )
}

function Field({ name, errors, hint, children }) {
  return (
    <div>
      <label className="ds-label" htmlFor={`asset-${name}`}>{FIELD_NAMES[name]}</label>
      {children}
      {hint && <p className="ds-help">{hint}</p>}
      {errors[name] && <p className="ds-error" id={`asset-${name}-error`}>{errors[name]}</p>}
    </div>
  )
}

// The latest edit wins, but the old values are kept and shown here.
function EarlierValues({ asset, locations, users }) {
  const [history, setHistory] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let current = true
    getAssetHistory(asset.id).then(
      (rows) => current && setHistory(rows),
      () => current && setFailed(true),
    )
    return () => { current = false }
  }, [asset.id])

  const show = (field, value) =>
    (field === 'locationId' ? locations.find((l) => l.id === value)?.name : value) || 'blank'

  return (
    <>
      <h3 style={{ marginTop: 'var(--ds-space-6)' }}>Earlier changes</h3>
      {failed && <p className="ds-muted">Connect to see earlier changes.</p>}
      {history?.length === 0 && <p className="ds-muted">No changes yet.</p>}
      {history?.length > 0 && (
        <div className="ds-list">
          {history.map((h) => (
            <div className="ds-list__item" key={h.id}>
              {h.changes.map((c) => (
                <div key={c.field}><b>{FIELD_NAMES[c.field]}:</b> {show(c.field, c.old)} → {show(c.field, c.new)}</div>
              ))}
              <div className="ds-timestamp">
                {new Date(h.receivedAt).toLocaleString('en-GB')} · {users.find((u) => u.id === h.authorId)?.name ?? 'Unknown'}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}
