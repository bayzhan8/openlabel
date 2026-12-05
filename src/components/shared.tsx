import type { DatabaseSource, NormalizedProduct, ProductCategory, ScoreBreakdown } from '../types/product'

export const providerNames: Record<DatabaseSource, string> = {
  custom: 'Local', 'open-food-facts': 'Open Food Facts', 'usda-fdc': 'USDA FDC',
  'open-products-facts': 'Open Products Facts', upcitemdb: 'UPCitemdb',
}
export const categoryNames: Record<ProductCategory, string> = {
  general: 'General food', beverage: 'Beverage', water: 'Plain water', 'fat-oil-nuts-seeds': 'Fat, oil, nuts or seeds',
  cheese: 'Cheese', 'red-meat': 'Red meat',
}
export const formatNumber = (number: number) => new Intl.NumberFormat('en', { maximumFractionDigits: 2 }).format(number)
export const readable = (tag: string) => tag.replace(/^[a-z]{2}:/, '').replaceAll('-', ' ')
export const dateLabel = (time: number) => new Date(time).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

export function SourcePills({ product }: { product: NormalizedProduct }) {
  const sources = new Set(Object.values(product.sources))
  return <div className="badges" aria-label="Data sources">{[...sources].map(source =>
    <span className="badge" key={source}>{providerNames[source]}</span>)}</div>
}

export function ScoreBadge({ score }: { score: ScoreBreakdown }) {
  return <span className="badge" data-tone={score.verdict?.toLowerCase()}>
    {score.total === null ? 'No score' : `${score.total}/100`}{score.nutriScore ? ` · ${score.nutriScore.grade}` : ''}
  </span>
}
