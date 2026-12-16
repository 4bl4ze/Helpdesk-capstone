// What ticket pages call to write something. Works with or without a connection:
// the change shows at once as Pending and is sent when the server is reachable.
//
//   import { createTicket, addComment, changeStatus } from '../offline/ticketActions.js'
//   await createTicket(user, { assetId, categoryId, locationId, priority, description, photos })
//   (photos: up to 3 from shrinkPhoto in photo.js, or leave it out)
//
// Each throws an Error with a message for the person if the input is not valid.
// createTicket's error also has fieldErrors: { field: message }.
import { db } from './db.js'
import { newId, saveAndQueue } from './queue.js'
import { syncNow } from './refresh.js'
import { checkTicket, cleanTicket, moveProblem } from './ticketRules.js'

// Returns the new ticket's id. It has no reference number until it is sent.
export async function createTicket(user, values) {
  const { photos, ...ticket } = cleanTicket(values)
  const fieldErrors = checkTicket({ ...ticket, photos })
  if (Object.keys(fieldErrors).length) {
    throw Object.assign(new Error('Please fix the marked fields.'), { fieldErrors })
  }
  const id = newId()
  const deviceTime = new Date().toISOString()
  await saveAndQueue(user, 'tickets',
    { ...ticket, id, photoCount: photos.length, reference: null, requesterId: user.id, assigneeId: null, status: 'New', createdAt: deviceTime, deviceTime },
    { ...ticket, photos, id, deviceTime })
  syncNow()
  return id
}

export async function addComment(user, ticketId, note) {
  if (!note.trim()) throw new Error('Write a comment first.')
  return saveUpdate(user, { ticketId, type: 'comment', note: note.trim(), oldStatus: null, newStatus: null })
}

export async function changeStatus(user, ticketId, newStatus, note = '') {
  const ticket = await db.tickets.get(ticketId)
  const updates = await db.ticketUpdates.where('ticketId').equals(ticketId).sortBy('deviceTime')
  const oldStatus = statusWithPending(ticket, updates)
  const problem = moveProblem(user, oldStatus, newStatus)
  if (problem) throw new Error(problem)
  return saveUpdate(user, { ticketId, type: 'status', note: note.trim(), oldStatus, newStatus })
}

async function saveUpdate(user, values) {
  const update = { ...values, id: newId(), deviceTime: new Date().toISOString() }
  await saveAndQueue(user, 'ticketUpdates', { ...update, authorId: user.id }, update)
  syncNow()
  return update.id
}

// The status to show: the server's, or the latest one still waiting to be sent.
// `updates` must be in time order.
export function statusWithPending(ticket, updates) {
  const waiting = updates.filter((u) => u._pending && !u._refused && u.newStatus)
  return waiting.at(-1)?.newStatus ?? ticket.status
}
