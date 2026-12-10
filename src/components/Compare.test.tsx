// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { NormalizedProduct } from '../types/product'
import { Compare } from './Compare'

afterEach(cleanup)
const a: NormalizedProduct = {
  barcode: '3017620422003', name: 'Fruit cereal', brand: 'Mill', ingredientsText: 'Oats', nova: 1,
  nutriments: { energyKj: 418.4, sugars: 1, saturatedFat: 0, salt: 0, protein: 10, fiber: 5 }, sources: {},
}
const b: NormalizedProduct = {
  ...a, barcode: '3068320055008', name: 'Glazed cereal', ingredientsText: 'Sugar, ham, gelatin, sodium nitrite', nova: 4,
  nutriments: { ...a.nutriments, sugars: 12, protein: 3, fiber: 5 },
}
const hooks = { search: vi.fn(), pick: vi.fn(), open: vi.fn(), swap: vi.fn() }
const row = (name: string) => within(screen.getByRole('row', { name: new RegExp(`^${name} `) })).getAllByRole('cell')

it('shows score delta, nutrition and ingredient evidence and highlights only better comparable values', () => {
  render(<Compare slots={[{ barcode: a.barcode, product: a }, { barcode: b.barcode, product: b }]}
    entries={[]} preferences={{}} {...hooks} />)
  expect(row('OpenLabel Score')[0]).toHaveTextContent(/\(\+\d+\)/)
  expect(row('Sugars')[0].firstChild).toHaveClass('compare-better')
  expect(row('Fiber')[0].firstChild).not.toHaveClass('compare-better')
  expect(row('Protein Density')[0]).toHaveTextContent('10 g / 100 kcal')
  expect(row('Ingredient Watch')[1]).toHaveTextContent('1 listed · 1 check source')
  expect(row('Additives')[1]).toHaveTextContent('1 · high')
  fireEvent.click(screen.getByRole('button', { name: a.name }))
  expect(hooks.open).toHaveBeenCalledWith(a.barcode)
  fireEvent.click(screen.getByRole('button', { name: 'Swap' }))
  expect(hooks.swap).toHaveBeenCalled()
})

it('opens the requested picker and accepts valid manual or recent history barcodes', () => {
  render(<Compare slots={[{ barcode: a.barcode, product: a }, {}]} preferences={{}} entries={[{
    barcode: b.barcode, name: b.name, scannedAt: 1, id: 'recent',
  }]} {...hooks} />)
  expect(screen.getByRole('heading', { name: 'Pick product B' })).toBeVisible()
  fireEvent.change(screen.getByLabelText('Enter barcode'), { target: { value: '123' } })
  fireEvent.click(screen.getByRole('button', { name: 'Use barcode' }))
  expect(screen.getByRole('alert')).toHaveTextContent('valid barcode')
  fireEvent.click(screen.getByRole('button', { name: b.name }))
  expect(hooks.pick).toHaveBeenCalledWith(1, b.barcode, undefined)
  fireEvent.click(screen.getByRole('button', { name: 'Change product A' }))
  fireEvent.change(screen.getByLabelText('Enter barcode'), { target: { value: b.barcode } })
  fireEvent.click(screen.getByRole('button', { name: 'Use barcode' }))
  expect(hooks.pick).toHaveBeenCalledWith(0, b.barcode, undefined)
})

it('does not rank per-100 amounts across mass and volume or rank unknown values', () => {
  render(<Compare slots={[{ barcode: a.barcode, product: a }, { barcode: b.barcode, product: { ...b, category: 'beverage', nutriments: { sugars: 12 } } }]}
    preferences={{}} entries={[]} {...hooks} />)
  expect(row('Sugars')[0].firstChild).not.toHaveClass('compare-better')
  expect(row('Sugars')[1]).toHaveTextContent('12 g / 100 mL')
  expect(row('Protein Density')[1]).toHaveTextContent('—')
})
