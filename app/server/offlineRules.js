// Mock API rules for Assets, QR & offline.
// Assets: register, duplicate serials, kept old values.
// Tickets: repeat detection, server receipt time, lifecycle checks.
import { randomUUID } from 'node:crypto'
import express from 'express'
import { checkAsset, cleanAsset, nextTag } from '../src/assets/assetRules.js'
import { canMove } from '../src/mocks/lifecycle.js'
import { checkTicket, cleanTicket, moveProblem } from '../src/offline/ticketRules.js'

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

  // --- Tickets written offline (FR-OFF-01) ---------------------------------

  function signedIn(req, res, next) {
    req.user = db.get('users').find({ id: req.get('X-User-Id') ?? '' }).value()
    if (!req.user) return res.status(401).json({ message: 'Sign in first.' })
    next()
  }

  // Photos are kept apart from tickets, so the regular refresh stays small.
  if (!db.has('ticketPhotos').value()) db.set('ticketPhotos', []).write()

  // The website makes the id. If that id is already here, this is the same
  // change sent twice: answer with the saved row and save nothing.
  function answeredBefore(req, res, table, owner) {
    const { id } = req.body
    if (typeof id !== 'string' || !id) {
      res.status(422).json({ message: 'The change has no id.' })
      return true
    }
    const saved = db.get(table).find({ id }).value()
    if (!saved) return false
    if (saved[owner] === req.user.id) res.json(saved)
    else res.status(409).json({ message: 'This id is already used.' })
    return true
  }

  // Two times are kept: when the person did it (their device's clock) and when
  // it reached the server.
  function times(req) {
    const now = new Date().toISOString()
    const told = new Date(req.body.deviceTime ?? '')
    return { deviceTime: Number.isNaN(told.getTime()) ? now : told.toISOString(), receivedAt: now }
  }

  rules.post('/tickets', signedIn, (req, res) => {
    if (answeredBefore(req, res, 'tickets', 'requesterId')) return
    const { photos, ...values } = cleanTicket(req.body)
    const fieldErrors = checkTicket({ ...values, photos })
    const missing = (table, id) => id && !db.get(table).find({ id }).value()
    if (missing('categories', values.categoryId)) fieldErrors.categoryId = 'This category does not exist.'
    if (missing('locations', values.locationId)) fieldErrors.locationId = 'This location does not exist.'
    if (missing('assets', values.assetId)) fieldErrors.assetId = 'This device is not in the register.'
    if (Object.keys(fieldErrors).length) {
      return res.status(422).json({ message: 'The ticket was not accepted.', fieldErrors })
    }

    const when = times(req)
    const numbers = db.get('tickets').value().map((t) => Number(/^DT-(\d+)$/.exec(t.reference)?.[1] ?? 0))
    const ticket = {
      id: req.body.id,
      reference: `DT-${String(Math.max(0, ...numbers) + 1).padStart(4, '0')}`,
      requesterId: req.user.id,
      ...values,
      photoCount: photos.length,
      status: 'New',
      assigneeId: null, // the assignment rules fill this in
      createdAt: when.deviceTime,
      ...when,
    }
    db.get('tickets').push(ticket).value()
    for (const data of photos) {
      db.get('ticketPhotos').push({ id: randomUUID(), ticketId: ticket.id, data }).value()
    }
    db.get('ticketUpdates').push({
      id: randomUUID(), ticketId: ticket.id, authorId: req.user.id, type: 'created',
      note: 'Ticket created', oldStatus: null, newStatus: 'New', ...when,
    }).value()
    db.write()
    res.status(201).json(ticket)
  })

  // A comment or a status change. The status is checked against the ticket as
  // it is now, because it may have moved on while the person was offline.
  rules.post('/ticketUpdates', signedIn, (req, res) => {
    if (answeredBefore(req, res, 'ticketUpdates', 'authorId')) return
    const { id, ticketId, type, newStatus } = req.body
    const note = String(req.body.note ?? '').trim()
    const row = db.get('tickets').find({ id: ticketId ?? '' })
    const ticket = row.value()
    if (!ticket) return res.status(404).json({ message: 'This ticket is not on the server.' })
    if (req.user.role === 'requester' && ticket.requesterId !== req.user.id) {
      return res.status(403).json({ message: 'You can only update your own tickets.' })
    }
    if (type === 'status') {
      const problem = moveProblem(req.user, ticket.status, newStatus)
      if (problem) return res.status(409).json({ message: problem })
    } else if (type !== 'comment' || !note) {
      return res.status(422).json({ message: 'An update needs a comment or a new status.' })
    }

    const update = {
      id, ticketId, authorId: req.user.id, type, note,
      oldStatus: type === 'status' ? ticket.status : null,
      newStatus: type === 'status' ? newStatus : null,
      ...times(req),
    }
    if (type === 'status') row.assign({ status: newStatus }).value()
    db.get('ticketUpdates').push(update).value()
    db.write()
    res.status(201).json(update)
  })

  // Direct edits (assigning, priority...) still work, but cannot skip a step.
  function checkMove(req, res, next) {
    const ticket = db.get('tickets').find({ id: req.params.id }).value()
    const { status } = req.body
    if (ticket && status !== undefined && status !== ticket.status && !canMove(ticket.status, status)) {
      return res.status(409).json({ message: `A ticket that is ${ticket.status} cannot be changed to ${status}.` })
    }
    next()
  }
  rules.patch('/tickets/:id', checkMove)
  rules.put('/tickets/:id', checkMove)

  // Read-only: photos only arrive together with their ticket.
  rules.get('/ticketPhotos', (req, res) => {
    res.json(db.get('ticketPhotos').value().filter((p) => p.ticketId === req.query.ticketId))
  })
  rules.all(['/ticketPhotos', '/ticketPhotos/:id'], (req, res) => {
    res.status(405).json({ message: 'Photos cannot be changed.' })
  })

  // Ticket history is the audit trail: add to it, never change it.
  for (const method of ['put', 'patch', 'delete']) {
    rules[method]('/ticketUpdates/:id', (req, res) => {
      res.status(405).json({ message: 'Ticket history cannot be changed.' })
    })
  }

  return rules
}
