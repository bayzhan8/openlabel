import { useCallback, useEffect, useRef, useState } from 'react'
import { History, Search } from './components/Browse'
import type { SearchState } from './components/Browse'
import { Product } from './components/Product'
import { Scan } from './components/Scan'
import { Settings } from './components/Settings'
import { normalizeBarcode } from './lib/barcode'
import { createProductLookup } from './lib/db/waterfall'
import type { ProviderError } from './lib/db/waterfall'
import { calculateOpenLabelScore } from './lib/scoring/openlabel'
import type { ScanResult } from './lib/scanner'
import { createLabelStorage } from './lib/storage/idb'
import type { NormalizedProduct, ScanHistoryEntry, UserPreferences } from './types/product'

const tabs = ['Scan', 'Search', 'History', 'Settings'] as const
type Tab = typeof tabs[number]
interface Detail { barcode: string; raw: ScanResult; product: NormalizedProduct | null; pending: boolean; providerErrors?: ProviderError[] }
const storage = createLabelStorage()
const lookup = createProductLookup({ storage })

export default function App() {
  const [tab, setTab] = useState<Tab>('Scan')
  const [detail, setDetail] = useState<Detail | null>(null)
  const [preferences, setPreferences] = useState<UserPreferences>({})
  const [entries, setEntries] = useState<ScanHistoryEntry[]>([])
  const [saved, setSaved] = useState(new Set<string>())
  const [searchState, setSearchState] = useState<SearchState>({ term: '', pending: false, results: [], searched: false })
  const [alternatives, setAlternatives] = useState<NormalizedProduct[]>([])
  const [warning, setWarning] = useState('')
  const version = useRef(0)
  const searchVersion = useRef(0)
  const previous = useRef<Detail[]>([])
  const prefRef = useRef<UserPreferences>({})

  useEffect(() => {
    let ignore = false
    void Promise.all([storage.getPreferences(), storage.getHistory(), storage.getSaved()]).then(([prefs, list, bookmarks]) => {
      if (ignore) return
      prefRef.current = prefs
      setPreferences(prefs)
      setEntries(list)
      setSaved(new Set(bookmarks))
    }).catch(() => {
      if (!ignore) setWarning('Local storage is unavailable. Scans still work, but changes will not be saved.')
    })
    return () => { ignore = true }
  }, [])

  useEffect(() => {
    let ignore = false
    const product = detail?.product
    if (!product) return
    const score = calculateOpenLabelScore(product, preferences.weights).total
    const category = product.sources.categories === 'open-food-facts' ? product.categories?.at(-1) : undefined
    if (!category || score === null || score >= 75) return
    void lookup.alternatives(category, product.barcode).then(results => {
      if (ignore) return
      setAlternatives(results.map(item => ({ item, score: calculateOpenLabelScore(item, preferences.weights).total }))
        .filter(result => result.score !== null && result.score > score)
        .sort((a, b) => (b.score ?? 0) - (a.score ?? 0)).slice(0, 4).map(result => result.item))
    }).catch(() => undefined)
    return () => { ignore = true }
  }, [detail?.product, preferences.weights])

  function switchTab(next: Tab) {
    ++version.current
    previous.current = []
    setDetail(null)
    setWarning('')
    setAlternatives([])
    setTab(next)
    window.scrollTo(0, 0)
  }

  const back = useCallback(() => {
    ++version.current
    setAlternatives([])
    setDetail(previous.current.pop() ?? null)
    window.scrollTo(0, 0)
  }, [])

  const detailOpen = detail !== null
  useEffect(() => {
    if (!detailOpen) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], dialog')) return
      back()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [back, detailOpen])

  async function remember(product: NormalizedProduct) {
    const entry = {
      id: crypto.randomUUID(), barcode: product.barcode, name: product.name, scannedAt: Date.now(),
      score: calculateOpenLabelScore(product, prefRef.current.weights).total,
    }
    await storage.addHistory(entry)
    setEntries(await storage.getHistory())
  }

  async function open(raw: ScanResult, options: { seed?: NormalizedProduct; refresh?: boolean; nested?: boolean; record?: boolean } = {}) {
    const code = normalizeBarcode(raw.value, raw.format)
    if (!code) { setWarning('This barcode is not valid.'); return }
    if (options.nested && detail) previous.current.push(detail)
    const current = ++version.current
    setAlternatives([])
    setWarning('')
    setDetail({ barcode: code.gtin, raw, product: options.seed ?? null, pending: true })
    window.scrollTo(0, 0)
    const found = await lookup.lookup(raw.value, raw.format, options.refresh)
    if (current !== version.current) return
    const product = found.product ?? options.seed ?? null
    setDetail({ barcode: code.gtin, raw, product, pending: false, providerErrors: found.providerErrors })
    if (product && options.record !== false && !options.refresh) {
      void remember(product).catch(() => setWarning('Could not save scan history.'))
    }
  }

  async function saveLocal(product: NormalizedProduct) {
    await storage.putCustomProduct(product)
    await remember(product).catch(() => setWarning('Could not save scan history.'))
    setDetail(current => current && current.barcode === product.barcode ? { ...current, product } : current)
    setAlternatives([])
  }

  async function bookmark(barcode: string) {
    const shouldSave = !saved.has(barcode)
    try {
      await storage.setSaved(barcode, shouldSave)
      setSaved(await storage.getSaved().then(values => new Set(values)))
    } catch { setWarning('Could not update the bookmark.') }
  }

  async function updatePreferences(next: UserPreferences) {
    prefRef.current = next
    setPreferences(next)
    try { await storage.setPreferences(next) } catch { setWarning('Could not save settings on this device.') }
  }

  function search(term: string) {
    const current = ++searchVersion.current
    setSearchState({ term, pending: true, results: [], searched: true })
    void lookup.search(term).then(results => {
      if (current === searchVersion.current) setSearchState(state => ({ ...state, pending: false, results }))
    }).catch(() => {
      if (current === searchVersion.current) setSearchState(state => ({ ...state, pending: false, results: [] }))
    })
  }

  function exportHistory() {
    const url = URL.createObjectURL(new Blob([JSON.stringify(entries, null, 2)], { type: 'application/json' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'openlabel-history.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function updateHistory(operation: () => Promise<void>) {
    try { await operation(); setEntries(await storage.getHistory()) }
    catch { setWarning('Could not update scan history.') }
  }

  return <>
    <header className="site-header"><div className="site-inner">
      <div className="wordmark"><span className="brand-mark" aria-hidden="true"><svg width="20" height="20" viewBox="0 0 20 20" fill="none">
        <path d="M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5m4-6v6m3-6v6m3-6v6m2-6v6" stroke="currentColor" strokeWidth="1.5" /></svg></span>
        <h1>OpenLabel</h1></div>
      <nav className="site-nav" aria-label="Main navigation">{tabs.map((item, index) =>
        <button key={item} aria-current={tab === item ? 'page' : undefined} onClick={() => switchTab(item)}>
          <span aria-hidden="true">0{index + 1}</span>{item}
        </button>)}</nav>
    </div></header>
    <main className="page stack">
      <p className="sr-only" aria-live="polite">{detail && (detail.pending ? 'Checking food databases…' :
        detail.product ? `Product loaded: ${detail.product.name ?? 'Unnamed product'}` :
          detail.providerErrors?.length ? 'Upstream lookup incomplete.' : 'Product not found.')}</p>
      {warning && <p className="alert" role="alert">{warning}</p>}
      {detail ? <>
        <div><button onClick={back}>Back to {previous.current.length ? 'product' : tab}</button></div>
        {detail.pending ? <section className="card stack" aria-busy="true"><h2>Looking up product</h2>
          <p className="mono">{detail.barcode}</p><p>Checking food databases…</p></section> :
          <Product key={detail.barcode} barcode={detail.barcode} product={detail.product} preferences={preferences}
            alternatives={alternatives} saved={saved.has(detail.barcode)} toggle={() => void bookmark(detail.barcode)}
            providerErrors={detail.providerErrors}
            refresh={() => void open(detail.raw, { refresh: true })} save={saveLocal}
            open={item => void open({ value: item.barcode }, { seed: item, nested: true })} />}
      </> : tab === 'Scan' ? <Scan onScan={raw => void open(raw)} /> : tab === 'Search' ?
        <Search state={searchState} update={term => setSearchState(state => ({ ...state, term }))} search={search}
          open={item => void open({ value: item.barcode }, { seed: item })} preferences={preferences} /> : tab === 'History' ?
        <History entries={entries} bookmarks={saved} open={barcode => void open({ value: barcode }, { record: false })}
          toggle={barcode => void bookmark(barcode)} remove={id => void updateHistory(() => storage.deleteHistory(id))}
          clear={() => void updateHistory(storage.clearHistory)} /> :
        <Settings preferences={preferences} update={updatePreferences} exportHistory={exportHistory}
          clearCache={async () => {
            try { await storage.clearCache() } catch { setWarning('Could not clear cached lookups.'); throw new Error('Storage unavailable') }
          }} />}
      <footer><span>Open food data. Local history.</span><span>OpenLabel / PWA</span></footer>
    </main>
  </>
}
