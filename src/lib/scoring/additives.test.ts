import { expect, it } from 'vitest'
import { additiveDataset } from '../../data/additives'
import { parseAdditives } from './additives'

it('extracts structured and raw additives without counting duplicates', () => {
  const matches = parseAdditives('SODIUM NITRITE, Red No. 40, Yellow 5, aspartame, carrageenan, BHT, potassium bromate, titanium dioxide, high-fructose corn syrup', ['en:e250', 'en:e951'])
  expect(matches.map(item => item.id).sort()).toEqual(['e102', 'e129', 'e171', 'e250', 'e321', 'e407', 'e924a', 'e951', 'hfcs'])
})
it('matches whole aliases and codes, not substrings', () => {
  expect(parseAdditives('flower, BHTish, sodium nitrites, E-250; E 150d and E150')).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: 'e250' }), expect.objectContaining({ id: 'e150d' })]),
  )
  expect(parseAdditives('flower, BHTish, sodium nitrites, E2500, de250x', ['en:e2500'])).toEqual([])
})
it('has at least 150 unique documented entries', () => {
  expect(additiveDataset.length).toBeGreaterThanOrEqual(150)
  expect(new Set(additiveDataset.map(item => item.id)).size).toBe(additiveDataset.length)
  expect(additiveDataset.every(({ name, explanation, citations }) => name && explanation && citations.length)).toBe(true)
})
it('links to each E-number in the upstream taxonomy and avoids generic citation pages', () => {
  for (const { id, citations } of additiveDataset) {
    if (id.startsWith('e')) expect(citations, id).toContain(`https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/taxonomies/additives.txt#:~:text=${encodeURIComponent(`en: E${id.slice(1)}`)}`)
    for (const citation of citations.filter(url => url !== 'https://www.efsa.europa.eu/en/topics/topic/aspartame')) {
      expect(citation, id).not.toMatch(/\/topics\/topic\/|food-additives-contaminants-jecfa-database\/?$|\/list-of-classifications\/?$|\/chemical-cuisine\/?$|fdcc\/\?set=FoodSubstances$/i)
    }
  }
})
it('has specific scientific references for the major additives', () => {
  const major = ['e150d', 'e338', 'e250', 'e251', 'e951', 'e950', 'e129', 'e102', 'e110', 'e171', 'e320', 'e321', 'e407', 'e211', 'e621']
  const citations = new Map(additiveDataset.map(additive => [additive.id, additive.citations]))
  for (const code of major) expect(citations.get(code), code).toContainEqual(expect.stringMatching(/^https:\/\/(?:doi\.org\/10\.2903\/j\.efsa\.|pmc\.ncbi\.nlm\.nih\.gov\/articles\/PMC\d+\/|www\.efsa\.europa\.eu\/en\/(?:press\/news\/140715|topics\/topic\/aspartame)$)/))
  expect(citations.get('e951')).toContainEqual(expect.stringContaining('www.iarc.who.int/news-events/aspartame'))
})
