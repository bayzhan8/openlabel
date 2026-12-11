// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ProductVisual } from './ProductVisual'
import type { NormalizedProduct } from '../types/product'

afterEach(cleanup)

const categories: [Pick<NormalizedProduct, 'name' | 'category' | 'categories'>, string][] = [
  [{ name: 'Oat milk' }, 'beverage'],
  [{ category: 'water' }, 'beverage'],
  [{ name: 'Peanut butter' }, 'spread'],
  [{ name: 'Cocoa & Hazelnut', categories: ['en:chocolates', 'en:hazelnut-spreads'] }, 'spread'],
  [{ name: 'Greek yogurt', category: 'beverage' }, 'dairy'],
  [{ category: 'cheese' }, 'dairy'],
  [{ name: 'Wholemeal bread' }, 'grain'],
  [{ name: 'Chocolate protein bar' }, 'snack'],
  [{ name: 'Chunk light tuna' }, 'protein'],
  [{ category: 'red-meat' }, 'protein'],
  [{ name: 'Extra virgin olive oil' }, 'oil'],
  [{ name: 'Almonds', categories: ['en:seeds'] }, 'produce'],
  [{ name: 'Mystery assortment' }, 'package'],
]

it.each(categories)('draws the right placeholder for %j', (product, kind) => {
  const { container } = render(<ProductVisual product={product} />)
  expect(container.querySelector('[data-illustration]')).toHaveAttribute('data-illustration', kind)
  expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true')
})

it('replaces a broken photo with the illustration and tries a new URL immediately', () => {
  const { container, rerender } = render(<ProductVisual product={{ name: 'Jam', imageUrl: 'https://example.test/broken.jpg' }} />)
  fireEvent.error(container.querySelector('img')!)
  expect(container.querySelector('img')).toBeNull()
  expect(container.querySelector('[data-illustration="spread"] svg')).toBeInTheDocument()

  rerender(<ProductVisual product={{ name: 'Jam', imageUrl: 'https://example.test/working.jpg' }} />)
  const image = container.querySelector('img')!
  expect(image).toHaveAttribute('src', 'https://example.test/working.jpg')
  expect(image).toHaveAttribute('referrerpolicy', 'no-referrer')
  fireEvent.load(image)
  expect(image).toHaveAttribute('data-loaded', 'true')
  expect(container.querySelector('svg')).toBeNull()
})
