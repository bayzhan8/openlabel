import { useState } from 'react'
import type { ReactNode } from 'react'
import { additiveSpans } from '../lib/scoring/additives'
import { calculateOpenLabelScore } from '../lib/scoring/openlabel'
import { matchingFlags } from '../lib/preferences'
import type { ProviderError } from '../lib/db/waterfall'
import type { AdditiveMatch, NormalizedProduct, NutriGrade, RiskTier, ScoreBreakdown, UserPreferences } from '../types/product'
import { ProductForm } from './ProductForm'
import { ScoreBadge, SourcePills, categoryNames, formatNumber, providerNames, readable } from './shared'

const levels: Record<RiskTier, number> = { high: 0, moderate: 1, limited: 2, none: 3 }
const grades: NutriGrade[] = ['A', 'B', 'C', 'D', 'E']
const nova: Record<number, string> = {
  1: 'Unprocessed or minimally processed foods', 2: 'Processed culinary ingredients',
  3: 'Processed foods', 4: 'Ultra-processed foods',
}

function citationName(url: string) {
  if (url.includes('openfoodfacts.org')) return 'Open Food Facts'
  if (url.includes('efsa.') || url.includes('10.2903')) return 'EFSA'
  if (url.includes('iarc.') || url.includes('monographs.')) return 'IARC'
  if (url.includes('who.int') || url.includes('fao.org')) return 'WHO / JECFA'
  if (url.includes('fda.gov')) return 'FDA'
  if (url.includes('cspinet.org')) return 'CSPI'
  return 'Source'
}

export function ScoreCard({ score }: { score: ScoreBreakdown }) {
  const reasons = [
    score.additives.some(item => item.risk === 'high') ? 'a high-risk additive' : '',
    score.nutriScore && ['D', 'E'].includes(score.nutriScore.grade) ? `Nutri-Score ${score.nutriScore.grade}` : '',
  ].filter(Boolean)
  return <section className="card stack" aria-labelledby="score-heading">
    <h3 id="score-heading">OpenLabel score</h3>
    <div className="score-head" data-tone={score.verdict?.toLowerCase()}>
      <div><strong className="score-value">{score.total ?? '—'}</strong><span className="mono"> / 100</span></div>
      <span className="badge">{score.verdict ?? 'Not scored'}</span>
    </div>
    <div className="score-meter" aria-hidden="true" data-tone={score.verdict?.toLowerCase()}>
      {Array.from({ length: 20 }, (_, index) => <span key={index} data-filled={index * 5 < (score.total ?? 0)} />)}
    </div>
    {score.total === null && <p>Not enough nutrition data to calculate a score.</p>}
    {score.capped && score.total !== null && <p className="alert">Score capped at 49/100 because of {reasons.join(' and ')}.</p>}
    {!score.hasIngredientEvidence && <p>No ingredient data. Additive points are provisional.</p>}
    <dl className="score-breakdown">
      {(['nutrition', 'additives', 'organic'] as const).map(key => <div key={key}>
        <dt>{key}</dt><dd>{score.weighted[key] === null ? '—' : formatNumber(score.weighted[key])} / {formatNumber(score.maximums[key])}</dd>
      </div>)}
    </dl>
  </section>
}

interface NutritionRow { label: string; value: number | undefined; amount?: string; low: number; high: number }
function assess(value: number, low: number, high: number) {
  return value <= low ? 'Low' : value >= high ? 'High' : 'Moderate'
}
export function Nutrition({ product, score }: { product: NormalizedProduct; score: ScoreBreakdown }) {
  const n = product.nutriments
  const rows: NutritionRow[] = [
    { label: 'Energy', value: n.energyKj, amount: n.energyKj === undefined ? undefined : `${formatNumber(n.energyKj / 4.184)} kcal / ${formatNumber(n.energyKj)} kJ`, low: 335, high: 1675 },
    { label: 'Sugars', value: n.sugars, amount: n.sugars === undefined ? undefined : `${formatNumber(n.sugars)} g`, low: 5, high: 22.5 },
    { label: 'Saturated fat', value: n.saturatedFat, amount: n.saturatedFat === undefined ? undefined : `${formatNumber(n.saturatedFat)} g`, low: 1.5, high: 5 },
    { label: 'Salt / sodium', value: n.salt, amount: n.salt === undefined ? undefined : `${formatNumber(n.salt)} g / ${formatNumber(n.salt * 400)} mg`, low: 0.3, high: 1.5 },
    { label: 'Fiber', value: n.fiber, amount: n.fiber === undefined ? undefined : `${formatNumber(n.fiber)} g`, low: 3, high: 6 },
    { label: 'Protein', value: n.protein, amount: n.protein === undefined ? undefined : `${formatNumber(n.protein)} g`, low: 3, high: 10 },
    { label: 'Fruit, vegetables, legumes', value: n.fvlPercent, amount: n.fvlPercent === undefined ? undefined : `${formatNumber(n.fvlPercent)}%`, low: 40, high: 80 },
  ]
  const nutri = score.nutriScore
  return <section className="card stack" aria-labelledby="nutrition-heading">
    <h3 id="nutrition-heading">Nutrition</h3>
    <div className="grade-strip" aria-label={nutri ? `Nutri-Score ${nutri.grade}` : 'Nutri-Score unavailable'}>
      {grades.map((grade, index) => <span key={grade} data-selected={grade === nutri?.grade}
        data-tone={['excellent', 'good', 'limited', 'poor', 'bad'][index]}>{grade}</span>)}
    </div>
    <p className="mono">{categoryNames[product.category ?? 'general']}{nutri && ` · Raw ${nutri.raw} · N ${nutri.negative} / P ${nutri.positive}`}</p>
    {nutri?.missing.length ? <p>Missing {nutri.missing.map(key => key === 'fvlPercent' ? 'fruit, vegetable and legume share' : 'fiber').join(' and ')} counted as zero in Nutri-Score.</p> : null}
    <table className="nutrient-table">
      <caption>Per 100 {product.category === 'beverage' || product.category === 'water' ? 'mL' : 'g'}</caption>
      <thead><tr><th scope="col">Nutrient</th><th scope="col">Amount</th><th scope="col">Level</th></tr></thead>
      <tbody>{rows.map(({ label, amount, value, low, high }) => {
        const level = value === undefined ? null : assess(value, low, high)
        return <tr key={label}><th scope="row">{label}</th><td>{amount ?? '—'}</td><td>{level ?? '—'}
          {value !== undefined && <div className="nutri-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, value / high * 100)}%` }} /></div>}</td></tr>
      })}</tbody>
    </table>
    <p className="note">Levels describe amounts, not whether a nutrient is good or bad.</p>
  </section>
}

function Additives({ items }: { items: AdditiveMatch[] }) {
  const sorted = [...items].sort((a, b) => levels[a.risk] - levels[b.risk] || a.name.localeCompare(b.name))
  return <section className="card stack" aria-labelledby="additives-heading">
    <h3 id="additives-heading">Additives <span className="mono">({items.length})</span></h3>
    {sorted.length === 0 && <p>No known additives detected in the available data.</p>}
    {sorted.map(item => <details key={item.id}>
      <summary><span>{item.name} <span className="note mono">{item.id.toUpperCase()}</span></span>
        <span className="badge" data-tone={item.risk}>{item.risk}</span></summary>
      <div className="detail-body stack compact"><p>{item.explanation}</p>
        <p className="note">Detected by {item.detectedBy?.join(' and ')}.</p>
        <div className="actions">{item.citations.map(url => <a key={url} href={url} target="_blank" rel="noreferrer">{citationName(url)}</a>)}</div>
      </div>
    </details>)}
    <p className="note">Risk tiers reflect OpenLabel’s assessment, not a dose or diagnosis.</p>
  </section>
}

const ingredientWords = (text: string) => text.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? ''

function IngredientText({ text, additives }: { text: string; additives: AdditiveMatch[] }) {
  const parts: ReactNode[] = []
  let previous = 0
  for (const [start, end] of additiveSpans(text, additives)) {
    parts.push(text.slice(previous, start), <mark key={start}>{text.slice(start, end)}</mark>)
    previous = end
  }
  parts.push(text.slice(previous))
  return <p>{parts}</p>
}

export function Product({ barcode, product, preferences, alternatives, saved, toggle, refresh, save, open, providerErrors = [] }: {
  barcode: string; product: NormalizedProduct | null; preferences: UserPreferences; alternatives: NormalizedProduct[];
  saved: boolean; toggle: () => void; refresh: () => void; save: (product: NormalizedProduct) => Promise<void>;
  open: (product: NormalizedProduct) => void; providerErrors?: ProviderError[]
}) {
  const [imageFailed, setImageFailed] = useState(false)
  if (!product) return <div className="stack">
    <div><p className="eyebrow mono">{barcode}</p>
      {providerErrors.length ? <>
        <h2>Upstream lookup incomplete</h2>
        <p className="alert" role="alert">Upstream lookup incomplete — {providerErrors.map(({ source }) => providerNames[source]).join(', ')} returned an error or timed out.</p>
        <div className="actions"><button onClick={refresh}>Retry lookup</button></div>
      </> : <><h2>Product not found</h2><p>No product data was available for this barcode.</p></>}
    </div>
    <ProductForm barcode={barcode} product={null} save={save} />
  </div>

  const score = calculateOpenLabelScore(product, preferences.weights)
  const alerts = matchingFlags(product, preferences.flags)
  const allergens = [...new Set(product.allergens?.map(readable).filter(Boolean))]
  const ingredients = ` ${ingredientWords(product.ingredientsText ?? '')} `
  const incomplete = allergens.some(allergen => !ingredients.includes(` ${ingredientWords(allergen)} `))
  return <div className="stack">
    <header className="card product-header">
      {product.imageUrl && !imageFailed ? <img src={product.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} /> :
        <div className="product-placeholder" aria-hidden="true"><svg viewBox="0 0 48 48" width="48" height="48" fill="none">
          <path d="M9 11h30v26H9zM15 29h18m-18-5h18m-18-5h10" stroke="currentColor" strokeWidth="1.5" /></svg></div>}
      <div className="stack compact"><p className="eyebrow">Product label</p>
        <h2>{product.name ?? 'Unnamed product'}</h2>
        {(product.brand || product.quantity) && <p>{[product.brand, product.quantity].filter(Boolean).join(' · ')}</p>}
        <p className="mono">{barcode}</p><SourcePills product={product} />
      </div>
      <div className="actions product-actions">
        <button aria-pressed={saved} onClick={toggle}>{saved ? 'Remove bookmark' : 'Bookmark'}</button>
        <button onClick={refresh}>Refresh</button>
      </div>
    </header>
    {alerts.length > 0 && <section className="alert preference-alert" aria-label="Ingredient alerts" role="alert">
      <strong>Ingredient alerts: {alerts.map(flag => flag.name).join(', ')}</strong>
      <p>Matches your preferences. Check the package before eating.</p>
    </section>}
    <ScoreCard score={score} />
    <Nutrition product={product} score={score} />
    <Additives items={score.additives} />
    <section className="card stack" aria-labelledby="ingredients-heading">
      <h3 id="ingredients-heading">Ingredients and metadata</h3>
      {allergens.length > 0 && <p><strong>Tagged allergens:</strong> {allergens.join(', ')}</p>}
      {product.ingredientsText ? <IngredientText text={product.ingredientsText} additives={score.additives} /> : <p>No ingredient list available.</p>}
      {incomplete && <p className="note">Upstream ingredient text may be incomplete; allergen tags are also shown above.</p>}
      <dl className="metadata">
        <div><dt>NOVA group</dt><dd>{product.nova ? `${product.nova} · ${nova[product.nova]}` : 'Not reported'}</dd></div>
        <div><dt>Organic certification</dt><dd>{product.organicLabels?.map(readable).join(', ') || (product.organicVerified ? 'Reported on the package' : 'Not verified')}</dd></div>
      </dl>
    </section>
    {alternatives.length > 0 && <section className="card stack" aria-labelledby="alternatives-heading">
      <h3 id="alternatives-heading">Better alternatives</h3>
      <p>Higher-scoring products in the same category.</p>
      <ul className="item-list">{alternatives.map(item => <li key={item.barcode}>
        <button className="item-button" onClick={() => open(item)}><span>{item.name}</span>
          <ScoreBadge score={calculateOpenLabelScore(item, preferences.weights)} /></button>
      </li>)}</ul>
    </section>}
    {(score.total === null || Object.values(product.sources).includes('custom')) &&
      <ProductForm key={barcode} barcode={barcode} product={product} save={save} />}
  </div>
}
