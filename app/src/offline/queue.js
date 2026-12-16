// The write queue (FR-OFF-01). Everything written to a ticket goes in here
// first, online or not, and is sent to the server in the same order.
//
// Each change has an id made on this device. If the answer gets lost and the
// change is sent twice, the server knows the id and does not save it again.
//
// An outbox row: { seq, opId, kind: 'tickets' | 'ticketUpdates', ticketId,
//   userId, body, state: 'waiting' | 'refused', problem }
import { db } from './db.js'

const TIMEOUT_MS = 15_000
const PHOTO_TIMEOUT_MS = 90_000 // photos take a while on slow campus Wi-Fi

// crypto.randomUUID only exists on https, so phones testing over Wi-Fi lack it.
export function newId() {
  if (crypto.randomUUID) return crypto.randomUUID()
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
}

// Save a new row on this device and queue it. Both happen, or neither does.
export function saveAndQueue(user, kind, row, body) {
  return db.transaction('rw', db[kind], db.outbox, async () => {
    await db[kind].add({ ...row, _pending: true })
    await db.outbox.add({
      opId: row.id,
      kind,
      ticketId: kind === 'tickets' ? row.id : row.ticketId,
      userId: user.id, // sent as the person who wrote it, even if someone else signs in
      body,
      state: 'waiting',
    })
  })
}

// Returns the saved row, a { refused: message }, or null if there was no
// proper answer (no connection, server down, Wi-Fi login page...).
async function post(op) {
  try {
    const res = await fetch(`/api/${op.kind}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-User-Id': op.userId },
      body: JSON.stringify(op.body),
      signal: AbortSignal.timeout(op.body.photos?.length ? PHOTO_TIMEOUT_MS : TIMEOUT_MS),
    })
    const answer = await res.json()
    if (res.ok) return answer.id === op.opId ? { saved: answer } : null
    if (res.status >= 500 || !answer.message) return null
    return { refused: [answer.message, ...Object.values(answer.fieldErrors ?? {})].join(' ') }
  } catch {
    return null
  }
}

// Send everything that is waiting. Returns false if the server could not be
// reached; whatever is left stays queued for next time.
export async function sendQueue() {
  for (;;) {
    const op = await db.outbox.where('state').equals('waiting').first() // oldest first
    if (!op) return true
    const answer = await post(op)
    if (!answer) return false

    await db.transaction('rw', db.tickets, db.ticketUpdates, db.outbox, async () => {
      if (answer.saved) {
        await db[op.kind].put(answer.saved) // the server's copy has no _pending
        if (answer.saved.type === 'status') await db.tickets.update(op.ticketId, { status: answer.saved.newStatus })
        await db.outbox.delete(op.seq)
      } else {
        // Never thrown away silently: the person decides on the Unsent page.
        await db.outbox.update(op.seq, { state: 'refused', problem: answer.refused })
        await db[op.kind].update(op.opId, { _refused: true })
      }
    })
  }
}

// Try refused changes to one ticket again.
export function retry(ticketId) {
  return db.transaction('rw', db.tickets, db.ticketUpdates, db.outbox, async () => {
    const ops = await db.outbox.where('state').equals('refused').filter((o) => o.ticketId === ticketId).toArray()
    for (const op of ops) {
      await db.outbox.update(op.seq, { state: 'waiting', problem: '' })
      await db[op.kind].update(op.opId, { _refused: false })
    }
  })
}

// Give up on a refused change. Dropping a ticket also drops its updates.
export function discard(op) {
  return db.transaction('rw', db.tickets, db.ticketUpdates, db.outbox, async () => {
    const ops = op.kind === 'tickets'
      ? await db.outbox.filter((o) => o.ticketId === op.ticketId).toArray()
      : [op]
    for (const o of ops) {
      await db.outbox.delete(o.seq)
      await db[o.kind].delete(o.opId)
    }
  })
}
