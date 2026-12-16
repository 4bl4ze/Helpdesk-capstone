// The website's own copy of the data, kept in the browser (IndexedDB, via
// Dexie). Pages read from here, so they work with no connection (FR-OFF-01).
//
// Rows created or changed on this device but not yet confirmed by the server
// carry `_pending: true` (shown as a "Pending" mark),
// and `_refused: true` if the server said no. See queue.js.
import Dexie from 'dexie'

export const db = new Dexie('desktrace')

// Only indexed fields are listed; every other field is stored too.
db.version(1).stores({
  assets: 'id, &tag, serial, status, locationId',
  tickets: 'id, assetId, requesterId, status',
  ticketUpdates: 'id, ticketId',
  locations: 'id',
  categories: 'id',
  users: 'id',
  outbox: '++seq, &opId, state', // write queue, see queue.js
  meta: 'key', // e.g. time of last successful refresh
})
