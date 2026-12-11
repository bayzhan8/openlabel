import type { BarcodeFormat } from './barcode'
import { normalizeBarcode } from './barcode'

export interface ScanResult { value: string; format?: BarcodeFormat }
interface Detection { rawValue: string; format: string }
type ScanImage = HTMLImageElement | HTMLVideoElement | HTMLCanvasElement
interface Detector { detect(source: ScanImage): Promise<Detection[]> }
interface DetectorClass {
  new(options: { formats: string[] }): Detector
  getSupportedFormats(): Promise<string[]>
}

const formats: Record<string, BarcodeFormat> = { ean_8: 'ean8', ean_13: 'ean13', upc_a: 'upca', upc_e: 'upce', itf: 'gtin14' }
const cameraFormats = [...Object.keys(formats), 'code_128']

function result(detection: Detection): ScanResult | undefined {
  const kind = detection.format.toLowerCase()
  const value = detection.rawValue.trim()
  let format = formats[kind]
  if (!format && kind !== 'code_128') return
  if (format === 'ean13' && value.length === 12) format = 'upca'
  if (format === 'upca' && value.length === 13 && value.startsWith('0')) format = 'ean13'
  if (normalizeBarcode(value, format)) return { value, format }
}

async function nativeDetector(requireAll = false) {
  const Native = (globalThis as typeof globalThis & { BarcodeDetector?: DetectorClass }).BarcodeDetector
  if (!Native) return
  try {
    const supported = await Native.getSupportedFormats()
    const available = cameraFormats.filter(format => supported.includes(format))
    if (available.length && (!requireAll || available.length === cameraFormats.length)) return new Native({ formats: available })
  } catch { return undefined }
}

async function zxingReader() {
  const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType, NotFoundException, ChecksumException, FormatException }] =
    await Promise.all([import('@zxing/browser'), import('@zxing/library')])
  const hints = new Map()
  hints.set(DecodeHintType.POSSIBLE_FORMATS, cameraFormats.map(format => BarcodeFormat[format.toUpperCase() as keyof typeof BarcodeFormat]))
  hints.set(DecodeHintType.TRY_HARDER, true)
  const reader = new BrowserMultiFormatReader(hints)
  const parse = (read: ReturnType<typeof reader.decodeFromCanvas>) =>
    result({ rawValue: read.getText(), format: BarcodeFormat[read.getBarcodeFormat()] })
  return {
    async image(source: HTMLImageElement | HTMLCanvasElement) {
      try {
        return parse(source instanceof HTMLCanvasElement ? reader.decodeFromCanvas(source) : await reader.decodeFromImageElement(source))
      } catch { return undefined }
    },
    frame(canvas: HTMLCanvasElement) {
      try { return parse(reader.decodeFromCanvas(canvas)) } catch (error) {
        if (!(error instanceof NotFoundException || error instanceof ChecksumException || error instanceof FormatException)) throw error
      }
    },
  }
}

const maxPhotoEdge = 1800

function photoFrame(image: HTMLImageElement, canvas: HTMLCanvasElement, crop: boolean) {
  const width = crop ? Math.min(maxPhotoEdge, image.naturalWidth) : image.naturalWidth
  const height = crop ? Math.min(maxPhotoEdge, image.naturalHeight) : image.naturalHeight
  const scale = Math.min(1, maxPhotoEdge / Math.max(width, height))
  canvas.width = Math.max(1, Math.round(width * scale))
  canvas.height = Math.max(1, Math.round(height * scale))
  const context = canvas.getContext('2d')
  if (!context) return
  context.drawImage(image, (image.naturalWidth - width) / 2, (image.naturalHeight - height) / 2, width, height,
    0, 0, canvas.width, canvas.height)
  return canvas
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
    let reader: Awaited<ReturnType<typeof zxingReader>> | undefined
    async function decode(source: HTMLImageElement | HTMLCanvasElement) {
      if (detector) {
        try {
          const barcode = (await detector.detect(source)).map(result).find(Boolean)
          if (barcode) return barcode
        } catch { /* Retry with ZXing. */ }
      }
      reader ??= await zxingReader()
      return reader.image(source)
    }
    if (Math.max(image.naturalWidth, image.naturalHeight) <= maxPhotoEdge) return await decode(image)
    const canvas = document.createElement('canvas')
    const full = photoFrame(image, canvas, false)
    const decoded = full && await decode(full)
    if (decoded) return decoded
    const cropped = photoFrame(image, canvas, true)
    return cropped && await decode(cropped)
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

export async function startDecoder(video: HTMLVideoElement, stream: MediaStream, onScan: (result: ScanResult) => void,
  signal: AbortSignal, onError: () => void) {
  if (signal.aborted) return
  let detector = await nativeDetector(true)
  if (signal.aborted) return
  let timer: ReturnType<typeof setTimeout> | undefined
  let accepted = false
  let reader: Awaited<ReturnType<typeof zxingReader>> | undefined
  let canvas: HTMLCanvasElement | undefined
  signal.addEventListener('abort', () => {
    clearTimeout(timer)
    if (video.srcObject === stream) video.srcObject = null
  }, { once: true })
  video.srcObject = stream
  await video.play()

  async function frame() {
    if (signal.aborted || accepted) return
    try {
      let parsed: ScanResult | undefined
      if (video.readyState >= 2 && video.videoWidth && video.videoHeight) {
        if (detector) {
          try { parsed = (await detector.detect(video)).map(result).find(Boolean) } catch { detector = undefined }
        }
        if (!detector && !signal.aborted) {
          reader ??= await zxingReader()
          if (signal.aborted) return
          canvas ??= document.createElement('canvas')
          if (canvas.width !== video.videoWidth) canvas.width = video.videoWidth
          if (canvas.height !== video.videoHeight) canvas.height = video.videoHeight
          const context = canvas.getContext('2d', { willReadFrequently: true })
          if (!context) throw new Error('Camera frames are not available.')
          context.drawImage(video, 0, 0)
          parsed = reader.frame(canvas)
        }
      }
      if (signal.aborted) return
      if (parsed) {
        accepted = true
        onScan(parsed)
      } else timer = setTimeout(() => void frame(), 150)
    } catch {
      if (!signal.aborted) onError()
    }
  }

  void frame()
}
