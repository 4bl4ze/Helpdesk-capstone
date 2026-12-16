// Rules for the asset register (FR-AST-01).
// Plain JavaScript with no browser code, so the form and the mock server
// check every asset in exactly the same way.

export const ASSET_STATUSES = ['Active', 'Maintenance', 'Faulty', 'Retired']
export const ASSET_TYPES = ['Desktop', 'Laptop', 'Monitor', 'Printer', 'Projector', 'Router', 'Tablet']

// Fields a person can fill in. The tag is not here: the server creates it and
// it never changes, because it is printed on the QR label.
export const ASSET_FIELDS = ['type', 'model', 'serial', 'locationId', 'custodian', 'warrantyEnd', 'status']

const REQUIRED = {
  type: 'Enter the device type.',
  model: 'Enter the model.',
  serial: 'Enter the serial number.',
  locationId: 'Choose a location.',
  custodian: 'Enter the person or office responsible.',
  status: 'Choose a status.',
}

// Keep only the known fields and remove stray spaces.
export function cleanAsset(values) {
  const out = {}
  for (const field of ASSET_FIELDS) {
    if (field in values) out[field] = String(values[field] ?? '').trim()
  }
  return out
}

// "ep-883102" and "EP-883102" are the same serial.
export function sameSerial(a, b) {
  const tidy = (s) => String(s ?? '').trim().toUpperCase()
  return tidy(a) === tidy(b)
}

// Returns { field: message } for each problem. Empty object = all good.
export function checkAsset(asset, otherAssets) {
  const errors = {}
  for (const [field, message] of Object.entries(REQUIRED)) {
    if (!asset[field]) errors[field] = message
  }
  if (asset.status && !ASSET_STATUSES.includes(asset.status)) {
    errors.status = `Status must be one of: ${ASSET_STATUSES.join(', ')}.`
  }
  if (asset.warrantyEnd && !isRealDate(asset.warrantyEnd)) {
    errors.warrantyEnd = 'Enter a real date.'
  }
  const twin = asset.serial && otherAssets.find((a) => sameSerial(a.serial, asset.serial))
  if (twin) errors.serial = `This serial already belongs to ${twin.tag}.`
  return errors
}

function isRealDate(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false
  const date = new Date(`${text}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
}

// AST-0001, AST-0002, ... one higher than the highest tag so far.
export function nextTag(assets) {
  const numbers = assets.map((a) => Number(/^AST-(\d+)$/.exec(a.tag)?.[1] ?? 0))
  return `AST-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`
}

// 'none' | 'ended' | 'soon' (within 60 days, as in the design mockup) | 'ok'
export function warrantyState(warrantyEnd, now = new Date()) {
  if (!warrantyEnd) return 'none'
  const today = now.toISOString().slice(0, 10)
  if (warrantyEnd < today) return 'ended'
  const days = (new Date(warrantyEnd) - new Date(today)) / 86_400_000
  return days <= 60 ? 'soon' : 'ok'
}
