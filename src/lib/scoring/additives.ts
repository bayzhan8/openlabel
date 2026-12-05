import { additiveDataset } from '../../data/additives'
import type { AdditiveMatch } from '../../types/product'

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const normalize = (value: string) => value.normalize('NFKC').toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
const whole = (alias: string) => `(?:^| )${escape(normalize(alias))}(?= |$)`
const subtypePattern = new RegExp(`(^| )e ?(${additiveDataset.flatMap(({ id }) =>
  /^e\d{3,4}[a-z]$/.test(id) ? id.slice(1, -1) + ' ' + id.at(-1) : []).join('|')})(?= |$)`, 'gu')

const matchers = additiveDataset.map(({ aliases, ...additive }) => {
  const code = /^e(\d{3,4})([a-z])?$/.exec(additive.id)
  const patterns = [additive.name, ...aliases].map(whole)
  if (code) patterns.push(`(?:^| )e ?${code[1]}${code[2] ?? ''}(?= |$)`)
  return { additive, pattern: new RegExp(patterns.join('|'), 'u') }
})

export function parseAdditives(ingredients?: string, tags: readonly string[] = []): AdditiveMatch[] {
  const raw = normalize(ingredients ?? '').replace(subtypePattern, (_, before: string, code: string) =>
    `${before}e${code.replace(' ', '')}`)
  const structured = new Set(tags.map(tag => tag.trim().toLowerCase().replace(/^[a-z]{2}:/, '').replace(/[\s-]/g, '')))
  return matchers.flatMap(({ additive, pattern }) => {
    const detectedBy: NonNullable<AdditiveMatch['detectedBy']> = []
    if (structured.has(additive.id)) detectedBy.push('taxonomy')
    if (pattern.test(raw)) detectedBy.push('ingredient text')
    return detectedBy.length ? [{ ...additive, detectedBy }] : []
  })
}

export function additiveSpans(ingredients: string, matches: AdditiveMatch[]): [number, number][] {
  const ids = new Set(matches.filter(item => item.detectedBy?.includes('ingredient text')).map(item => item.id))
  const tokens = Array.from(ingredients.matchAll(/[\p{L}\p{N}]+/gu))
  const spans: [number, number][] = []
  for (let first = 0; first < tokens.length; first++) {
    for (let last = Math.min(tokens.length - 1, first + 9); last >= first; last--) {
      const start = tokens[first].index
      const end = tokens[last].index + tokens[last][0].length
      const candidate = normalize(ingredients.slice(start, end)).replace(subtypePattern, (_, before: string, code: string) =>
        before + 'e' + code.replace(' ', ''))
      if (!matchers.some(({ additive, pattern }) => ids.has(additive.id) &&
        new RegExp('^(?:' + pattern.source + ')$', 'u').test(candidate))) continue
      spans.push([start, end])
      first = last
      break
    }
  }
  return spans
}
