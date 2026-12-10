import { useState } from 'react'
import type { ReactNode } from 'react'
import { additiveSpans } from '../lib/scoring/additives'
import { goalNames } from '../lib/scoring/goals'
import { macroLens, perServing } from '../lib/scoring/macros'
import { calculateOpenLabelScore, scoreComponents } from '../lib/scoring/openlabel'
import { matchingFlags } from '../lib/preferences'
import type { BetterAlternative } from '../lib/db/openFoodFacts'
import type { ProviderError } from '../lib/db/waterfall'
import type { AdditiveMatch, NormalizedProduct, NutritionBasis, Nutriments, NutriGrade, RiskTier, ScoreBreakdown, ScoreGoal as Goal, UserPreferences } from '../types/product'
import { ProductForm } from './ProductForm'
import { IngredientWatch } from './IngredientWatch'
import { ExposureNotes } from './ExposureNotes'
import { CopyLink } from './CopyLink'
import { ScoreGoal } from './ScoreGoal'
import { ScoreReasons } from './ScoreReasons'
import { ScoreBadge, SourcePills, categoryNames, formatNumber, providerNames, readable } from './shared'

const levels: Record<RiskTier, number> = { high: 0, moderate: 1, limited: 2, none: 3 }
const grades: NutriGrade[] = ['A', 'B', 'C', 'D', 'E']
const nova: Record<number, string> = {
  1: 'Unprocessed or minimally processed foods', 2: 'Processed culinary ingredients',
  3: 'Processed foods', 4: 'Ultra-processed foods',
}

function citationName(url: string) {
  if (url.includes('openfoodfacts.org') || url.includes('openfoodfacts/openfoodfacts-server/')) return 'Open Food Facts'
  if (url.includes('efsa.') || url.includes('10.2903') || url.includes('pmc.ncbi.nlm.nih.gov')) return 'EFSA'
  if (url.includes('iarc.') || url.includes('monographs.')) return 'IARC'
  if (url.includes('who.int') || url.includes('fao.org')) return 'WHO / JECFA'
  if (url.includes('fda.gov')) return 'FDA'
  if (url.includes('cspinet.org')) return 'CSPI'
  return 'Source'
}

export function ScoreCard({ score, updateGoal }: { score: ScoreBreakdown; updateGoal?: (goal: Goal) => void }) {
  const reasons = score.capReasons.map(reason => reason === 'high-risk-additive' ? 'a high-risk additive' :
    reason === 'nutri-score' ? `Nutri-Score ${score.nutriScore?.grade}` : 'processed meat')
  return <section className="card stack" aria-labelledby="score-heading">
    <h3 id="score-heading">OpenLabel score</h3>
    {updateGoal ? <div className="actions"><ScoreGoal goal={score.goal} update={updateGoal} /></div> : <p>Scoring goal: {goalNames[score.goal]}</p>}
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
      {scoreComponents.map(key => <div key={key}>
        <dt>{key}</dt><dd>{key === 'processing' && !score.processing ? 'Unavailable' :
          `${score.weighted[key] === null ? '—' : formatNumber(score.weighted[key])} / ${formatNumber(score.maximums[key])}`}</dd>
        {key === 'processing' && score.processing && <dd className="note">NOVA {score.processing.group}{score.processing.estimated ? ' (estimated)' : ''}</dd>}
      </div>)}
    </dl>
  </section>
}

const nutrientRows: { key: keyof Nutriments; label: string; low: number; high: number; format?: (value: number) => string }[] = [
  { key: 'energyKj', label: 'Energy', low: 335, high: 1675, format: n => `${formatNumber(n / 4.184)} kcal / ${formatNumber(n)} kJ` },
  { key: 'sugars', label: 'Sugars', low: 5, high: 22.5 },
  { key: 'saturatedFat', label: 'Saturated fat', low: 1.5, high: 5 },
  { key: 'salt', label: 'Salt / sodium', low: 0.3, high: 1.5, format: n => `${formatNumber(n)} g / ${formatNumber(n * 400)} mg` },
  { key: 'fiber', label: 'Fiber', low: 3, high: 6 },
  { key: 'protein', label: 'Protein', low: 3, high: 10 },
  { key: 'fvlPercent', label: 'Fruit, vegetables, legumes', low: 40, high: 80, format: n => `${formatNumber(n)}%` },
]
function assess(value: number, low: number, high: number) {
  return value <= low ? 'Low' : value >= high ? 'High' : 'Moderate'
}
function MacroLens({ product, unit, processing }: { product: NormalizedProduct; unit: string; processing: ScoreBreakdown['processing'] }) {
  const lens = macroLens(product)
  return <section className="stack compact" aria-labelledby="macro-heading">
    <h4 id="macro-heading">Macro Lens</h4>
    <dl className="metadata">
      <div><dt>Protein / 100 kcal</dt><dd>{lens.proteinPer100Kcal === undefined ? 'Not available' :
        `${formatNumber(lens.proteinPer100Kcal)} g${lens.proteinTag ? ` · ${lens.proteinTag}` : ''}`}</dd></div>
      <div><dt>% calories from protein</dt><dd>{lens.proteinCaloriePct === undefined ? 'Not available' : `${formatNumber(lens.proteinCaloriePct)}%`}</dd></div>
      <div><dt>Processing level</dt><dd>{processing ?
        `${processing.group === 4 ? 'Ultra-processed' : nova[processing.group]} (NOVA ${processing.group}${processing.estimated ? ', estimated' : ''})` : 'Unavailable'}</dd></div>
    </dl>
    {lens.highSugar && <p className="alert">High sugar: at least {lens.sugarThreshold} g per 100 {unit}.</p>}
  </section>
}

export function Nutrition({ product, score, preferences = {} }: { product: NormalizedProduct; score: ScoreBreakdown; preferences?: UserPreferences }) {
  const [basis, setBasis] = useState<NutritionBasis>()
  const serving = perServing(product.nutriments, product.servingQuantityG)
  const showServing = (basis ?? preferences.nutritionBasis) === 'serving' && serving !== undefined
  const amounts = showServing ? serving : product.nutriments
  const unit = product.category === 'beverage' || product.category === 'water' ? 'mL' : 'g'
  const per100Label = `Per 100 ${unit}`
  const servingLabel = `Per serving (${product.servingSize ?? `${product.servingQuantityG} ${unit}`})`
  const nutri = score.nutriScore
  return <section className="card stack" aria-labelledby="nutrition-heading">
    <h3 id="nutrition-heading">Nutrition</h3>
    {serving && <div className="nutrition-basis" role="group" aria-label="Nutrition basis">
      <button aria-pressed={!showServing} onClick={() => setBasis('per100')}>{per100Label}</button>
      <button aria-pressed={showServing} onClick={() => setBasis('serving')}>{servingLabel}</button>
    </div>}
    <div className="grade-strip" aria-label={nutri ? `Nutri-Score ${nutri.grade}` : 'Nutri-Score unavailable'}>
      {grades.map((grade, index) => <span key={grade} data-selected={grade === nutri?.grade}
        data-tone={['excellent', 'good', 'limited', 'poor', 'bad'][index]}>{grade}</span>)}
    </div>
    <p className="mono">{categoryNames[product.category ?? 'general']}{nutri && ` · Raw ${nutri.raw} · N ${nutri.negative} / P ${nutri.positive}`}</p>
    {nutri?.missing.length ? <p>Missing {nutri.missing.map(key => key === 'fvlPercent' ? 'fruit, vegetable and legume share' : 'fiber').join(' and ')} counted as zero in Nutri-Score.</p> : null}
    <table className="nutrient-table">
      <caption>{showServing ? servingLabel : per100Label}</caption>
      <thead><tr><th scope="col">Nutrient</th><th scope="col">Amount</th><th scope="col">Level</th></tr></thead>
      <tbody>{nutrientRows.map(({ key, label, format, low, high }) => {
        const value = product.nutriments[key]
        const amount = amounts[key]
        const level = value === undefined ? null : assess(value, low, high)
        return <tr key={key}><th scope="row">{label}</th><td>{amount === undefined ? '—' : format?.(amount) ?? `${formatNumber(amount)} g`}</td><td>{level ?? '—'}
          {value !== undefined && <div className="nutri-meter" aria-hidden="true"><span style={{ width: `${Math.min(100, value / high * 100)}%` }} /></div>}</td></tr>
      })}</tbody>
    </table>
    <p className="note">Levels use values per 100 {unit} and describe amounts, not whether a nutrient is good or bad.</p>
    {preferences.showMacroLens !== false && <MacroLens product={product} unit={unit} processing={score.processing} />}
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

export function Product({ barcode, product, preferences, alternatives, saved, toggle, refresh, save, open, compare, updateGoal, providerErrors = [] }: {
  barcode: string; product: NormalizedProduct | null; preferences: UserPreferences; alternatives: BetterAlternative[];
  saved: boolean; toggle: () => void; refresh: () => void; save: (product: NormalizedProduct) => Promise<void>;
  open: (product: NormalizedProduct) => void; compare: (alternative?: NormalizedProduct) => void; providerErrors?: ProviderError[]
  updateGoal?: (goal: Goal) => void
}) {
  const [imageFailed, setImageFailed] = useState(false)
  if (!product) return <div className="stack">
    <div><p className="eyebrow mono">{barcode}</p>
      {providerErrors.length ? <>
        <h2>Upstream lookup incomplete</h2>
        <p className="alert" role="alert">Upstream lookup incomplete — {providerErrors.map(({ source }) => providerNames[source]).join(', ')} returned an error or timed out.</p>
        <div className="actions"><button onClick={refresh}>Retry lookup</button></div>
      </> : <><h2>Product not found</h2><p>No product data was available for this barcode.</p></>}
      <CopyLink />
    </div>
    <ProductForm barcode={barcode} product={null} save={save} />
  </div>

  const score = calculateOpenLabelScore(product, preferences.weights, preferences.goal)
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
        <button onClick={() => compare()}>Compare</button>
        <CopyLink />
        <button aria-pressed={saved} onClick={toggle}>{saved ? 'Remove bookmark' : 'Bookmark'}</button>
        <button onClick={refresh}>Refresh</button>
      </div>
    </header>
    {alerts.length > 0 && <section className="alert preference-alert" aria-label="Ingredient alerts" role="alert">
      <strong>Ingredient alerts: {alerts.map(flag => flag.name).join(', ')}</strong>
      <p>Matches your preferences. Check the package before eating.</p>
    </section>}
    <ScoreCard score={score} updateGoal={updateGoal} />
    <ScoreReasons product={product} score={score} />
    <Nutrition product={product} score={score} preferences={preferences} />
    <Additives items={score.additives} />
    {preferences.showIngredientWatch !== false && <IngredientWatch product={product} />}
    {preferences.showExposureNotes !== false && <ExposureNotes product={product} />}
    <section className="card stack" aria-labelledby="ingredients-heading">
      <h3 id="ingredients-heading">Ingredients and metadata</h3>
      {allergens.length > 0 && <p><strong>Tagged allergens:</strong> {allergens.join(', ')}</p>}
      {product.ingredientsText ? <IngredientText text={product.ingredientsText} additives={score.additives} /> : <p>No ingredient list available.</p>}
      {incomplete && <p className="note">Upstream ingredient text may be incomplete; allergen tags are also shown above.</p>}
      <dl className="metadata">
        <div><dt>NOVA group</dt><dd>{score.processing ? `${score.processing.group} · ${nova[score.processing.group]}${score.processing.estimated ? ' (estimated)' : ''}` : 'Unavailable'}</dd></div>
        <div><dt>Organic certification</dt><dd>{product.organicLabels?.map(readable).join(', ') || (product.organicVerified ? 'Reported on the package' : 'Not verified')}</dd></div>
      </dl>
    </section>
    {alternatives.length > 0 && <section className="card stack" aria-labelledby="alternatives-heading">
      <h3 id="alternatives-heading">Better alternatives</h3>
      <p>Higher-scoring products in the same category.</p>
      <ul className="item-list">{alternatives.map(({ product: item, delta }) => <li key={item.barcode} className="card stack compact">
        <strong>{item.name}</strong>
        <div className="badges"><ScoreBadge score={calculateOpenLabelScore(item, preferences.weights, preferences.goal)} /><span className="mono">+{delta} pts</span></div>
        <div className="actions">
          <button aria-label={`Inspect ${item.name}`} onClick={() => open(item)}>Inspect</button>
          <button aria-label={`Compare with ${item.name}`} onClick={() => compare(item)}>Compare</button>
        </div>
      </li>)}</ul>
    </section>}
    {(score.total === null || Object.values(product.sources).includes('custom')) &&
      <ProductForm key={barcode} barcode={barcode} product={product} save={save} />}
  </div>
}
