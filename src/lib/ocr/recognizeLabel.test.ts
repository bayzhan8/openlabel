// @vitest-environment jsdom

import { afterEach, expect, it, vi } from 'vitest'
import { recognizeLabel } from './recognizeLabel'

const mock = vi.hoisted(() => ({
  createWorker: vi.fn(), setParameters: vi.fn(), recognize: vi.fn(), terminate: vi.fn(),
}))
vi.mock('tesseract.js', () => ({ createWorker: mock.createWorker, OEM: { LSTM_ONLY: 1 }, PSM: { AUTO: '3' } }))

function environment() {
  const revoke = vi.fn()
  vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL: () => 'blob:test', revokeObjectURL: revoke }))
  vi.stubGlobal('Image', class {
    src = ''
    naturalWidth = 4000
    naturalHeight = 3000
    async decode() {}
  })
  const pixels = { data: new Uint8ClampedArray([50, 150, 250, 255]) }
  const context = { drawImage: vi.fn(), fillRect: vi.fn(), getImageData: () => pixels, putImageData: vi.fn() }
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as unknown as CanvasRenderingContext2D)
  mock.createWorker.mockImplementation(async (_lang, _oem, { logger }) => {
    logger({ status: 'initializing api', progress: 1 })
    return mock
  })
  return { context, pixels, revoke, file: new File([], 'label.png') }
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

it('downscales and grayscales the photo, reports progress, and frees the worker and canvas', async () => {
  const { context, pixels, revoke, file } = environment()
  const progress = vi.fn()
  mock.recognize.mockImplementationOnce((canvas: HTMLCanvasElement) => {
    expect([canvas.width, canvas.height]).toEqual([1800, 1350])
    mock.createWorker.mock.calls[0][2].logger({ status: 'recognizing text', progress: 0.5 })
    return { data: { text: 'Ingredients: Oats.' } }
  })
  await expect(recognizeLabel(file, progress)).resolves.toBe('Ingredients: Oats.')
  expect(context.drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1800, 1350)
  expect(pixels.data[0]).toBe(pixels.data[1])
  expect(pixels.data[1]).toBe(pixels.data[2])
  expect(progress.mock.calls.flat()).toEqual([0, 10, 30, 65, 100])
  expect(mock.terminate).toHaveBeenCalledOnce()
  expect(mock.recognize.mock.calls[0][0].width).toBe(0)
  expect(revoke).toHaveBeenCalledWith('blob:test')
})

it('still terminates the worker when recognition fails', async () => {
  const { file } = environment()
  mock.recognize.mockRejectedValueOnce(new Error('recognition failed'))
  await expect(recognizeLabel(file, vi.fn())).rejects.toThrow('recognition failed')
  expect(mock.terminate).toHaveBeenCalledOnce()
  expect(mock.recognize.mock.calls[0][0].height).toBe(0)
})
