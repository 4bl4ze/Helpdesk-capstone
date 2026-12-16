// MOCK — stands in for the Frontend lead's login (FR-ACC-01).
// Agree with them: the current user has { id, name, role } and role is one of
// 'requester' | 'technician' | 'manager' | 'assetOfficer'.
import { useSyncExternalStore } from 'react'

export const MOCK_USERS = [
  { id: 'u1', name: 'Ama Mensah', role: 'requester' },
  { id: 'u2', name: 'Kofi Boateng', role: 'technician' },
  { id: 'u3', name: 'Efua Owusu', role: 'manager' },
  { id: 'u4', name: 'Yaw Asante', role: 'assetOfficer' },
]

const KEY = 'desktrace.mockUserId'
const listeners = new Set()

export function getCurrentUser() {
  const id = localStorage.getItem(KEY) || 'u4'
  return MOCK_USERS.find((u) => u.id === id) || MOCK_USERS[3]
}

export function setCurrentUser(id) {
  localStorage.setItem(KEY, id)
  listeners.forEach((fn) => fn())
}

function subscribe(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useCurrentUser() {
  return useSyncExternalStore(subscribe, getCurrentUser)
}

// The asset officer maintains the register; the spec says this can also be
// the IT manager (section 4.1).
export function canEditAssets(user) {
  return user.role === 'assetOfficer' || user.role === 'manager'
}
