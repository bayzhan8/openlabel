// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Scan } from './Scan'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'mediaDevices')
})

it('validates manual barcodes and sends a valid UPC to lookup', () => {
  const scan = vi.fn()
  render(<Scan onScan={scan} />)
  const input = screen.getByLabelText('Enter barcode')
  fireEvent.change(input, { target: { value: '036000291453' } })
  fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Check the last digit')
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(scan).not.toHaveBeenCalled()
  fireEvent.change(input, { target: { value: '036000291452' } })
  fireEvent.click(screen.getByRole('button', { name: 'Look up' }))
  expect(scan).toHaveBeenCalledWith({ value: '036000291452' })
})

it('reports that camera support is unavailable without blocking manual entry', () => {
  const scan = vi.fn()
  render(<Scan onScan={scan} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Camera unavailable')
  fireEvent.click(screen.getByRole('button', { name: 'Nutella' }))
  expect(scan).toHaveBeenCalledWith({ value: '3017620422003' })
})

function fakeCamera() {
  const stop = vi.fn()
  const track = Object.assign(new EventTarget(), { stop, getCapabilities: () => ({}) })
  const media = { getTracks: () => [track], getVideoTracks: () => [track] } as unknown as MediaStream
  const getUserMedia = vi.fn<MediaDevices['getUserMedia']>().mockResolvedValue(media)
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia, enumerateDevices: async () => [] } })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.stubGlobal('BarcodeDetector', class {
    static async getSupportedFormats() { return ['ean_13'] }
    detect() { return new Promise(() => {}) }
  })
  return { getUserMedia, media, stop }
}

it.each(['pagehide', 'visibilitychange'] as const)('stops camera tracks on %s', async event => {
  const { getUserMedia, stop } = fakeCamera()
  getUserMedia.mockRejectedValueOnce(new DOMException('Cannot meet constraints', 'OverconstrainedError'))
  render(<Scan onScan={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
  await screen.findByText(/Camera ready/)
  expect(getUserMedia).toHaveBeenNthCalledWith(1, {
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false,
  })
  expect(getUserMedia).toHaveBeenNthCalledWith(2, { video: true, audio: false })
  if (event === 'pagehide') fireEvent(window, new Event(event))
  else {
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event(event))
  }
  expect(stop).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('button', { name: 'Start camera' })).toBeEnabled()
})

it('releases a camera permission request that resolves after the page is hidden', async () => {
  const { getUserMedia, media, stop } = fakeCamera()
  let grant!: (stream: MediaStream) => void
  getUserMedia.mockReturnValueOnce(new Promise(resolve => { grant = resolve }))
  render(<Scan onScan={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
  fireEvent(window, new Event('pagehide'))
  await act(async () => { grant(media) })
  expect(stop).toHaveBeenCalledTimes(1)
  expect(getUserMedia).toHaveBeenCalledTimes(1)
  expect(screen.getByLabelText('Camera preview')).toHaveProperty('srcObject', null)
})

it('does not retry when camera permission is denied', async () => {
  const { getUserMedia } = fakeCamera()
  getUserMedia.mockRejectedValueOnce(new DOMException('Not allowed', 'NotAllowedError'))
  render(<Scan onScan={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: 'Start camera' }))
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Camera permission was denied'))
  expect(getUserMedia).toHaveBeenCalledTimes(1)
})
