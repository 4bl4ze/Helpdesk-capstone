// All page addresses for Assets, QR & offline. App.jsx includes this list,
// so adding a page here never needs a change to the shared App.jsx.
import { Route } from 'react-router-dom'

function ComingSoon({ what }) {
  return <p className="ds-muted">{what} — coming in a later step.</p>
}

export const assetRoutes = [
  <Route key="assets" path="/assets" element={<ComingSoon what="Asset register" />} />,
  <Route key="scan" path="/scan" element={<ComingSoon what="Scan a QR code" />} />,
  <Route key="labels" path="/labels" element={<ComingSoon what="QR label sheet" />} />,
]
