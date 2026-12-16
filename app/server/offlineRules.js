// Mock API rules for Assets, QR & offline.
// Step 3 (here now): asset register, duplicate serials, kept old values.
// Step 6 (later): repeat detection, server receipt time, lifecycle checks.
import { randomUUID } from 'node:crypto'
import express from 'express'
import { checkAsset, cleanAsset, nextTag } from '../src/assets/assetRules.js'

const EDITOR_ROLES = ['assetOfficer', 'manager'] // same as canEditAssets in mockAuth.js

export function offlineRules(router) {
  const rules = express.Router()
  const db = router.db // JSON Server's own data file

  // Old values of edited assets. Created here so seed.json stays unchanged.
  if (!db.has('assetHistory').value()) db.set('assetHistory', []).write()

  // MOCK login check: the website says who is signed in with X-User-Id.
  function editorOnly(req, res, next) {
    const user = db.get('users').find({ id: req.get('X-User-Id') ?? '' }).value()
    if (!user || !EDITOR_ROLES.includes(user.role)) {
      return res.status(403).json({ message: 'Only the asset officer or IT manager can change the register.' })
    }
    req.user = user
    next()
  }

  // Returns true if the asset was refused (and the answer already sent).
  function refused(res, asset) {
    const others = db.get('assets').value().filter((a) => a.id !== asset.id)
    const fieldErrors = checkAsset(asset, others)
    if (asset.locationId && !db.get('locations').find({ id: asset.locationId }).value()) {
      fieldErrors.locationId = 'This location does not exist.'
    }
    if (Object.keys(fieldErrors).length === 0) return false
    res.status(422).json({ message: 'Not saved. Please fix the marked fields.', fieldErrors })
    return true
  }

  rules.post('/assets', editorOnly, (req, res) => {
    const now = new Date().toISOString()
    const asset = {
      id: randomUUID(),
      tag: nextTag(db.get('assets').value()),
      warrantyEnd: '',
      ...cleanAsset(req.body),
      createdAt: now,
      updatedAt: now,
    }
    if (refused(res, asset)) return
    db.get('assets').push(asset).write()
    res.status(201).json(asset)
  })

  // Latest edit wins; the old values go into assetHistory.
  function edit(req, res) {
    const row = db.get('assets').find({ id: req.params.id })
    const before = row.value()
    if (!before) return res.status(404).json({ message: 'This device is not in the register.' })

    const edits = cleanAsset(req.body)
    const changes = Object.keys(edits)
      .filter((f) => edits[f] !== (before[f] ?? ''))
      .map((f) => ({ field: f, old: before[f] ?? '', new: edits[f] }))
    if (refused(res, { ...before, ...edits })) return
    if (changes.length === 0) return res.json(before)

    const now = new Date().toISOString()
    db.get('assetHistory').push({
      id: randomUUID(),
      assetId: before.id,
      authorId: req.user.id,
      changes,
      deviceTime: req.body.deviceTime ?? null,
      receivedAt: now,
    }).value()
    const after = row.assign({ ...edits, updatedAt: now }).value()
    db.write()
    res.json(after)
  }
  rules.patch('/assets/:id', editorOnly, edit)
  rules.put('/assets/:id', editorOnly, edit)

  // Devices are never deleted, so their fault history survives. Use "Retired".
  rules.delete('/assets/:id', (req, res) => {
    res.status(405).json({ message: 'Devices cannot be deleted. Set the status to Retired.' })
  })

  // Read-only, newest change first.
  rules.get('/assetHistory', (req, res) => {
    const rows = db.get('assetHistory').value().filter((h) => h.assetId === req.query.assetId)
    res.json([...rows].reverse())
  })
  rules.all(['/assetHistory', '/assetHistory/:id'], (req, res) => {
    res.status(405).json({ message: 'Asset history cannot be changed.' })
  })

  return rules
}
