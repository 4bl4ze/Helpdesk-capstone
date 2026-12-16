// Offline / Syncing / Up to date badge (FR-OFF-02). It also starts the
// automatic syncing, because it sits in the app bar and is on every page.
import { useEffect, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db.js'
import { getSyncState, onSyncStateChange, startAutoRefresh } from './refresh.js'

export const useSyncState = () => useSyncExternalStore(onSyncStateChange, getSyncState)

export function SyncStatus() {
  useEffect(() => startAutoRefresh(), [])
  const state = useSyncState()
  const waiting = useLiveQuery(() => db.outbox.where('state').equals('waiting').count(), []) ?? 0
  const refused = useLiveQuery(() => db.outbox.where('state').equals('refused').count(), []) ?? 0

  let look = 'ok'
  let text = 'Up to date'
  if (state === 'offline') [look, text] = ['paused', 'Offline']
  else if (state === 'syncing' || waiting) [look, text] = ['pending', 'Syncing']
  else if (refused) [look, text] = ['at-risk', `${refused} not accepted`]
  if (waiting) text += ` · ${waiting} pending`

  const badge = <span className={`ds-sla ds-sla--${look}`}>{text}</span>
  return <div role="status">{waiting || refused ? <Link to="/unsent">{badge}</Link> : badge}</div>
}
