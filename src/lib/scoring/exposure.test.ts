import { expect, it } from 'vitest'
import { categoryExposure } from './exposure'

it.each([
  ['arsenic', { categories: ['en:rice-based-products'] }],
  ['arsenic', { name: 'Infant brown rice cereal' }],
  ['arsenic', { ingredientsText: 'Oats, brown rice flour, oats' }],
  ['mercury', { categories: ['en:canned-fishes'] }],
  ['mercury', { name: 'Premium chunk light tuna in water' }],
  ['mercury', { name: 'Swordfish steaks' }],
  ['mercury', { name: 'King mackerel fillets' }],
  ['mercury', { name: 'Shark steaks' }],
  ['mercury', { name: 'Tilefish' }],
  ['mercury', { ingredientsText: 'Water, anchovy, salt' }],
  ['cocoa-metals', { categories: ['en:dark-chocolates'] }],
  ['cocoa-metals', { name: 'Unsweetened cocoa powder' }],
  ['cocoa-metals', { ingredientsText: 'Sugar, cocoa solids, cocoa butter' }],
] as const)('%s guidance from %j', (id, product) => {
  expect(categoryExposure(product).map(note => note.id)).toEqual([id])
})

it.each([
  { name: 'Black licorice' },
  { name: 'Seasoned rice vinegar', categories: ['en:rice-vinegars'] },
  { ingredientsText: 'Rice vinegar, rice bran oil, rice starch' },
  { name: 'White chocolate', ingredientsText: 'Milk, sugar, cocoa butter' },
  { name: 'Milk chocolate', categories: ['en:milk-chocolates'], ingredientsText: 'Milk, cocoa mass, sugar' },
  { name: 'Vegan tuna', categories: ['en:fish-substitutes'], ingredientsText: 'Peas, water' },
  { name: 'Shark gummies', ingredientsText: 'Sugar, gelatin' },
  { name: 'Potato chips', ingredientsText: 'Potatoes, fish oil' },
])('does not match %j', product => {
  expect(categoryExposure(product)).toEqual([])
})
