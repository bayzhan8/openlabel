// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Scan } from './Scan'

afterEach(cleanup)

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
