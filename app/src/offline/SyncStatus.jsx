// Offline / Syncing / Up to date badge (FR-OFF-02). The badge itself is
// filled in at step 6. It already starts the automatic data refresh, because
// it sits in the app bar and is on screen on every page.
import { useEffect } from 'react'
import { startAutoRefresh } from './refresh.js'

export function SyncStatus() {
  useEffect(() => startAutoRefresh(), [])
  return null
}
