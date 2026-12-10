import { expect, it } from 'vitest'
import type { Nutriments } from '../../types/product'
import { hyperpalatable } from './hyperpalatable'

const base: Nutriments = { energyKj: 376.56, totalFat: 0, sugars: 0, carbohydrates: 0, salt: 0 }
const check = (nutriments: Nutriments) => hyperpalatable({ nutriments: { ...base, ...nutriments } })

it.each([
  [1.99, 4.6, 'no'], [2, 4.6, 'no'], [2.01, 4.6, 'yes'],
  [2.1, 4.49, 'no'], [2.1, 4.5, 'no'], [2.1, 4.51, 'yes'],
])('uses strict fat and sugar cutoffs (%s g fat, %s g sugars)', (totalFat, sugars, status) => {
  expect(check({ totalFat, sugars }).status).toBe(status)
})

it.each([
  [2.49, 0.75, 'no'], [2.5, 0.75, 'no'], [2.51, 0.75, 'yes'],
  [2.6, 0.7499, 'no'], [2.6, 0.75, 'yes'], [2.6, 0.751, 'yes'],
])('uses strict fat and inclusive sodium cutoffs (%s g fat, %s g salt)', (totalFat, salt, status) => {
  expect(check({ totalFat, salt }).status).toBe(status)
})

it.each([
  [11.99, 0.5, 'no'], [12, 0.5, 'no'], [12.01, 0.5, 'yes'],
  [12.1, 0.4999, 'no'], [12.1, 0.5, 'yes'], [12.1, 0.51, 'yes'],
])('excludes fiber and sugar and applies the carb and sodium cutoffs (%s g total carb, %s g salt)', (totalCarbohydrates, salt, status) => {
  expect(check({ carbohydrates: undefined, totalCarbohydrates, fiber: 1, sugars: 2, salt }).status).toBe(status)
})

it('reports every matching combination with the values used', () => {
  expect(check({ totalFat: 3, carbohydrates: 15, sugars: 5, salt: 0.75 })).toMatchObject({
    status: 'yes',
    matches: [
      { id: 'fat-sugars', fat: expect.closeTo(30), sugars: expect.closeTo(22.22) },
      { id: 'fat-sodium', fat: expect.closeTo(30), sodium: 0.3 },
      { id: 'carbs-sodium', carbs: expect.closeTo(44.44), sodium: 0.3 },
    ],
  })
})

it('uses carbs excluding fiber as-is or requires fiber for total carbs', () => {
  expect(check({ carbohydrates: 12, sugars: 2, fiber: 5, salt: 0.5 }).status).toBe('yes')
  expect(check({ carbohydrates: undefined, totalCarbohydrates: 12, salt: 0.5 }).status).toBe('unknown')
})

it('does not turn missing or invalid data into a negative finding', () => {
  expect(check({ carbohydrates: undefined }).status).toBe('unknown')
  expect(check({ totalFat: NaN }).status).toBe('unknown')
  expect(check({ energyKj: 0 }).status).toBe('unknown')
  expect(check({ sugars: undefined, totalFat: 3, salt: 0.75 }).status).toBe('yes')
})

it('does not apply the solid-food definition to beverages, water or infant formula', () => {
  const nutriments = { ...base, totalFat: 3, sugars: 5 }
  expect(hyperpalatable({ category: 'beverage', nutriments })).toEqual({ status: 'unknown', reason: 'liquid' })
  expect(hyperpalatable({ category: 'water', nutriments })).toEqual({ status: 'unknown', reason: 'liquid' })
  expect(hyperpalatable({ categories: ['en:infant-formulas'], nutriments })).toEqual({ status: 'unknown', reason: 'liquid' })
})
