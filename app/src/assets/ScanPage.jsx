// Scan a device label (FR-AST-02). Three ways in: live camera, a photo of the
// label, or typing the tag. Everything happens on the phone, so it works offline.
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { tagFromText } from './assetLink.js'

const NOT_OURS = 'That is not a DeskTrace label. Try the code on the device.'

// The scanner is large, so it is only loaded when someone starts scanning.
async function makeScanner(elementId) {
  const { Html5Qrcode, Html5QrcodeSupportedFormats } = await import('html5-qrcode')
  return new Html5Qrcode(elementId, { formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE], verbose: false })
}

export function ScanPage() {
  const navigate = useNavigate()
  const [cameraOn, setCameraOn] = useState(false)
  const [problem, setProblem] = useState('')
  const [reading, setReading] = useState(false)
  const [typed, setTyped] = useState('')
  // Browsers only allow the live camera on https (or on this computer).
  const cameraAllowed = window.isSecureContext && Boolean(navigator.mediaDevices?.getUserMedia)

  // Opens the device's page. Returns false if the text is not one of our tags.
  function open(text) {
    const tag = tagFromText(text)
    if (tag) navigate(`/assets/${tag}`)
    return Boolean(tag)
  }

  async function readPhoto(event) {
    const file = event.target.files[0]
    event.target.value = '' // so the same photo can be chosen again
    if (!file) return
    setProblem('')
    setReading(true)
    try {
      const scanner = await makeScanner('scan-photo')
      const text = await scanner.scanFile(file, false)
      if (!open(text)) setProblem(NOT_OURS)
    } catch {
      setProblem('No QR code found in that photo. Move closer, keep it steady and try again.')
    } finally {
      setReading(false)
    }
  }

  function openTyped(event) {
    event.preventDefault()
    if (!open(typed)) setProblem('Enter the tag as printed on the label, for example AST-0001.')
  }

  return (
    <section>
      <h2 style={{ marginTop: 0 }}>Scan a device label</h2>
      {problem && <div className="ds-notice ds-notice--error" role="alert"><div>{problem}</div></div>}

      <div className="ds-card">
        {cameraOn && (
          <Camera
            onText={(text) => { if (!open(text)) setProblem(NOT_OURS) }}
            onFail={(message) => { setCameraOn(false); setProblem(message) }}
          />
        )}
        {!cameraAllowed && (
          <p className="ds-muted">The live camera needs a secure (https) address. You can still use a photo or type the tag.</p>
        )}
        <div className="ds-actions">
          {cameraAllowed && (
            <button className={cameraOn ? 'ds-btn ds-btn--secondary' : 'ds-btn'}
              onClick={() => { setProblem(''); setCameraOn(!cameraOn) }}>
              {cameraOn ? 'Stop camera' : 'Start camera'}
            </button>
          )}
        </div>
        <label className="ds-label" htmlFor="scan-file">{reading ? 'Reading the photo…' : 'Use a photo of the label'}</label>
        <input className="ds-input" id="scan-file" type="file" accept="image/*"
          disabled={reading || cameraOn} onChange={readPhoto} />
        <div id="scan-photo" hidden />
      </div>

      <form className="ds-card" style={{ marginTop: 'var(--ds-space-4)' }} onSubmit={openTyped}>
        <label className="ds-label" htmlFor="scan-tag">Label damaged? Type the tag</label>
        <input className="ds-input" id="scan-tag" placeholder="AST-0001" autoCapitalize="characters" autoComplete="off"
          value={typed} onChange={(e) => setTyped(e.target.value)} />
        <div className="ds-actions" style={{ marginTop: 'var(--ds-space-3)' }}>
          <button className="ds-btn ds-btn--secondary">Open device</button>
        </div>
      </form>
    </section>
  )
}

// The live picture. Turns the camera off whenever it leaves the screen.
function Camera({ onText, onFail }) {
  const latest = useRef()
  useEffect(() => { latest.current = { onText, onFail } })

  useEffect(() => {
    let gone = false
    let scanner
    let running = false

    async function start() {
      try {
        scanner = await makeScanner('scan-camera')
        if (gone) return
        await scanner.start(
          { facingMode: 'environment' }, // the back camera, if there is one
          { fps: 10, qrbox: (w, h) => { const side = Math.max(50, Math.floor(Math.min(w, h) * 0.75)); return { width: side, height: side } } },
          (text) => { if (!gone) latest.current.onText(text) },
        )
        running = true
        if (gone) await scanner.stop() // left the page while the camera was starting
      } catch (err) {
        if (gone) return
        latest.current.onFail(/NotAllowed|Permission/i.test(String(err))
          ? 'The camera is blocked. Allow it in your browser settings, or use a photo or the tag instead.'
          : 'The camera could not start. Use a photo or type the tag instead.')
      }
    }
    start()

    return () => {
      gone = true
      if (running) scanner.stop().catch(() => {})
    }
  }, [])

  return (
    <>
      <p className="ds-muted" role="status">Point the camera at the QR code on the label.</p>
      <div id="scan-camera" style={{ maxWidth: '28rem', margin: '0 auto var(--ds-space-4)' }} />
    </>
  )
}
