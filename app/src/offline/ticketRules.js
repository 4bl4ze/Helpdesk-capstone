// Rules for tickets that can be written offline (FR-TKT-01).
// Plain JavaScript with no browser code, so the website and the mock server
// check every ticket in exactly the same way.
import { canMove } from '../mocks/lifecycle.js'

export const PRIORITIES = ['Critical', 'High', 'Medium', 'Low']

export const MAX_PHOTOS = 3
const MAX_PHOTO_LENGTH = 1_500_000 // characters, about 1 MB

// A photo is JPEG text made by photo.js. Nothing else is let in, because other
// people's browsers will show it.
export const photoOk = (p) =>
  typeof p === 'string' && p.length <= MAX_PHOTO_LENGTH && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(p)

// Fields a person can fill in. The server adds the reference number.
const TICKET_FIELDS = ['assetId', 'categoryId', 'locationId', 'priority', 'description']

export function cleanTicket(values) {
  const ticket = Object.fromEntries(TICKET_FIELDS.map((f) => [f, String(values[f] ?? '').trim()]))
  return { ...ticket, photos: Array.isArray(values.photos) ? values.photos : [] }
}

// Returns { field: message } for each problem. Empty object = all good.
// assetId may be blank: not every fault is about a registered device.
export function checkTicket(ticket) {
  const errors = {}
  if (!ticket.categoryId) errors.categoryId = 'Choose a category.'
  if (!ticket.locationId) errors.locationId = 'Choose a location.'
  if (!PRIORITIES.includes(ticket.priority)) errors.priority = 'Choose how urgent it is.'
  if (!ticket.description) errors.description = 'Describe what is wrong.'
  if (ticket.photos.length > MAX_PHOTOS) errors.photos = `Send at most ${MAX_PHOTOS} photos.`
  else if (!ticket.photos.every(photoOk)) errors.photos = 'One of the photos could not be read.'
  return errors
}

// Why this person may not make this move, or '' if they may.
// `status` is the ticket's status now.
export function moveProblem(user, status, newStatus) {
  if (!canMove(status, newStatus)) return `A ticket that is ${status} cannot be changed to ${newStatus}.`
  // A requester only confirms a repair or reopens it (FR-TKT-05).
  if (user.role === 'requester' && status !== 'Resolved') return 'Only IT staff can make this change.'
  return ''
}
