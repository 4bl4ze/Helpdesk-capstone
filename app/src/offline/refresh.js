// Downloads fresh data from the mock API into the local copy (FR-OFF-01).
// Runs when the site opens, when the connection returns, when the signed-in
// user changes, and every 30 seconds (the proposal's "polling").
// With no connection it fails quietly and the last copy stays in use.
import { db } from './db.js'
import { getCurrentUser, onUserChange } from '../mocks/mockAuth.js'

const POLL_MS = 30_000

async function getJson(path) {
  const res = await fetch(`/api/${path}`, { cache: 'no-store' })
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

// Start automatic refreshing. Returns a function that stops it.
export function startAutoRefresh() {
  let running = false
  const run = async () => {
    if (running || !navigator.onLine) return
    running = true
    try {
      await refreshAll()
    } catch (err) {
      console.info('[DeskTrace] refresh skipped, using local copy:', err.message)
    } finally {
      running = false
    }
  }

  run()
  const timer = setInterval(run, POLL_MS)
  window.addEventListener('online', run)
  const stopUserWatch = onUserChange(run)

  return () => {
    clearInterval(timer)
    window.removeEventListener('online', run)
    stopUserWatch()
  }
}
