import type { BarcodeFormat } from './barcode'
import { normalizeBarcode } from './barcode'

export interface ScanResult { value: string; format?: BarcodeFormat }
interface Detection { rawValue: string; format: string }
type ScanImage = HTMLImageElement | HTMLVideoElement
interface Detector { detect(source: ScanImage): Promise<Detection[]> }
interface DetectorClass {
  new(options: { formats: string[] }): Detector
  getSupportedFormats(): Promise<string[]>
}

const formats: Record<string, BarcodeFormat> = { ean_8: 'ean8', ean_13: 'ean13', upc_a: 'upca', upc_e: 'upce', itf: 'gtin14' }
function result(detection: Detection): ScanResult | undefined {
  let format = formats[detection.format.toLowerCase()]
  if (format === 'ean13' && detection.rawValue.length === 12) format = 'upca'
  if (format === 'upca' && detection.rawValue.length === 13 && detection.rawValue.startsWith('0')) format = 'ean13'
  if (normalizeBarcode(detection.rawValue, format)) return { value: detection.rawValue, format }
}

async function nativeDetector() {
  const Native = (globalThis as typeof globalThis & { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (!Native) return
  try {
    const supported = await Native.getSupportedFormats()
    const available = Object.keys(formats).filter(format => supported.includes(format))
    if (available.length) return new Native({ formats: available })
  } catch { return undefined }
}

export async function decodePhoto(file: File): Promise<ScanResult | undefined> {
  const url = URL.createObjectURL(file)
  try {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = reject
      image.src = url
    })
    const detector = await nativeDetector()
    if (detector) {
      const detected = await detector.detect(image).catch(() => [])
      const barcode = detected.map(result).find(Boolean)
      if (barcode) return barcode
    }
    const [{ BrowserMultiFormatReader }, { BarcodeFormat }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
    const read = await new BrowserMultiFormatReader().decodeFromImageElement(image).catch(() => undefined)
    if (read) return result({ rawValue: read.getText(), format: BarcodeFormat[read.getBarcodeFormat()] })
  } finally { URL.revokeObjectURL(url) }
}

export async function requestCamera(devices: MediaDevices, direction: string, signal: AbortSignal) {
  try {
    return await devices.getUserMedia({
      video: { facingMode: { ideal: direction }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    })
  } catch (error) {
    if (signal.aborted || !error || typeof error !== 'object' || !('name' in error) || error.name !== 'OverconstrainedError') throw error
    return devices.getUserMedia({ video: true, audio: false })
  }
}

export async function startDecoder(video: HTMLVideoElement, stream: MediaStream, onScan: (result: ScanResult) => void, signal: AbortSignal) {
  const detector = await nativeDetector()
  let timer: ReturnType<typeof setTimeout> | undefined
  let controls: { stop(): void } | undefined
  const release = () => {
    clearTimeout(timer)
    controls?.stop()
  }
  signal.addEventListener('abort', release, { once: true })
  async function zxing() {
    const [{ BrowserMultiFormatReader }, { BarcodeFormat }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')])
    if (signal.aborted) return
    controls = await new BrowserMultiFormatReader().decodeFromStream(stream, video, read => {
      if (!read || signal.aborted) return
      const parsed = result({ rawValue: read.getText(), format: BarcodeFormat[read.getBarcodeFormat()] })
      if (parsed) onScan(parsed)
    })
    if (signal.aborted) controls.stop()
  }
  if (signal.aborted) return
  if (!detector) return zxing()
  video.srcObject = stream
  await video.play()
  if (signal.aborted) return
  async function frame() {
    if (signal.aborted || !detector) return
    let detected
    try { detected = await detector.detect(video) } catch {
      await zxing().catch(() => undefined)
      return
    }
    if (signal.aborted) return
    const parsed = detected.map(result).find(Boolean)
    if (parsed) onScan(parsed)
    else timer = setTimeout(() => void frame(), 150)
  }
  void frame()
}
