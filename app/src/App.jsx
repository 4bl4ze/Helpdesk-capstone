import { Routes, Route, NavLink } from 'react-router-dom'
import { assetRoutes } from './assets/routes.jsx'
import { SyncStatus } from './offline/SyncStatus.jsx'
import { RoleSwitcher } from './mocks/RoleSwitcher.jsx'

// Shared app shell. PLACEHOLDER until the Frontend lead's layout exists:
// each teammate adds their own links and one line of routes here.
export default function App() {
  return (
    <>
      <header className="ds-appbar">
        <div className="ds-container ds-appbar__inner">
          <h1 className="ds-appbar__title">DeskTrace</h1>
          <SyncStatus />
          <RoleSwitcher />
        </div>
        <nav className="ds-container" aria-label="Main">
          <div className="ds-row">
            {/* Assets, QR & offline */}
            <NavLink to="/assets" style={{ color: '#fff' }}>Assets</NavLink>
            <NavLink to="/scan" style={{ color: '#fff' }}>Scan</NavLink>
            <NavLink to="/report" style={{ color: '#fff' }}>Report a fault</NavLink>
            <NavLink to="/labels" style={{ color: '#fff' }}>QR labels</NavLink>
          </div>
        </nav>
      </header>

      <main className="ds-container ds-main">
        <Routes>
          <Route path="/" element={<Home />} />
          {assetRoutes /* Assets, QR & offline */}
          <Route path="*" element={<p>Page not found.</p>} />
        </Routes>
      </main>
    </>
  )
}

function Home() {
  return (
    <section className="ds-stack">
      <h2>Welcome to DeskTrace</h2>
      <p className="ds-muted">Campus IT helpdesk and asset tracker.</p>
    </section>
  )
}
