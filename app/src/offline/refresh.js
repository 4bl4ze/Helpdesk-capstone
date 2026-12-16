// Keeps this device and the mock API in step (FR-OFF-01): first sends what is
// waiting in the queue, then downloads fresh data into the local copy.
// Runs after every change, when the site opens, when the connection returns, when the signed-in
// user changes, and every 30 seconds (the proposal's "polling").
// With no connection it fails quietly and the last copy stays in use.
import { db } from './db.js'
import { sendQueue } from './queue.js'
import { getCurrentUser, onUserChange } from '../mocks/mockAuth.js'

const POLL_MS = 30_000
const TIMEOUT_MS = 15_000

async function getJson(path) {
  const res = await fetch(`/api/${path}`, { cache: 'no-store', signal: AbortSignal.timeout(TIMEOUT_MS) })
  if (!res.ok) throw new Error(`GET /api/${path} failed: ${res.status}`)
  return res.json()
}

// Replace a table with the server's rows, but keep anything this device made
// that the server has not confirmed yet.
async function replaceKeepingPending(table, rows) {
  const pending = await table.filter((r) => r._pending === true).toArray()
  const serverIds = new Set(rows.map((r) => r.id))
  await table.clear()
  await table.bulkPut(rows)
  await table.bulkPut(pending.filter((p) => !serverIds.has(p.id)))
}

export async function refreshAll() {
  const user = getCurrentUser()
  // A requester only gets their own tickets (FR-ACC-02).
  const ticketPath = user.role === 'requester' ? `tickets?requesterId=${user.id}` : 'tickets'

  const [assets, locations, categories, users, tickets, updates] = await Promise.all([
    getJson('assets'),
    getJson('locations'),
    getJson('categories'),
    getJson('users'),
    getJson(ticketPath),
    getJson('ticketUpdates'),
  ])
  const ticketIds = new Set(tickets.map((t) => t.id))

  await db.transaction(
    'rw',
    [db.assets, db.locations, db.categories, db.users, db.tickets, db.ticketUpdates, db.meta],
    async () => {
      await replaceKeepingPending(db.assets, assets)
      await replaceKeepingPending(db.locations, locations)
      await replaceKeepingPending(db.categories, categories)
      await replaceKeepingPending(db.users, users)
      await replaceKeepingPending(db.tickets, tickets)
      await replaceKeepingPending(db.ticketUpdates, updates.filter((u) => ticketIds.has(u.ticketId)))
      await db.meta.put({ key: 'lastRefresh', value: new Date().toISOString() })
    },
  )
}

// 'offline' | 'syncing' | 'ok', for the badge (FR-OFF-02).
let state = 'syncing'
const listeners = new Set()
export const getSyncState = () => state
export function onSyncStateChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
function setState(next) {
  state = next
  listeners.forEach((fn) => fn())
}

async function syncOnce() {
  if (!navigator.onLine) return setState('offline')
  // The quiet check every 30 seconds should not make the badge blink.
  const waiting = await db.outbox.where('state').equals('waiting').count()
  if (waiting || state !== 'ok') setState('syncing')
  try {
    if (!(await sendQueue())) throw new Error('the server did not answer')
    await refreshAll()
    setState(navigator.onLine ? 'ok' : 'offline')
  } catch (err) {
    console.info('[DeskTrace] sync stopped, using local copy:', err.message)
    setState('offline')
  }
}

// Only one sync runs at a time: otherwise an old download could overwrite
// something that was sent a moment later. A call during a sync runs it again.
let running = null
let again = false
export function syncNow() {
  again = true
  running ??= (async () => {
    try {
      while (again) {
        again = false
        await syncOnce()
      }
    } finally {
      running = null
    }
  })()
  return running
}

// Start automatic syncing. Returns a function that stops it.
export function startAutoRefresh() {
  const wentOffline = () => setState('offline')
  syncNow()
  const timer = setInterval(syncNow, POLL_MS)
  window.addEventListener('online', syncNow)
  window.addEventListener('offline', wentOffline)
  const stopUserWatch = onUserChange(syncNow)

  return () => {
    clearInterval(timer)
    window.removeEventListener('online', syncNow)
    window.removeEventListener('offline', wentOffline)
    stopUserWatch()
  }
}
