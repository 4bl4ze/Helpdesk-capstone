// All page addresses for Assets, QR & offline. App.jsx includes this list,
// so adding a page here never needs a change to the shared App.jsx.
import { Route } from 'react-router-dom'
import { AssetList } from './AssetList.jsx'
import { AssetFormPage } from './AssetForm.jsx'
import { AssetPage } from './AssetPage.jsx'
import { LabelSheet } from './LabelSheet.jsx'
import { ReportPage } from './ReportPage.jsx'
import { ScanPage } from './ScanPage.jsx'
import { UnsentPage } from '../offline/UnsentPage.jsx'

export const assetRoutes = [
  <Route key="assets" path="/assets" element={<AssetList />} />,
  <Route key="asset-new" path="/assets/new" element={<AssetFormPage />} />,
  <Route key="asset-edit" path="/assets/:tag/edit" element={<AssetFormPage />} />,
  <Route key="asset-page" path="/assets/:tag" element={<AssetPage />} />,
  <Route key="asset-report" path="/assets/:tag/report" element={<ReportPage />} />,
  <Route key="report" path="/report" element={<ReportPage />} />,
  <Route key="scan" path="/scan" element={<ScanPage />} />,
  <Route key="labels" path="/labels" element={<LabelSheet />} />,
  <Route key="unsent" path="/unsent" element={<UnsentPage />} />,
]
