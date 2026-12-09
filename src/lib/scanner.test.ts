// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { decodePhoto, startDecoder } from './scanner'

const zxing = vi.hoisted(() => ({ photo: vi.fn(), stream: vi.fn() }))
vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: class {
    decodeFromImageElement = zxing.photo
    decodeFromStream = zxing.stream
  },
}))
vi.mock('@zxing/library', () => ({ BarcodeFormat: { 1: 'EAN_13' } }))

const read = { getText: () => '3017620422003', getBarcodeFormat: () => 1 }
const decoded = { value: '3017620422003', format: 'ean13' }

function native(detect: ReturnType<typeof vi.fn>) {
  vi.stubGlobal('BarcodeDetector', class {
    static async getSupportedFormats() { return ['ean_13', 'upc_a'] }
    detect = detect
  })
}

function loadableImage() {
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, {
    createObjectURL: () => 'blob:test', revokeObjectURL: revoke,
  }))
  vi.stubGlobal('Image', class {
    onload?: () => void
    set src(_value: string) { queueMicrotask(() => this.onload?.()) }
  })
  return revoke
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

it('decodes a native photo, rejecting invalid checksums and normalizing UPC format mismatches', async () => {
  const revoke = loadableImage()
  native(vi.fn().mockResolvedValue([
    { rawValue: '3017620422004', format: 'ean_13' },
    { rawValue: '036000291452', format: 'ean_13' },
  ]))
  expect(await decodePhoto(new File([], 'barcode.png'))).toEqual({ value: '036000291452', format: 'upca' })
  expect(zxing.photo).not.toHaveBeenCalled()
  expect(revoke).toHaveBeenCalledWith('blob:test')
})

it('falls back to ZXing on native photo failure and releases the image URL', async () => {
  const revoke = loadableImage()
  native(vi.fn().mockRejectedValue(new Error('Unsupported image')))
  zxing.photo.mockResolvedValueOnce(read).mockRejectedValueOnce(new Error('Not a barcode'))
  const image = new File([], 'barcode.png')
  expect(await decodePhoto(image)).toEqual(decoded)
  expect(await decodePhoto(image)).toBeUndefined()
  expect(revoke).toHaveBeenCalledTimes(2)
})

it('scans the next native camera frame and stops scheduling when aborted', async () => {
  vi.useFakeTimers()
  const detect = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([{ rawValue: '0036000291452', format: 'upc_a' }])
  native(detect)
  const video = document.createElement('video')
  video.play = vi.fn().mockResolvedValue(undefined)
  const stream = {} as MediaStream
  const controller = new AbortController()
  const onScan = vi.fn()
  await startDecoder(video, stream, onScan, controller.signal)
  expect(video.srcObject).toBe(stream)
  expect(onScan).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(150)
  expect(onScan).toHaveBeenCalledWith({ value: '0036000291452', format: 'ean13' })
  controller.abort()
  await vi.runAllTimersAsync()
  expect(detect).toHaveBeenCalledTimes(2)
})

it('scans and releases the ZXing camera on browsers without a native detector', async () => {
  vi.stubGlobal('BarcodeDetector', undefined)
  const video = document.createElement('video')
  const stream = {} as MediaStream
  const controller = new AbortController()
  const onScan = vi.fn()
  const stop = vi.fn()
  zxing.stream.mockResolvedValue({ stop })
  await startDecoder(video, stream, onScan, controller.signal)
  const [source, element, frame] = zxing.stream.mock.calls[0]
  expect(source).toBe(stream)
  expect(element).toBe(video)
  frame(undefined)
  frame(read)
  controller.abort()
  frame(read)
  expect(onScan).toHaveBeenCalledExactlyOnceWith(decoded)
  expect(stop).toHaveBeenCalledTimes(1)
})
