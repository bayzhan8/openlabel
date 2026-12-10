import { useState } from 'react'
import type { ReactNode } from 'react'
import { additiveSpans } from '../lib/scoring/additives'
import { categoryExposure } from '../lib/scoring/exposure'
import { goalNames } from '../lib/scoring/goals'
import { hyperpalatable } from '../lib/scoring/hyperpalatable'
import { ingredientWatch } from '../lib/scoring/ingredientWatch'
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
import { GoalStrip } from './ScoreGoal'
import { ScoreReasons } from './ScoreReasons'
import { SignalDrawer } from './SignalDrawer'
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

const pillars = { nutrition: 'Nutr', processing: 'Proc', additives: 'Add', organic: 'Org' }
const matchNames = { 'fat-sugars': 'fat + sugar', 'fat-sodium': 'fat + sodium', 'carbs-sodium': 'carbs + sodium' }

export function ScoreCard({ score }: { score: ScoreBreakdown }) {
  const reasons = score.capReasons.map(reason => reason === 'high-risk-additive' ? 'a high-risk additive' :
    reason === 'nutri-score' ? `Nutri-Score ${score.nutriScore?.grade}` : 'processed meat')
  return <section className="card stack" aria-labelledby="score-heading">
    <div className="ledger-heading"><h3 id="score-heading">OpenLabel score</h3><p className="note mono">{goalNames[score.goal]}</p></div>
    <div className="score-head" data-tone={score.verdict?.toLowerCase()}>
      <div><strong className="score-value">{score.total ?? '—'}</strong><span className="mono"> / 100</span></div>
      <span className="badge">{score.verdict ?? 'Not scored'}</span>
    </div>
    <div className="score-meter" aria-hidden="true" data-tone={score.verdict?.toLowerCase()}>
      {Array.from({ length: 20 }, (_, index) => <span key={index} style={{ transitionDelay: `${index * 9}ms` }}
        data-filled={index * 5 < (score.total ?? 0)} />)}
    </div>
    {score.total === null && <p>Not enough nutrition data to calculate a score.</p>}
    {score.capped && score.total !== null && <p className="alert">Score capped at 49/100 because of {reasons.join(' and ')}.</p>}
    {!score.hasIngredientEvidence && <p>No ingredient data. Additive points are provisional.</p>}
    <dl className="score-breakdown">
      {scoreComponents.map(key => <div key={key}>
        <dt><span aria-hidden="true">{pillars[key]}</span><span className="sr-only">{key}</span></dt><dd>{key === 'processing' && !score.processing ? 'Unavailable' :
          `${score.weighted[key] === null ? '—' : formatNumber(score.weighted[key])} / ${formatNumber(score.maximums[key])}`}</dd>
        {key === 'processing' && score.processing && <dd className="note">NOVA {score.processing.group}{score.processing.estimated ? ' (estimated)' : ''}</dd>}
      </div>)}
    </dl>
  </section>
}

const nutrientRows: { key: keyof Nutriments; label: string; low: number; high: number; format?: (value: number) => string }[] = [
  { key: 'energyKj', label: 'Energy', low: 335, high: 1675, format: n => `${formatNumber(Math.round(n / 4.184))} kcal / ${formatNumber(n)} kJ` },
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
  return <section className="macro-strip stack compact" aria-labelledby="macro-heading">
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
  const watchEnabled = preferences.showIngredientWatch !== false
  const watch = watchEnabled ? ingredientWatch(product) : null
  const direct = watch?.flags.filter(flag => flag.category === 'direct').length ?? 0
  const uncertain = (watch?.flags.length ?? 0) - direct
  const exposureEnabled = preferences.showExposureNotes !== false
  const palatability = exposureEnabled ? hyperpalatable(product) : null
  const exposureSummary = palatability && [
    palatability.status === 'yes' ? `Hyperpalatable (${palatability.matches.map(match => matchNames[match.id]).join(', ')})` :
      palatability.status === 'no' ? 'No hyperpalatable match' : 'Palatability unknown',
    ...categoryExposure(product).map(note => note.summary),
    product.packagingMaterials?.join(', ') || 'Packaging unavailable',
  ].join(' · ')
  const highest = score.additives.reduce<RiskTier>((tier, item) => levels[item.risk] < levels[tier] ? item.risk : tier, 'none')
  const whySummary = [
    score.capReasons.includes('processed-meat') ? 'Processed meat cap' : score.capped ? 'Score cap applied' : null,
    score.nutriScore && `Nutri-Score ${score.nutriScore.grade}`,
    score.processing ? `NOVA ${score.processing.group}${score.processing.estimated ? ' estimated' : ''}` : 'Processing unavailable',
  ].filter(Boolean).join(' · ')
  return <div className="stack ledger-product">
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
        <button className="primary" onClick={() => compare()}>Compare</button>
        <CopyLink />
        <button aria-pressed={saved} onClick={toggle}>{saved ? 'Remove bookmark' : 'Bookmark'}</button>
        <button onClick={refresh}>Refresh</button>
      </div>
    </header>
    {alerts.length > 0 && <section className="alert preference-alert" aria-label="Ingredient alerts" role="alert">
      <strong>Ingredient alerts: {alerts.map(flag => flag.name).join(', ')}</strong>
      <p>Matches your preferences. Check the package before eating.</p>
    </section>}
    {updateGoal && <GoalStrip goal={score.goal} update={updateGoal} />}
    <ScoreCard score={score} />
    <section className="card signals" aria-labelledby="signals-heading">
      <h3 id="signals-heading">Scannable signals</h3>
      <SignalDrawer title="Why this score" summary={whySummary} badge={score.capped ? 'Capped' : 'Evidence'}
        tone={score.capped ? 'moderate' : undefined}>
        <ScoreReasons product={product} score={score} />
      </SignalDrawer>
      {exposureEnabled && <SignalDrawer title="Exposure & palatability" summary={exposureSummary ?? ''} badge="Unscored"
        tone={palatability?.status === 'yes' ? 'moderate' : undefined}>
        <ExposureNotes product={product} />
      </SignalDrawer>}
      {(watchEnabled || alerts.length > 0 || allergens.length > 0) && <SignalDrawer title="Ingredient watch & allergens"
        summary={[
          watch && (watch.flags.length ? `${direct} listed · ${uncertain} check source` :
            watch.ingredientTextMissing ? 'Ingredient list unavailable' : 'No watched ingredients in listed text'),
          allergens.length > 0 && `Contains ${allergens.join(', ')}`,
          !allergens.length && alerts.length > 0 && alerts.map(flag => flag.name).join(', '),
        ].filter(Boolean).join(' · ')} badge={alerts.length ? 'Alert' : undefined} tone={alerts.length ? 'high' : uncertain ? 'moderate' : undefined}>
        {watchEnabled && <IngredientWatch product={product} />}
        {allergens.length > 0 && <p><strong>Tagged allergens:</strong> {allergens.join(', ')}</p>}
        {!allergens.length && alerts.length > 0 && <p><strong>Ingredient alerts:</strong> {alerts.map(flag => flag.name).join(', ')}</p>}
      </SignalDrawer>}
      <SignalDrawer title="Additives" summary={score.additives.length ? `${score.additives.length} detected · ${highest} concern` : 'None detected in available data'}
        badge={score.additives.length ? highest : undefined} tone={highest}>
        <Additives items={score.additives} />
      </SignalDrawer>
      <SignalDrawer title="Ingredients" summary={product.ingredientsText ?
        product.ingredientsText.length > 100 ? `${product.ingredientsText.slice(0, 100).trimEnd()}…` : product.ingredientsText : 'No ingredient list available'}>
        <section className="stack compact" aria-labelledby="ingredients-heading">
          <h4 id="ingredients-heading">Ingredients and metadata</h4>
          {product.ingredientsText ? <IngredientText text={product.ingredientsText} additives={score.additives} /> : <p>No ingredient list available.</p>}
          {incomplete && <p className="note">Upstream ingredient text may be incomplete. Check the tagged allergens and the package.</p>}
          <dl className="metadata">
            <div><dt>NOVA group</dt><dd>{score.processing ? `${score.processing.group} · ${nova[score.processing.group]}${score.processing.estimated ? ' (estimated)' : ''}` : 'Unavailable'}</dd></div>
            <div><dt>Organic certification</dt><dd>{product.organicLabels?.map(readable).join(', ') || (product.organicVerified ? 'Reported on the package' : 'Not verified')}</dd></div>
          </dl>
        </section>
      </SignalDrawer>
    </section>
    <Nutrition product={product} score={score} preferences={preferences} />
    {alternatives.length > 0 && <section className="card stack" aria-labelledby="alternatives-heading">
      <h3 id="alternatives-heading">Better alternatives</h3>
      <p>Higher-scoring products in the same category.</p>
      <ul className="item-list alternative-list">{alternatives.map(({ product: item, delta }) => <li key={item.barcode} className="stack compact">
        <strong>{item.name}</strong>
        <div className="badges"><ScoreBadge score={calculateOpenLabelScore(item, preferences.weights, preferences.goal)} /><span className="badge" data-tone="good">+{delta} pts</span></div>
        <div className="actions">
          <button aria-label={`Inspect ${item.name}`} onClick={() => open(item)}>Inspect</button>
          <button className="primary" aria-label={`Compare with ${item.name}`} onClick={() => compare(item)}>Compare</button>
        </div>
      </li>)}</ul>
    </section>}
    {(score.total === null || Object.values(product.sources).includes('custom')) &&
      <ProductForm key={barcode} barcode={barcode} product={product} save={save} />}
  </div>
}
