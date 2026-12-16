// Shared mock API (JSON Server 0.17). Run with: npm run api
// Data lives in server/data/db.json, copied from seed.json on first start.
// `npm run api:reset` puts the demo data back.
//
// Each teammate adds their own rules as a middleware file and one
// `server.use(...)` line below. Rules run before the default JSON Server routes.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import jsonServer from 'json-server'
import { offlineRules } from './offlineRules.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const seedFile = path.join(here, 'seed.json')
const dataDir = path.join(here, 'data')
const dbFile = path.join(dataDir, 'db.json')

if (process.argv.includes('--reset') || !fs.existsSync(dbFile)) {
  fs.mkdirSync(dataDir, { recursive: true })
  fs.copyFileSync(seedFile, dbFile)
  console.log('Demo data loaded from seed.json')
}

const server = jsonServer.create()
const router = jsonServer.router(dbFile)

server.use(jsonServer.defaults({ logger: true }))
server.use(jsonServer.bodyParser)

// --- Teammates' rules -------------------------------------------------------
server.use('/api', offlineRules(router)) // Assets, QR & offline
// ----------------------------------------------------------------------------

server.use('/api', router)

const PORT = 3001
server.listen(PORT, () => {
  console.log(`Mock API running on http://localhost:${PORT}/api`)
})
