import { expect, it } from 'vitest'
import { packagingMaterials } from './packaging'

it('combines taxonomy materials, structured components and material tags without duplicating them', () => {
  expect(packagingMaterials({
    packaging_materials_tags: ['en:pet-1-polyethylene-terephthalate', 'en:aluminium'],
    packagings: [{ material: 'en:aluminium', shape: 'en:drink-can' }, { material: 'en:pp-5-polypropylene', shape: 'en:lid' }],
    packaging_tags: ['en:jar: clear glass (recycle)', 'en:lid: plastic (recycle in sorting bin)', 'en:cork'],
  })).toEqual(['Plastic', 'Metal can', 'Glass', 'Cork'])
})

it('distinguishes cans and cartons without guessing materials from ambiguous shapes', () => {
  expect(packagingMaterials({
    packaging_materials_tags: ['en:paperboard'],
    packagings: [{ shape: 'en:food-can' }, { shape: 'en:brick' }, { shape: 'en:jar' }],
    packaging_tags: ['en:bottle', 'en:unknown-packaging', 'en:wrapper: paper (recycle with plastics)'],
  })).toEqual(['Paper / cardboard', 'Metal can', 'Carton'])
  expect(packagingMaterials({ packagings: [{ shape: 'en:bottle', material: 'en:unknown' }] })).toBeUndefined()
})
