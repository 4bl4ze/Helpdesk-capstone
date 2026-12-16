// Marks a ticket or update that is saved on this device but not on the server
// (FR-OFF-02). Shows nothing for rows the server has confirmed.
import { Link } from 'react-router-dom'

export function PendingMark({ row }) {
  if (!row._pending) return null
  if (row._refused) return <Link className="ds-sla ds-sla--at-risk" to="/unsent">Not accepted</Link>
  return <span className="ds-sla ds-sla--pending">Pending</span>
}
