// One QR code (FR-AST-02). Made in the browser, so it also works offline.
import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { assetLink } from './assetLink.js'

export function QrCode({ tag }) {
  const [src, setSrc] = useState('')
  useEffect(() => {
    let current = true
    // SVG stays sharp at any print size. Level Q still scans with about a
    // quarter of the code dirty or scratched. The white margin is part of the
    // code: without it, scanners struggle (and dark mode would hide it).
    QRCode.toString(assetLink(tag), { type: 'svg', errorCorrectionLevel: 'Q', margin: 4 }).then((svg) => {
      if (current) setSrc(`data:image/svg+xml,${encodeURIComponent(svg)}`)
    })
    return () => { current = false }
  }, [tag])

  // A real-world size, because this gets printed.
  const size = { width: '35mm', height: '35mm' }
  return src ? <img src={src} alt={`QR code for ${tag}`} style={size} /> : <span style={size} />
}
