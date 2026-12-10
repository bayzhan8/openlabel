import { list, record, strings, text } from './shared'

function words(value: string) {
  return value.toLowerCase().replace(/^[a-z]{2}:/, '').replaceAll(/[-_]/g, ' ').trim()
}

function shapeMaterial(value: string) {
  const shape = words(value)
  if (/^(?:(?:food|drink|beverage|metal) )?cans?$|^tin cans?$/.test(shape)) return 'Metal can'
  if (/^(?:(?:beverage|drink|milk|juice) )?(?:cartons?|bricks?)$/.test(shape)) return 'Carton'
}

function material(value: string) {
  const tag = words(value)
  if (/\b(?:tetra ?pak|cartons?|composite paper|cardboard composite)\b/.test(tag)) return 'Carton'
  if (/\b(?:plastics?|pet|pete|hdpe|ldpe|pehd|peld|pvc|pp|ps|pla|polystyrene|polyethylene|polypropylene|polyamide)\b/.test(tag)) return 'Plastic'
  if (/\bglass\b/.test(tag)) return 'Glass'
  if (/\b(?:metals?|aluminium|aluminum|steel|tinplate|tin foil)\b/.test(tag)) return 'Metal'
  if (/\b(?:paper|paperboard|cardboard|corrugated)\b/.test(tag)) return 'Paper / cardboard'
  if (/\b(?:wood|wooden)\b/.test(tag)) return 'Wood'
  if (/\bcork\b/.test(tag)) return 'Cork'
  if (/\bceramics?\b/.test(tag)) return 'Ceramic'
}

export function packagingMaterials(product: Record<string, unknown>) {
  const rawTags = strings(product.packaging_tags).map(value => value.replace(/^[a-z]{2}:/i, '').split('(')[0].trim())
  const entries = [
    ...list(product.packagings).map(entry => ({ shape: text(record(entry).shape) ?? '', material: text(record(entry).material) ?? '' })),
    ...rawTags.map(tag => {
      const [shape, material] = tag.split(/:\s+/)
      return { shape, material: material ?? shape }
    }),
  ]
  const shapes = entries.map(entry => shapeMaterial(entry.shape))
  const reported = new Set<string>()
  for (const tag of strings(product.packaging_materials_tags)) {
    const found = material(tag)
    if (found) reported.add(found === 'Metal' && shapes.includes('Metal can') ? 'Metal can' : found)
  }
  for (const [index, entry] of entries.entries()) {
    const found = shapes[index] ?? material(entry.material)
    if (found === 'Metal' && entry.shape === entry.material && shapes.includes('Metal can')) continue
    if (found) reported.add(found)
  }
  return reported.size ? [...reported] : undefined
}
