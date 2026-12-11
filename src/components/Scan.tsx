import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { normalizeBarcode } from '../lib/barcode'
import { decodePhoto, requestCamera, startDecoder } from '../lib/scanner'
import type { ScanResult } from '../lib/scanner'

const samples = [
  ['Nutella', '3017620422003'], ['Coca-Cola', '5449000000996'], ['Evian', '3068320055008'], ['Cheerios', '0016000275287'],
]

export function Scan({ onScan }: { onScan: (result: ScanResult) => void }) {
  const [barcode, setBarcode] = useState('')
  const [validation, setValidation] = useState('')
  const [message, setMessage] = useState('')
  const [camera, setCamera] = useState(false)
  const [pending, setPending] = useState(false)
  const [photoPending, setPhotoPending] = useState(false)
  const [facing, setFacing] = useState('environment')
  const [hasFlip, setHasFlip] = useState(false)
  const [hasTorch, setHasTorch] = useState(false)
  const [torch, setTorch] = useState(false)
  const video = useRef<HTMLVideoElement>(null)
  const stream = useRef<MediaStream | null>(null)
  const active = useRef<AbortController | null>(null)
  const photoAttempt = useRef(0)

  const attachPreview = useCallback((element: HTMLVideoElement | null) => {
    video.current = element
    element?.setAttribute('webkit-playsinline', 'true')
  }, [])

  const releaseCamera = useCallback(() => {
    active.current?.abort()
    active.current = null
    stream.current?.getTracks().forEach(track => track.stop())
    stream.current = null
    if (video.current) video.current.srcObject = null
  }, [])

  const stop = useCallback(() => {
    releaseCamera()
    setCamera(false)
    setPending(false)
    setHasFlip(false)
    setHasTorch(false)
    setTorch(false)
  }, [releaseCamera])

  useEffect(() => {
    function hide() {
      if (active.current) {
        stop()
        setMessage('Camera stopped when you left this page.')
      }
    }
    function visibility() {
      if (document.hidden) hide()
    }
    window.addEventListener('pagehide', hide)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', hide)
      document.removeEventListener('visibilitychange', visibility)
      releaseCamera()
      photoAttempt.current++
    }
  }, [releaseCamera, stop])

  function scan(result: ScanResult) {
    stop()
    photoAttempt.current++
    setPhotoPending(false)
    onScan(result)
  }

  async function start(direction = facing) {
    stop()
    setMessage('')
    if (!navigator.mediaDevices?.getUserMedia) {
      setMessage('Camera unavailable. Use a photo or enter the barcode.')
      return
    }
    const controller = new AbortController()
    active.current = controller
    setPending(true)
    function unavailable() {
      if (controller.signal.aborted) return
      stop()
      setMessage('Camera unavailable. Use a photo or enter the barcode.')
    }
    try {
      const media = await requestCamera(navigator.mediaDevices, direction, controller.signal)
      if (controller.signal.aborted || !video.current) {
        media.getTracks().forEach(track => track.stop())
        return
      }
      stream.current = media
      const track = media.getVideoTracks()[0]
      track?.addEventListener('ended', unavailable, { once: true, signal: controller.signal })
      const capabilities = track?.getCapabilities?.() as (MediaTrackCapabilities & { torch?: boolean }) | undefined
      setHasTorch(Boolean(capabilities?.torch))
      await startDecoder(video.current, media, scan, controller.signal, unavailable)
      if (controller.signal.aborted) return
      setCamera(true)
      setPending(false)
      setFacing(direction)
      void navigator.mediaDevices.enumerateDevices?.().then(devices => {
        if (!controller.signal.aborted) setHasFlip(devices.filter(device => device.kind === 'videoinput').length > 1)
      }).catch(() => undefined)
    } catch (error) {
      if (controller.signal.aborted) return
      stop()
      setMessage(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'Camera permission was denied. Use a photo or enter the barcode.'
        : 'Camera unavailable. Use a photo or enter the barcode.')
    }
  }

  async function toggleTorch() {
    const track = stream.current?.getVideoTracks()[0]
    if (!track) return
    const next = !torch
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      if (stream.current?.getVideoTracks()[0] === track) setTorch(next)
    } catch {
      if (stream.current?.getVideoTracks()[0] === track) setMessage('The torch is unavailable on this camera.')
    }
  }

  async function photo(file: File) {
    stop()
    setMessage('')
    setPhotoPending(true)
    const attempt = ++photoAttempt.current
    const found = await decodePhoto(file).catch(() => undefined)
    if (attempt !== photoAttempt.current) return
    setPhotoPending(false)
    if (found) scan(found)
    else setMessage('No readable food barcode found in this photo. Try a sharper photo or enter the barcode.')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!normalizeBarcode(barcode)) {
      setValidation('Enter a valid 8-, 12-, 13-, or 14-digit barcode. Check the last digit.')
      return
    }
    scan({ value: barcode })
  }

  return <div className="stack">
    <header><p className="eyebrow">01 / Barcode lookup</p><h2>Scan a food label</h2>
      <p>Point your camera at a barcode, use a photo, or enter the digits.</p></header>
    <section className="card stack" aria-label="Camera and photo scanner">
      <div className="camera" data-active={camera}>
        <video ref={attachPreview} muted playsInline autoPlay aria-label="Camera preview" />
        {!camera && <div className="reticle" aria-hidden="true"><svg width="80" height="46" viewBox="0 0 80 46" fill="none">
          <path d="M1 13V1h13m52 0h13v12m0 20v12H66m-52 0H1V33M20 13v20m7-20v20m8-20v20m10-20v20m6-20v20m9-20v20" stroke="currentColor" strokeWidth="2" /></svg>
          <span>Camera off</span></div>}
      </div>
      <div className="actions">
        {camera || pending ? <button onClick={stop}>Stop camera</button> :
          <button className="primary" disabled={photoPending} onClick={() => void start()}>Start camera</button>}
        {camera && hasFlip && <button onClick={() => void start(facing === 'environment' ? 'user' : 'environment')}>Flip camera</button>}
        {camera && hasTorch && <button onClick={() => void toggleTorch()} aria-pressed={torch}>Torch {torch ? 'on' : 'off'}</button>}
        <label className="button file-button">Decode from photo<input type="file" accept="image/*" onChange={event => {
          const file = event.currentTarget.files?.[0]
          if (file) void photo(file)
          event.currentTarget.value = ''
        }} /></label>
      </div>
      <div aria-live="polite" aria-atomic="true">
        {pending && <p role="status">Waiting for camera permission.</p>}
        {photoPending && <p role="status">Reading photo…</p>}
        {camera && !message && <p className="note">Camera ready. Point it at a barcode.</p>}
        {message && <p className="alert" role={message.startsWith('Camera stopped') ? 'status' : 'alert'}>{message}</p>}
      </div>
    </section>
    <section className="card stack">
      <form className="stack" onSubmit={submit} noValidate>
        <label htmlFor="manual-barcode">Enter barcode</label>
        <div className="input-row">
          <input id="manual-barcode" className="mono" inputMode="numeric" autoComplete="off" value={barcode}
            placeholder="e.g. 3017620422003" aria-invalid={Boolean(validation)} aria-describedby={validation ? 'barcode-error' : undefined}
            onChange={event => { setBarcode(event.target.value); setValidation('') }} />
          <button className="primary">Look up</button>
        </div>
        {validation && <p id="barcode-error" className="alert" role="alert">{validation}</p>}
      </form>
      <div className="stack compact"><p className="eyebrow">Try a sample product</p>
        <div className="actions">{samples.map(([name, value]) => <button key={value} onClick={() => scan({ value })}>{name}</button>)}</div>
      </div>
    </section>
  </div>
}
