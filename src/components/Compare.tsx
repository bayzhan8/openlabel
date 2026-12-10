import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { normalizeBarcode } from '../lib/barcode'
import { categoryExposure } from '../lib/scoring/exposure'
import { goalNames } from '../lib/scoring/goals'
import { hyperpalatable } from '../lib/scoring/hyperpalatable'
import { ingredientWatch } from '../lib/scoring/ingredientWatch'
import { macroLens } from '../lib/scoring/macros'
import { calculateOpenLabelScore } from '../lib/scoring/openlabel'
import type { NormalizedProduct, Nutriments, RiskTier, ScanHistoryEntry, UserPreferences } from '../types/product'
import { Search } from './Browse'
import type { SearchState } from './Browse'
import { CopyLink } from './CopyLink'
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
type Row = { label: string; text: (data: Data) => ReactNode; rank?: (data: Data) => number | null | undefined; sameBasis?: boolean }

function nutrient(label: string, key: keyof Nutriments, direction?: 1 | -1): Row {
  return {
    label, sameBasis: true,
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
  { label: 'OpenLabel Score', text: ({ score }) => score.total === null ? 'Not scored' : `${score.total}/100 · ${score.verdict}`, rank: ({ score }) => score.total },
  { label: 'Nutri-Score', text: ({ score }) => score.nutriScore ? `${score.nutriScore.grade} · Raw ${score.nutriScore.raw}` : '—',
    rank: ({ score }) => score.nutriScore && -score.nutriScore.grade.charCodeAt(0) },
  { label: 'NOVA Processing', text: ({ score }) => score.processing ? `${score.processing.group}${score.processing.estimated ? ' (estimated)' : ''}` : '—',
    rank: ({ score }) => score.processing && -score.processing.group },
  nutrient('Energy', 'energyKj'), nutrient('Sugars', 'sugars', -1), nutrient('Saturated Fat', 'saturatedFat', -1),
  nutrient('Salt', 'salt', -1), nutrient('Fiber', 'fiber', 1), nutrient('Protein', 'protein', 1),
  { label: 'Protein Density', text: ({ macros }) => macros.proteinPer100Kcal === undefined ? '—' : `${formatNumber(macros.proteinPer100Kcal)} g / 100 kcal`,
    rank: ({ macros }) => macros.proteinPer100Kcal },
  { label: 'Additives', text: data => `${data.score.additives.length} · ${data.score.additives.length ? highestRisk(data) : 'none detected'}${data.score.hasIngredientEvidence ? '' : ' (limited data)'}`,
    rank: data => data.score.hasIngredientEvidence ? -risk[highestRisk(data)] - data.score.additives.length / (1 + data.score.additives.length) : null },
  { label: 'Ingredient Watch', text: ({ watch }) => {
    const direct = watch.flags.filter(flag => flag.category === 'direct').length
    return `${direct} listed · ${watch.flags.length - direct} check source${watch.ingredientTextMissing ? ' · No ingredient text' : ''}`
  } },
  { label: 'Organic', text: ({ product }) => product.organicVerified ? 'Yes' : 'No', rank: ({ product }) => Number(!!product.organicVerified) },
]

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

export function Compare({ slots, preferences, entries, search, open, swap, pick }: {
  slots: [CompareSlot, CompareSlot]; preferences: UserPreferences; entries: ScanHistoryEntry[];
  search: (term: string) => Promise<NormalizedProduct[]>; open: (barcode: string) => void;
  swap: () => void; pick: (index: Index, barcode: string, seed?: NormalizedProduct) => void
}) {
  const [editing, setEditing] = useState<Index | null | undefined>(undefined)
  const active = editing === undefined ? !slots[0].barcode ? 0 : !slots[1].barcode ? 1 : null : editing
  const data = slots.map(({ product }) => product ? compareData(product, preferences) : undefined)
  const [a, b] = data
  const visibleRows = preferences.showExposureNotes === false ? rows : [...rows, ...exposureRows]
  return <div className="stack">
    <header className="card stack"><h2>Aisle Compare</h2>
      <p>Scoring goal: {goalNames[preferences.goal ?? 'general']}</p>
      <div className="actions"><button disabled={!slots[0].barcode && !slots[1].barcode}
        onClick={() => { setEditing(undefined); swap() }}>Swap</button><CopyLink /></div>
    </header>
    {active !== null && <Picker key={active} slot={active} entries={entries} search={search} preferences={preferences}
      cancel={() => setEditing(null)} pick={(barcode, seed) => { setEditing(undefined); pick(active, barcode, seed) }} />}
    <table className="compare-table">
      <caption className="sr-only">Products side by side</caption>
      <thead><tr><th scope="col">Measure</th>{labels.map((label, index) => {
        const { barcode, product, pending, failed } = slots[index]
        return <th scope="col" key={label}><div className="stack compact">
          <span className="mono">Product {label}</span>
          {product ? <><button className="compare-product" title={product.name} onClick={() => open(barcode!)}><span>{product.name ?? 'Unnamed product'}</span></button>
            {product.brand && <span>{product.brand}</span>}</> :
            <span role={pending ? 'status' : undefined}>{pending ? 'Looking up…' : barcode ? failed ? 'Lookup incomplete' : 'Product not found' : 'Not selected'}</span>}
          {barcode && <span className="mono">{barcode}</span>}
          <button aria-label={`Change product ${label}`} onClick={() => setEditing(index === 0 ? 0 : 1)}>Change</button>
        </div></th>
      })}</tr></thead>
      <tbody>{visibleRows.map(row => {
        const comparable = a && b && (!row.sameBasis || a.unit === b.unit)
        const left = comparable ? row.rank?.(a) : null
        const right = comparable ? row.rank?.(b) : null
        const winner = left == null || right == null || left === right ? -1 : left > right ? 0 : 1
        return <tr key={row.label}><th scope="row">{row.label}</th>{data.map((value, index) => <td key={labels[index]}>
          <span className={winner === index ? 'compare-better' : undefined}>{value ? row.text(value) : '—'}
            {winner === index && row.label === 'OpenLabel Score' && left != null && right != null && ` (+${Math.abs(left - right)})`}
          </span>
        </td>)}</tr>
      })}</tbody>
    </table>
    {preferences.showExposureNotes !== false && <p className="note">Category guidance is not a test of either product. Exposure notes do not affect the score.</p>}
    <p className="note">Green marks differences where a direction is shown, not a dietary or safety recommendation. Nutrition amounts are only highlighted against the same units. Organic means verified by the listed data.</p>
  </div>
}
