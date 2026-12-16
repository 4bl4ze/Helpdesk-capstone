// MOCK — stands in for the agreed ticket lifecycle (FR-TKT-02).
// Plain JavaScript with no browser code, so the mock server can use it too.
// Agree with the Frontend lead and the SLA developer: these status names and
// which moves are allowed.
export const STATUSES = ['New', 'Assigned', 'In Progress', 'Waiting', 'Resolved', 'Closed']

export const ALLOWED_MOVES = {
  New: ['Assigned'],
  Assigned: ['In Progress', 'Waiting'],
  'In Progress': ['Waiting', 'Resolved'],
  Waiting: ['In Progress'],
  Resolved: ['Closed', 'In Progress'], // In Progress = reopened
  Closed: [],
}

export function canMove(from, to) {
  return (ALLOWED_MOVES[from] || []).includes(to)
}
