import { describe, expect, it } from 'vitest'
import { normalizeBarcode } from './barcode'

describe('normalizeBarcode', () => {
  it.each(['036000291452', '0036000291452', '00036000291452'])('unifies %s', value => {
    expect(normalizeBarcode(value)?.gtin).toBe('00036000291452')
    expect(normalizeBarcode(value)?.queries).toContain('036000291452')
    expect(normalizeBarcode(value)?.queries).toContain('0036000291452')
  })
  it('accepts EAN-8', () => expect(normalizeBarcode(' 96385074 ')?.format).toBe('ean8'))
  it('keeps independent GTIN-14 packaging indicators', () =>
    expect(normalizeBarcode('10036000291459')?.queries).toEqual(['10036000291459']))
  it.each(['abc', '036000291453', '96385075', '0036000291453', '10036000291458', '0360 00291452'])('rejects %s', value =>
    expect(normalizeBarcode(value)).toBeNull())
  it.each([
    ['01234505', '012000003455'], ['01234514', '012100003454'], ['01234523', '012200003453'],
    ['01234531', '012300000451'], ['01234543', '012340000053'], ['01234558', '012345000058'],
    ['01234565', '012345000065'], ['11234555', '112345000055'],
  ])('expands UPC-E %s', (short, long) =>
    expect(normalizeBarcode(short, 'upce')?.queries).toContain(long))
  it('makes an ambiguous barcode format explicit', () => {
    expect(normalizeBarcode('00000000')?.format).toBe('ean8')
    expect(normalizeBarcode('00000000', 'upce')?.format).toBe('upce')
    expect(normalizeBarcode('96385074', 'upce')).toBeNull()
    expect(normalizeBarcode('01234505')?.format).toBe('upce')
  })
  it('does not query an unrelated EAN-8 when the camera identifies a dual-valid UPC-E', () => {
    expect(normalizeBarcode('01000009')?.gtin).toBe('00000001000009')
    expect(normalizeBarcode('01000009', 'upce')).toEqual({
      gtin: '00010000000009', format: 'upce', queries: ['010000000009', '0010000000009', '00010000000009'],
    })
  })
})
