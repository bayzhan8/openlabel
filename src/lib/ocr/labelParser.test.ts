import { expect, it } from 'vitest'
import { parseLabel } from './labelParser'

it('normalizes a US Nutrition Facts panel with serving mass and sodium', () => {
  const result = parseLabel([
    'Nutrition Facts', '8 servings per container', 'Serving size 2/3 cup (55g)', 'Amount per serving',
    'Calories 220', 'Total Fat 8g 10%', 'Saturated Fat 1g 5%', 'Trans Fat 0g',
    'Sodium 230mg 10%', 'Total Carbohydrate 37g', 'Dietary Fiber 4g', 'Total Sugars 12g',
    'Includes 10g Added Sugars 20%', 'Protein 3g', 'Ingredients: Wheat, sunflower oil.',
  ].join('\n'))
  expect(result).toMatchObject({
    basis: 'per_serving', convertedFromServing: true, servingSize: '2/3 cup (55g)', servingQuantityG: 55,
    energyKcal: 220, energyKj: 920.48, saltG: 0.575, saturatedFatG: 1, fatG: 8,
    sugarsG: 12, fiberG: 4, proteinG: 3, ingredientsText: 'Wheat, sunflower oil.',
  })
  expect(result.nutriments.energyKj).toBeCloseTo(1673.6)
  expect(result.nutriments.salt).toBeCloseTo(0.575 / 0.55)
  expect(result.nutriments.totalCarbohydrates).toBeCloseTo(37 / 0.55)
  expect(result.confidenceNotes.join(' ')).toContain('Converted per-serving amounts to per 100 g using 55 g per serving.')
})

it('parses a European table and does not rescale its per-100 values', () => {
  const result = parseLabel([
    'Nutrition information per 100 g', 'Energy 1900 kJ / 454 kcal', 'Fat 16,2 g',
    'of which saturates 4,5g', 'Carbohydrate 68 g', 'of which sugars 2,3 g',
    'Fibre 5 g', 'Protein 7 g', 'Salt 0,77 g', 'Serving size: 30 g',
  ].join('\n'))
  expect(result).toMatchObject({
    basis: 'per_100g', unit: 'g', convertedFromServing: false, servingQuantityG: 30, energyKcal: 454,
    nutriments: { energyKj: 1900, totalFat: 16.2, saturatedFat: 4.5, sugars: 2.3, fiber: 5, protein: 7, salt: 0.77 },
  })
  expect(result.nutriments.carbohydrates).toBe(68)
})

it.each([
  ['per 100 mL', 'mL'], ['per 100g', 'g'], ['Average values / 100 ml', 'mL'],
])('recognizes per-100 wording and units: %s', (header, unit) => {
  expect(parseLabel(header + '\nEnergy 167 kJ\nSugars 4.5 g')).toMatchObject({
    basis: 'per_100g', unit, energyKcal: expect.closeTo(167 / 4.184), nutriments: { energyKj: 167, sugars: 4.5 },
  })
})

it.each([
  ['Per serving | Per 100 g', '5 g | 10 g', '100 kcal | 200 kcal'],
  ['Per 100 g | Per serving', '10 g | 5 g', '200 kcal | 100 kcal'],
])('picks the per-100 column in a dual-column table: %s', (header, sugars, energy) => {
  expect(parseLabel(header + '\nEnergy ' + energy + '\nSugars ' + sugars)).toMatchObject({
    convertedFromServing: false, energyKcal: 200, nutriments: { energyKj: 836.8, sugars: 10 },
  })
})

it('repairs digit lookalikes and accepts bare or spaced quantities', () => {
  expect(parseLabel('per 100g\nFat l0 g\nSaturates Og\nSugars 1Og\nSalt 0 , 25 g\nFibre 5\nProtein:\n 6g\nCalories: 110').nutriments)
    .toEqual({ totalFat: 10, saturatedFat: 0, sugars: 10, salt: 0.25, fiber: 5, protein: 6, energyKj: 460.24 })
})

it.each([
  ['Total Sugars 12g\nIncludes 10g Added Sugars 20%', 12],
  ['Total Sugars Og\nAdded Sugars 3g', 0],
  ['Includes 3g Added Sugars 6%', 3],
  ['Added sugars 4g', 4],
])('uses total sugars first: %s', (text, sugars) => {
  const result = parseLabel('Per 100 g\n' + text)
  expect(result.nutriments.sugars).toBe(sugars)
  expect(result.confidenceNotes.some(note => note.startsWith('Only added sugars'))).toBe(!text.startsWith('Total'))
})

it.each([
  ['Sodium 120 mg\nSalt 0 g', 0], ['Sodium 0.2 g', 0.5], ['Sodium 120', 0.3], ['Salt 200 mg', 0.2],
])('uses direct salt or converts sodium: %s', (line, salt) => {
  expect(parseLabel('per 100g\n' + line).nutriments.salt).toBe(salt)
})

it.each([
  ['Contains: Milk', 'Cane sugar, milk, cocoa.'],
  ['Distributed by Example', 'Cane sugar, milk, cocoa.'],
  ['Nutrition Facts\nCalories 50', 'Cane sugar, milk, cocoa.'],
  ['', 'Cane sugar, milk, cocoa.'],
])('reads multiline ingredients up to the next section: %s', (end, expected) => {
  expect(parseLabel('INGREDIENTS:\nCane sugar, milk,\n cocoa.\n' + end).ingredientsText).toBe(expected)
})

it.each([
  ['USDA Organic', true], ['CERTIFIED\nORGANIC', true], ['Ingredients: organic sugar.', false],
])('only reads explicit organic claims: %s', (line, organic) => {
  expect(parseLabel(line).organic).toBe(organic)
})

it.each(['Serving size 0 g', 'Serving size: 1 slice', 'Nutrition Facts'])('does not fill unconvertible serving data: %s', serving => {
  expect(parseLabel(serving + '\nCalories 90\nProtein 2g')).toMatchObject({
    basis: 'per_serving', convertedFromServing: false, energyKcal: 90, proteinG: 2, nutriments: {},
    confidenceNotes: expect.arrayContaining([expect.stringContaining('No usable serving weight or volume')]),
  })
})

it('uses mL for a measured liquid serving and preserves Calories on the same line', () => {
  expect(parseLabel('Serving size: 250 mL Calories: 110\nSugars 13g')).toMatchObject({
    unit: 'mL', servingSize: '250 mL', servingQuantityG: 250, convertedFromServing: true,
    nutriments: { energyKj: 184.096, sugars: 5.2 },
  })
})

it('leaves garbled or missing amounts and percentages blank', () => {
  const result = parseLabel('per 100g\nSalt ?g\nSugars 12%\nCalories from Fat 100\nProtein n/a\nIngredients: ')
  expect(result.nutriments).toEqual({})
  expect(result.ingredientsText).toBeUndefined()
  expect(result.confidenceNotes).toEqual([])
})
