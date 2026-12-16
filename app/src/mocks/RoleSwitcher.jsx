// MOCK — a demo role picker, replaced by the real login later.
import { MOCK_USERS, setCurrentUser, useCurrentUser } from './mockAuth.js'

const LABELS = {
  requester: 'Requester',
  technician: 'Technician',
  manager: 'IT manager',
  assetOfficer: 'Asset officer',
}

export function RoleSwitcher() {
  const user = useCurrentUser()
  return (
    <label>
      <span className="ds-visually-hidden">Signed in as</span>
      <select value={user.id} onChange={(e) => setCurrentUser(e.target.value)}>
        {MOCK_USERS.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name} ({LABELS[u.role]})
          </option>
        ))}
      </select>
    </label>
  )
}
