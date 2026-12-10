import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { normalizeBarcode } from '../lib/barcode'
import { categoryExposure } from '../lib/scoring/exposure'
import { goalNames } from '../lib/scoring/goals'
import { hyperpalatable } from '../lib/scoring/hyperpalatable'
import { ingredientWatch } from '../lib/scoring/ingredientWatch'
import { macroLens } from '../lib/scoring/macros'
import { calculateOpenLabelScore } from '../lib/scoring/openlabel'
import type { NormalizedProduct, Nutriments, RiskTier, ScanHistoryEntry, ScoreGoal, UserPreferences } from '../types/product'
import { Search } from './Browse'
import type { SearchState } from './Browse'
import { CopyLink } from './CopyLink'
import { ScoreGoal as GoalSelect } from './ScoreGoal'
import { SignalDrawer } from './SignalDrawer'
import { formatNumber } from './shared'

export interface CompareSlot {
  barcode?: string
  product?: NormalizedProduct
  pending?: boolean
  failed?: boolean
}

const risk: Record<RiskTier, number> = { none: 0, limited: 1, moderate: 2, high: 3 }
const labels = ['A', 'B'] as const
type Index = 0 | 1

function compareData(product: NormalizedProduct, preferences: UserPreferences) {
  return {
    product, score: calculateOpenLabelScore(product, preferences.weights, preferences.goal),
    watch: ingredientWatch(product), macros: macroLens(product),
    unit: product.category === 'beverage' || product.category === 'water' ? 'mL' : 'g',
  }
}

type Data = ReturnType<typeof compareData>
type Row = {
  label: string; text: (data: Data) => ReactNode; rank?: (data: Data) => number | null | undefined
  sameBasis?: boolean; amount?: (data: Data) => number | undefined
}

function nutrient(label: string, key: keyof Nutriments, direction?: 1 | -1): Row {
  return {
    label, sameBasis: true, amount: ({ product }) => product.nutriments[key],
    text: ({ product, unit }) => {
      const n = product.nutriments[key]
      if (n === undefined) return '—'
      return key === 'energyKj' ? `${formatNumber(n / 4.184)} kcal / 100 ${unit}` : `${formatNumber(n)} g / 100 ${unit}`
    },
    rank: direction && (({ product }) => {
      const n = product.nutriments[key]
      return n === undefined ? undefined : n * direction
    }),
  }
}

function highestRisk(data: Data) {
  return data.score.additives.reduce<RiskTier>((highest, item) => risk[item.risk] > risk[highest] ? item.risk : highest, 'none')
}

const rows: Row[] = [
  { label: 'Nutri-Score', text: ({ score }) => score.nutriScore ? `${score.nutriScore.grade} · Raw ${score.nutriScore.raw}` : '—',
    rank: ({ score }) => score.nutriScore && -score.nutriScore.grade.charCodeAt(0) },
  { label: 'NOVA Processing', text: ({ score }) => score.processing ? `${score.processing.group}${score.processing.estimated ? ' (estimated)' : ''}` : '—',
    rank: ({ score }) => score.processing && -score.processing.group },
  nutrient('Sugars', 'sugars', -1), nutrient('Sat. fat', 'saturatedFat', -1), nutrient('Protein', 'protein', 1),
  nutrient('Salt', 'salt', -1), nutrient('Fiber', 'fiber', 1), nutrient('Energy', 'energyKj'),
  { label: 'Protein Density', text: ({ macros }) => macros.proteinPer100Kcal === undefined ? '—' : `${formatNumber(macros.proteinPer100Kcal)} g / 100 kcal`,
    rank: ({ macros }) => macros.proteinPer100Kcal, amount: ({ macros }) => macros.proteinPer100Kcal },
  { label: 'Additives', text: data => `${data.score.additives.length} · ${data.score.additives.length ? highestRisk(data) : 'none detected'}${data.score.hasIngredientEvidence ? '' : ' (limited data)'}`,
    rank: data => data.score.hasIngredientEvidence ? -risk[highestRisk(data)] - data.score.additives.length / (1 + data.score.additives.length) : null },
  { label: 'Organic', text: ({ product }) => product.organicVerified ? 'Yes' : 'No', rank: ({ product }) => Number(!!product.organicVerified) },
]

const watchRow: Row = { label: 'Ingredient Watch', text: ({ watch }) => {
  const direct = watch.flags.filter(flag => flag.category === 'direct').length
  return `${direct} listed · ${watch.flags.length - direct} check source${watch.ingredientTextMissing ? ' · No ingredient text' : ''}`
} }

function Metric({ row, data }: { row: Row; data: (Data | undefined)[] }) {
  const [a, b] = data
  const comparable = a && b && (!row.sameBasis || a.unit === b.unit)
  const left = comparable ? row.rank?.(a) : null
  const right = comparable ? row.rank?.(b) : null
  const winner = left == null || right == null || left === right ? -1 : left > right ? 0 : 1
  const amounts = data.map(value => comparable && value ? row.amount?.(value) : undefined)
  const showBars = amounts.every(value => value !== undefined && Number.isFinite(value) && value >= 0)
  const max = Math.max(0, ...amounts.map(value => value ?? 0))
  return <div className="compare-metric" role="group" aria-label={row.label}>
    <div className="metric-values mono">
      <span className={winner === 0 ? 'win-txt' : undefined}><span className="sr-only">Product A: </span>{a ? row.text(a) : '—'}</span>
      <span className="metric-label">{row.label}</span>
      <span className={winner === 1 ? 'win-txt' : undefined}><span className="sr-only">Product B: </span>{b ? row.text(b) : '—'}</span>
    </div>
    {showBars && <div className="dual-bars" aria-hidden="true">{amounts.map((amount, index) =>
      <div key={labels[index]}><span className={winner === index ? 'win-bar' : undefined}
        style={{ width: `${max ? (amount ?? 0) / max * 100 : 0}%` }} /></div>)}</div>}
  </div>
}

function CompareCard({ slot, label, score, delta, open, change }: {
  slot: CompareSlot; label: typeof labels[number]; score?: Data['score']; delta?: number; open: () => void; change: () => void
}) {
  const { barcode, product, pending, failed } = slot
  const [imageFailed, setImageFailed] = useState(false)
  return <section className="card compare-card" aria-label={`Product ${label}`}>
    <p className="eyebrow">Product {label}</p>
    <div className="compare-card-top">
      {product?.imageUrl && !imageFailed ? <img src={product.imageUrl} alt="" referrerPolicy="no-referrer" onError={() => setImageFailed(true)} /> :
        <span className="compare-placeholder" aria-hidden="true">▤</span>}
      <div>
        {product ? <button className="compare-product" title={product.name} onClick={open}><span>{product.name ?? 'Unnamed product'}</span></button> :
          <p role={pending ? 'status' : undefined}>{pending ? 'Looking up…' : barcode ? failed ? 'Lookup incomplete' : 'Product not found' : 'Not selected'}</p>}
        {product?.brand && <p className="note">{product.brand}</p>}
      </div>
    </div>
    {barcode && <p className="note mono">{barcode}</p>}
    <div className="compare-score mono" data-tone={score?.verdict?.toLowerCase()}>
      <strong aria-label="OpenLabel score">{score?.total ?? '—'}</strong><span className="note">/ 100</span>
      {delta !== undefined && <span className="badge" data-tone="good">+{delta}</span>}
    </div>
    {score?.verdict && <p className="note">{score.verdict}</p>}
    <button className="change-product" aria-label={`Change product ${label}`} onClick={change}>Change</button>
  </section>
}

const exposureRows: Row[] = [
  { label: 'Hyper-palatable', text: ({ product }) => ({ yes: 'Yes', no: 'No', unknown: 'Unknown' })[hyperpalatable(product).status] },
  { label: 'Packaging', text: ({ product }) => product.packagingMaterials?.join(', ') || 'Unavailable' },
  { label: 'Category guidance', text: ({ product }) => categoryExposure(product).map(note => note.summary).join('; ') || 'None matched' },
]

function Picker({ slot, entries, search, preferences, pick, cancel }: {
  slot: Index; entries: ScanHistoryEntry[]; search: (term: string) => Promise<NormalizedProduct[]>;
  preferences: UserPreferences; pick: (barcode: string, seed?: NormalizedProduct) => void; cancel: () => void
}) {
  const [barcode, setBarcode] = useState('')
  const [error, setError] = useState('')
  const [state, setState] = useState<SearchState>({ term: '', pending: false, results: [], searched: false })
  const searchVersion = useRef(0)
  const recent = [...new Map(entries.slice().reverse().map(entry => [entry.barcode, entry])).values()]
    .sort((a, b) => b.scannedAt - a.scannedAt).slice(0, 6)
  async function runSearch(term: string) {
    const version = ++searchVersion.current
    setState({ term, pending: true, results: [], searched: true })
    const results = await search(term).catch(() => [])
    if (version === searchVersion.current) setState(current => ({ ...current, pending: false, results }))
  }
  return <section className="card stack" aria-labelledby="compare-picker">
    <div className="actions"><h3 id="compare-picker">Pick product {labels[slot]}</h3><button onClick={cancel}>Cancel</button></div>
    <form className="stack compact" onSubmit={event => {
      event.preventDefault()
      if (!normalizeBarcode(barcode)) { setError('Enter a valid barcode, including its check digit.'); return }
      pick(barcode.trim())
    }}>
      <label htmlFor="compare-barcode">Enter barcode</label>
      <div className="input-row"><input id="compare-barcode" inputMode="numeric" value={barcode}
        onChange={event => { setBarcode(event.target.value); setError('') }} />
        <button disabled={!barcode.trim()}>Use barcode</button></div>
      {error && <p role="alert">{error}</p>}
    </form>
    <div className="stack compact"><h4>Recent history</h4>
      {recent.length ? <ul className="item-list">{recent.map(entry => <li key={entry.barcode}>
        <button className="item-button" onClick={() => pick(entry.barcode)}>{entry.name ?? entry.barcode}</button>
      </li>)}</ul> : <p>No scans yet.</p>}
    </div>
    <Search state={state} search={term => void runSearch(term)} preferences={preferences}
      update={term => {
        ++searchVersion.current
        setState({ term, pending: false, results: [], searched: false })
      }}
      open={product => pick(product.barcode, product)} />
  </section>
}

export function Compare({ slots, preferences, entries, search, open, swap, pick, back, updateGoal }: {
  slots: [CompareSlot, CompareSlot]; preferences: UserPreferences; entries: ScanHistoryEntry[];
  search: (term: string) => Promise<NormalizedProduct[]>; open: (barcode: string) => void;
  swap: () => void; pick: (index: Index, barcode: string, seed?: NormalizedProduct) => void
  back: () => void; updateGoal: (goal: ScoreGoal) => void
}) {
  const [editing, setEditing] = useState<Index | null | undefined>(undefined)
  const [swapped, setSwapped] = useState(false)
  const active = editing === undefined ? !slots[0].barcode ? 0 : !slots[1].barcode ? 1 : null : editing
  const data = slots.map(({ product }) => product ? compareData(product, preferences) : undefined)
  const [left, right] = data.map(value => value?.score.total)
  const delta = left == null || right == null ? 0 : left - right
  const goal = preferences.goal ?? 'general'
  const exposure = preferences.showExposureNotes !== false
  const watch = preferences.showIngredientWatch !== false
  const slotCard = (index: Index) => <CompareCard key={slots[index].barcode} slot={slots[index]} label={labels[index]}
    score={data[index]?.score} delta={index === 0 && delta > 0 ? delta : index === 1 && delta < 0 ? -delta : undefined}
    open={() => { if (slots[index].barcode) open(slots[index].barcode) }} change={() => setEditing(index)} />
  return <div className="stack compare-ledger">
    <header className="stack compact">
      <div className="compare-toolbar">
        <button onClick={back}>← Back</button>
        <GoalSelect goal={goal} update={updateGoal} />
        <CopyLink />
      </div>
      <h2>Aisle Compare</h2>
      <p className="note">Scoring goal: {goalNames[goal]}</p>
    </header>
    <div className="compare-split">
      {slotCard(0)}
      <button className="compare-swap" aria-label="Swap" disabled={!slots[0].barcode && !slots[1].barcode}
        onClick={() => { setSwapped(!swapped); setEditing(undefined); swap() }}><span aria-hidden="true" data-swapped={swapped}>⇄</span></button>
      {slotCard(1)}
    </div>
    {active !== null && <Picker key={active} slot={active} entries={entries} search={search} preferences={preferences}
      cancel={() => setEditing(null)} pick={(barcode, seed) => { setEditing(undefined); pick(active, barcode, seed) }} />}
    <section className="card compare-metrics" aria-label="Head-to-head metrics">
      {rows.map(row => <Metric key={row.label} row={row} data={data} />)}
    </section>
    {(exposure || watch) && <section className="card signals" aria-label="Additional comparison">
      <SignalDrawer title="Exposure, packaging & watch" summary={[exposure && 'Palatability · Materials · Category guidance',
        watch && 'Ingredient flags'].filter(Boolean).join(' · ')} tone="moderate">
        {exposure && exposureRows.map(row => <Metric key={row.label} row={row} data={data} />)}
        {watch && <Metric row={watchRow} data={data} />}
        {exposure && <p className="note">Category guidance is not a test of either product. Exposure notes do not affect the score.</p>}
      </SignalDrawer>
    </section>}
    <p className="note">Green marks differences where a direction is shown, not a dietary or safety recommendation. Nutrition amounts are only highlighted against the same units. Organic means verified by the listed data.</p>
  </div>
}
