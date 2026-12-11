// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { BarcodeFormat, DecodeHintType, NotFoundException } from '@zxing/library'
import { decodePhoto, startDecoder } from './scanner'

const zxing = vi.hoisted(() => ({ photo: vi.fn(), frame: vi.fn(), hints: vi.fn() }))
vi.mock('@zxing/browser', () => ({
  BrowserMultiFormatReader: class {
    constructor(hints: unknown) { zxing.hints(hints) }
    decodeFromImageElement = zxing.photo
    decodeFromCanvas = zxing.frame
  },
}))

const read = { getText: () => '3017620422003', getBarcodeFormat: () => BarcodeFormat.EAN_13 }
const decoded = { value: '3017620422003', format: 'ean13' }
const videoFormats = ['ean_8', 'ean_13', 'upc_a', 'upc_e', 'itf', 'code_128']

function native(detect: ReturnType<typeof vi.fn>, supported = vi.fn().mockResolvedValue(videoFormats)) {
  vi.stubGlobal('BarcodeDetector', class {
    static getSupportedFormats = supported
    detect = detect
  })
}

function loadableImage(width = 476, height = 138) {
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, {
    createObjectURL: () => 'blob:test', revokeObjectURL: revoke,
  }))
  vi.stubGlobal('Image', class {
    naturalWidth = width
    naturalHeight = height
    onload?: () => void
    set src(_value: string) { queueMicrotask(() => this.onload?.()) }
  })
  return revoke
}

function canvasDraw() {
  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage } as unknown as CanvasRenderingContext2D)
  return drawImage
}

function cameraVideo(readyState = 2) {
  const video = document.createElement('video')
  Object.defineProperties(video, {
    videoWidth: { value: 640 }, videoHeight: { value: 480 }, readyState: { value: readyState, configurable: true },
  })
  video.play = vi.fn().mockResolvedValue(undefined)
  return video
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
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

it('tries a bounded full frame and a native-resolution center crop for a phone photo', async () => {
  const revoke = loadableImage(4000, 3000)
  const draw = canvasDraw()
  native(vi.fn().mockResolvedValue([]))
  zxing.frame.mockImplementationOnce(canvas => {
    expect([canvas.width, canvas.height]).toEqual([1800, 1350])
    throw NotFoundException.getNotFoundInstance()
  }).mockImplementationOnce(canvas => {
    expect([canvas.width, canvas.height]).toEqual([1800, 1800])
    return read
  })
  expect(await decodePhoto(new File([], 'phone.jpg'))).toEqual(decoded)
  expect(draw).toHaveBeenNthCalledWith(2, expect.anything(), 1100, 600, 1800, 1800, 0, 0, 1800, 1800)
  expect(revoke).toHaveBeenCalledWith('blob:test')
})

it('scans the next native camera frame and stops scheduling when aborted', async () => {
  vi.useFakeTimers()
  const detect = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([{ rawValue: '0036000291452', format: 'upc_a' }])
  native(detect)
  const video = cameraVideo()
  const stream = {} as MediaStream
  const controller = new AbortController()
  const onScan = vi.fn()
  await startDecoder(video, stream, onScan, controller.signal, vi.fn())
  expect(video.srcObject).toBe(stream)
  expect(onScan).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(150)
  expect(onScan).toHaveBeenCalledWith({ value: '0036000291452', format: 'ean13' })
  controller.abort()
  expect(video.srcObject).toBeNull()
  await vi.runAllTimersAsync()
  expect(detect).toHaveBeenCalledTimes(2)
})

it.each(['missing', 'partial', 'probe failure', 'detect failure'])('uses ZXing when native support is %s', async mode => {
  vi.useFakeTimers()
  const detect = vi.fn().mockRejectedValue(new DOMException('Failed to read frame', 'NotSupportedError'))
  if (mode === 'missing') vi.stubGlobal('BarcodeDetector', undefined)
  else if (mode === 'partial') native(detect, vi.fn().mockResolvedValue(['ean_8']))
  else if (mode === 'probe failure') native(detect, vi.fn().mockRejectedValue(new Error('Unsupported')))
  else native(detect)
  canvasDraw()
  const video = cameraVideo(1)
  const stream = {} as MediaStream
  const controller = new AbortController()
  const onScan = vi.fn()
  const onError = vi.fn()
  zxing.frame.mockReturnValueOnce({ ...read, getText: () => '3017620422004' }).mockReturnValue(read)
  await startDecoder(video, stream, onScan, controller.signal, onError)
  expect(detect).not.toHaveBeenCalled()
  expect(zxing.frame).not.toHaveBeenCalled()
  Object.defineProperty(video, 'readyState', { value: 2 })
  await vi.advanceTimersByTimeAsync(600)
  expect(detect).toHaveBeenCalledTimes(mode === 'detect failure' ? 1 : 0)
  expect(video.play).toHaveBeenCalledTimes(1)
  expect(zxing.frame).toHaveBeenCalledTimes(2)
  expect(zxing.hints.mock.calls[0][0].get(DecodeHintType.POSSIBLE_FORMATS)).toEqual(
    videoFormats.map(format => BarcodeFormat[format.toUpperCase() as keyof typeof BarcodeFormat]))
  expect(zxing.hints.mock.calls[0][0].get(DecodeHintType.TRY_HARDER)).toBe(true)
  controller.abort()
  expect(onScan).toHaveBeenCalledExactlyOnceWith(decoded)
  expect(onError).not.toHaveBeenCalled()
  expect(video.srcObject).toBeNull()
})

it('ignores a native detection that resolves after stopping the camera', async () => {
  let finish!: (value: unknown) => void
  native(vi.fn().mockReturnValue(new Promise(resolve => { finish = resolve })))
  const video = cameraVideo()
  const controller = new AbortController()
  const onScan = vi.fn()
  await startDecoder(video, {} as MediaStream, onScan, controller.signal, vi.fn())
  controller.abort()
  finish([{ rawValue: decoded.value, format: 'ean_13' }])
  await Promise.resolve()
  expect(onScan).not.toHaveBeenCalled()
})
