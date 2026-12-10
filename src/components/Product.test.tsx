// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { NormalizedProduct } from '../types/product'
import { Product } from './Product'

afterEach(cleanup)
const product: NormalizedProduct = {
  barcode: '00036000291452', name: 'Test label', ingredientsText: 'Pork, sodium nitrite, whey',
  allergens: ['en:sesame'], additivesTags: ['en:e250'], nova: 4,
  nutriments: { energyKj: 400, sugars: 0, saturatedFat: 1, salt: 0.2, protein: 4 },
  sources: { name: 'open-food-facts' },
}
const handlers = { toggle: vi.fn(), refresh: vi.fn(), save: vi.fn(), open: vi.fn(), compare: vi.fn() }

it('shows the cap, allergen tags, raw ingredient matches, metadata and citations', () => {
  render(<Product barcode={product.barcode} product={product} preferences={{ flags: ['milk', 'sesame'] }}
    alternatives={[]} saved={false} {...handlers} />)
  expect(screen.getByRole('alert')).toHaveTextContent('Milk, Sesame')
  expect(screen.getByText(/Score capped at 49\/100/)).toBeInTheDocument()
  const ingredients = screen.getByRole('button', { name: 'Ingredients' })
  expect(ingredients).toHaveAttribute('aria-expanded', 'false')
  expect(screen.queryByRole('region', { name: 'Ingredients and metadata' })).not.toBeInTheDocument()
  fireEvent.click(ingredients)
  expect(ingredients).toHaveAttribute('aria-expanded', 'true')
  expect(screen.getByText(/Ultra-processed foods/)).toBeInTheDocument()
  expect(within(screen.getByRole('region', { name: 'Ingredients and metadata' })).getByText('sodium nitrite').tagName).toBe('MARK')
  fireEvent.click(screen.getByRole('button', { name: 'Additives' }))
  fireEvent.click(within(screen.getByRole('region', { name: /Additives/ })).getByText('Sodium nitrite', { exact: true }))
  expect(screen.getByText('Detected by taxonomy and ingredient text.')).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'IARC' })).toHaveAttribute('href', expect.stringContaining('iarc.who.int'))
})

it.each([
  ['Roasted SESAME seeds', false],
  ['Oats, sesameseed', true],
  [undefined, true],
] as const)('always displays allergen tags independently of preferences for ingredient text %s', (ingredientsText, incomplete) => {
  render(<Product barcode={product.barcode} product={{ ...product, ingredientsText }} preferences={{ showIngredientWatch: false }}
    alternatives={[]} saved={false} {...handlers} />)
  fireEvent.click(screen.getByRole('button', { name: 'Ingredient watch & allergens' }))
  expect(screen.getByText('Tagged allergens:').parentElement).toHaveTextContent('Tagged allergens: sesame')
  fireEvent.click(screen.getByRole('button', { name: 'Ingredients' }))
  const ingredients = within(screen.getByRole('region', { name: 'Ingredients and metadata' }))
  expect(Boolean(ingredients.queryByText(/Upstream ingredient text may be incomplete/))).toBe(incomplete)
})

it('allows completing a product without nutrition and keeps missing values out of storage', async () => {
  const save = vi.fn().mockResolvedValue(undefined)
  render(<Product barcode={product.barcode} product={{ ...product, nutriments: {} }} preferences={{}}
    alternatives={[]} saved={false} {...handlers} save={save} />)
  expect(screen.getByText('Not enough nutrition data to calculate a score.')).toBeInTheDocument()
  fireEvent.change(screen.getByLabelText('Sugars (g)'), { target: { value: '0' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save local product' }))
  await waitFor(() => expect(save).toHaveBeenCalledWith(expect.objectContaining({
    nutriments: { sugars: 0 }, sources: expect.objectContaining({ 'nutriments.sugars': 'custom' }),
  })))
})
