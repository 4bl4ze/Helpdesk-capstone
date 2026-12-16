// MOCK — stands in for the Frontend lead's login (FR-ACC-01).
// Agree with them: the current user has { id, name, role } and role is one of
// 'requester' | 'technician' | 'manager' | 'assetOfficer'.
import { useSyncExternalStore } from 'react'

export const MOCK_USERS = [
  { id: 'u1', name: 'Ama Mensah', role: 'requester' },
  { id: 'u2', name: 'Kofi Boateng', role: 'technician' },
  { id: 'u3', name: 'Efua Owusu', role: 'manager' },
  { id: 'u4', name: 'Yaw Asante', role: 'assetOfficer' },
  { id: 'u5', name: 'Kwame Darko', role: 'requester' },
]

const KEY = 'desktrace.mockUserId'
const listeners = new Set()

export function getCurrentUser() {
  const id = localStorage.getItem(KEY) || 'u4'
  return MOCK_USERS.find((u) => u.id === id) || MOCK_USERS.find((u) => u.id === 'u4')
}

export function setCurrentUser(id) {
  localStorage.setItem(KEY, id)
  listeners.forEach((fn) => fn())
}

// Call `fn` whenever the signed-in user changes. Returns an "unsubscribe".
export function onUserChange(fn) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

export function useCurrentUser() {
  return useSyncExternalStore(onUserChange, getCurrentUser)
}

// The asset officer maintains the register; the spec says this can also be
// the IT manager (section 4.1).
export function canEditAssets(user) {
  return user.role === 'assetOfficer' || user.role === 'manager'
}
