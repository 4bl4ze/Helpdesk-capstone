// Mock API rules for Assets, QR & offline. Filled in at steps 3 and 6:
// duplicate serials, repeat detection, server receipt time, lifecycle checks.
import express from 'express'

export function offlineRules(router) {
  const rules = express.Router()
  return rules
}
