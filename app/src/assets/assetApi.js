// Saves assets to the mock API. Unlike tickets, assets are NOT queued offline:
// only the server sees every serial, so only it can refuse a duplicate.
import { db } from '../offline/db.js'

export class SaveError extends Error {
  constructor(message, fieldErrors = {}) {
    super(message)
    this.fieldErrors = fieldErrors
  }
}

const NO_SERVER = 'Cannot reach the server. Nothing was saved. Your entries are still here, so try again when you are connected.'

async function call(path, options) {
  let res
  try {
    res = await fetch(`/api/${path}`, { cache: 'no-store', ...options })
  } catch {
    throw new SaveError(NO_SERVER)
  }
  if (res.status >= 500) throw new SaveError(NO_SERVER)
  const body = await res.json()
  if (!res.ok) throw new SaveError(body.message, body.fieldErrors)
  return body
}

async function send(method, path, user, values) {
  const saved = await call(path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-User-Id': user.id },
    body: JSON.stringify({ ...values, deviceTime: new Date().toISOString() }),
  })
  await db.assets.put(saved) // show it at once, without waiting for a refresh
  return saved
}

export const addAsset = (user, values) => send('POST', 'assets', user, values)
export const editAsset = (user, id, changes) => send('PATCH', `assets/${id}`, user, changes)
export const getAssetHistory = (id) => call(`assetHistory?assetId=${encodeURIComponent(id)}`)
