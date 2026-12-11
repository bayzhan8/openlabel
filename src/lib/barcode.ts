export type BarcodeFormat = 'ean8' | 'upca' | 'upce' | 'ean13' | 'gtin14'

export interface NormalizedBarcode {
  gtin: string
  format: BarcodeFormat
  queries: string[]
}

function validCheckDigit(value: string): boolean {
  const digits = [...value].reverse().map(Number)
  return digits.reduce((sum, digit, index) => sum + digit * (index % 2 ? 3 : 1), 0) % 10 === 0
}

function expandUpce(value: string): string | null {
  if (!/^[01][0-9]{7}$/.test(value)) return null
  const [system, a, b, c, d, e, f, digit] = value
  const tail = Number(f)
  if (tail <= 2) return `${system}${a}${b}${f}0000${c}${d}${e}${digit}`
  if (tail === 3) return `${system}${a}${b}${c}00000${d}${e}${digit}`
  if (tail === 4) return `${system}${a}${b}${c}${d}00000${e}${digit}`
  return `${system}${a}${b}${c}${d}${e}0000${f}${digit}`
}

export function normalizeBarcode(input: string, hint?: BarcodeFormat): NormalizedBarcode | null {
  const value = input.trim()
  if (!/^\d+$/.test(value)) return null
  const lengths: Partial<Record<number, BarcodeFormat>> = { 8: 'ean8', 12: 'upca', 13: 'ean13', 14: 'gtin14' }
  const ordinary = lengths[value.length]
  let format = hint ?? ordinary
  if (!hint && value.length === 8 && !validCheckDigit(value)) format = 'upce'
  if (!format || (format !== 'upce' && format !== ordinary)) return null
  const expanded = format === 'upce' ? expandUpce(value) : value
  if (!expanded || !validCheckDigit(expanded)) return null
  const gtin = expanded.padStart(14, '0')
  const queries = new Set(format === 'upce' && validCheckDigit(value) ? [] : [value])
  if (format === 'ean8' || (format === 'gtin14' && gtin.startsWith('000000'))) queries.add(gtin.slice(6))
  else {
    if (gtin.startsWith('00')) queries.add(gtin.slice(2))
    if (gtin.startsWith('0')) queries.add(gtin.slice(1))
  }
  queries.add(gtin)
  return { gtin, format, queries: [...queries] }
}
