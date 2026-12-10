import { expect, it } from 'vitest'
import { buildUrlState, parseUrlState } from './urlState'

const url = (path: string) => new URL(path, 'https://example.org')
const a = '3017620422003'
const b = '3068320055008'

it.each(['/', '/openlabel/'])('round-trips product and comparison links under %s', path => {
  const product = { kind: 'product', barcode: a } as const
  const compare = parseUrlState(url(`${path}?compare=${a}%2C${b}`))
  expect(compare).toEqual({ kind: 'compare', barcodes: [a, b] })
  expect(buildUrlState(url(path), product)).toBe(`${path}?barcode=${a}`)
  expect(parseUrlState(url(buildUrlState(url(path), product)))).toEqual(product)
  expect(buildUrlState(url(`${path}?barcode=${b}`), compare)).toBe(`${path}?compare=${a},${b}`)
})

it('preserves a single picked slot and ignores malformed parameters', () => {
  expect(parseUrlState(url(`/?compare=${a}`))).toEqual({ kind: 'compare', barcodes: [a, null] })
  expect(parseUrlState(url(`/?compare=,${b}`))).toEqual({ kind: 'compare', barcodes: [null, b] })
  expect(parseUrlState(url(`/?compare=bad,${b}`))).toEqual({ kind: 'compare', barcodes: [null, b] })
  expect(parseUrlState(url(`/?compare=${a},${b},&barcode=${a}`))).toEqual({ kind: 'product', barcode: a })
  for (const query of ['', '?compare=', '?compare=bad,123', '?barcode=', '?barcode=3017620422004']) {
    expect(parseUrlState(url(`/${query}`))).toEqual({ kind: 'tab' })
  }
  expect(buildUrlState(url(`/openlabel/?ref=share&compare=${a},${b}#top`), { kind: 'tab' })).toBe('/openlabel/?ref=share#top')
})
