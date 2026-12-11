import { useCallback, useEffect, useRef, useState } from 'react'
import { History, Search } from './components/Browse'
import type { SearchState } from './components/Browse'
import { Compare } from './components/Compare'
import type { CompareSlot } from './components/Compare'
import { ReleaseNotice } from './components/ReleaseNotice'
import { Product } from './components/Product'
import { Scan } from './components/Scan'
import { Settings } from './components/Settings'
import { normalizeBarcode } from './lib/barcode'
import type { BetterAlternative } from './lib/db/openFoodFacts'
import { createProductLookup } from './lib/db/waterfall'
import type { ProviderError } from './lib/db/waterfall'
import { calculateOpenLabelScore } from './lib/scoring/openlabel'
import type { ScanResult } from './lib/scanner'
import { createLabelStorage } from './lib/storage/idb'
import { buildUrlState, parseUrlState } from './lib/urlState'
import type { CompareBarcodes, UrlRoute } from './lib/urlState'
import type { NormalizedProduct, ScanHistoryEntry, UserPreferences } from './types/product'

const tabs = ['Scan', 'Search', 'History', 'Settings'] as const
type Tab = typeof tabs[number]
interface Detail { barcode: string; raw: ScanResult; product: NormalizedProduct | null; pending: boolean; providerErrors?: ProviderError[] }
interface Navigation { tab: Tab; backTo?: string }
const defaultNavigation: Navigation = { tab: 'Scan' }
function browserNavigation(): Navigation {
  const saved = window.history.state?.openLabel
  return tabs.includes(saved?.tab) ? saved : defaultNavigation
}
const storage = createLabelStorage()
const lookup = createProductLookup({ storage })

export default function App() {
  const [{ tab, backTo }, setNavigation] = useState(browserNavigation)
  const [route, setRoute] = useState(() => parseUrlState(new URL(window.location.href)))
  const [detail, setDetail] = useState<Detail | null>(null)
  const [slots, setSlots] = useState<[CompareSlot, CompareSlot]>([{}, {}])
  const [preferences, setPreferences] = useState(() => storage.getMirroredPreferences() ?? {})
  const [entries, setEntries] = useState<ScanHistoryEntry[]>([])
  const [saved, setSaved] = useState(new Set<string>())
  const [searchState, setSearchState] = useState<SearchState>({ term: '', pending: false, results: [], searched: false })
  const [alternatives, setAlternatives] = useState<{ product: NormalizedProduct; weights: UserPreferences['weights'];
    goal: UserPreferences['goal']; results: BetterAlternative[] } | null>(null)
  const [warning, setWarning] = useState('')
  const version = useRef(0)
  const searchVersion = useRef(0)
  const products = useRef(new Map<string, NormalizedProduct>())
  const seeds = useRef(new Map<string, NormalizedProduct>())
  const prefRef = useRef(preferences)

  useEffect(() => {
    let ignore = false
    const initialPreferences = prefRef.current
    void storage.getPreferences().then(prefs => {
      if (ignore || prefRef.current !== initialPreferences) return
      prefRef.current = prefs
      setPreferences(prefs)
    }).catch(() => {
      if (!ignore) setWarning('Could not load settings on this device.')
    })
    void Promise.all([storage.getHistory(), storage.getSaved()]).then(([list, bookmarks]) => {
      if (ignore) return
      setEntries(list)
      setSaved(new Set(bookmarks))
    }).catch(() => {
      if (!ignore) setWarning('Local history and bookmarks are unavailable. Scans still work.')
    })
    return () => { ignore = true }
  }, [])

  useEffect(() => {
    let ignore = false
    const product = detail?.product
    if (!product) return
    const { weights, goal } = preferences
    void lookup.alternatives(product, weights, goal).then(results => {
      if (!ignore) setAlternatives({ product, weights, goal, results })
    }).catch(() => undefined)
    return () => { ignore = true }
  }, [detail?.product, preferences.weights, preferences.goal])

  const remember = useCallback(async (product: NormalizedProduct) => {
    const { weights, goal = 'general' } = prefRef.current
    const entry = {
      id: crypto.randomUUID(), barcode: product.barcode, name: product.name, scannedAt: Date.now(),
      imageUrl: product.imageUrl, category: product.category, categories: product.categories,
      score: calculateOpenLabelScore(product, weights, goal).total, goal,
    }
    await storage.addHistory(entry)
    setEntries(await storage.getHistory())
  }, [])

  const applyRoute = useCallback((next: UrlRoute, nav: Navigation, options: { raw?: ScanResult; refresh?: boolean; record?: boolean } = {}) => {
    const current = ++version.current
    setNavigation(nav)
    setRoute(next)
    setWarning('')
    setAlternatives(null)
    setDetail(null)
    window.scrollTo(0, 0)
    if (next.kind === 'tab') return
    if (next.kind === 'compare') {
      const pending = next.barcodes.map(barcode => {
        if (!barcode) return {}
        const gtin = normalizeBarcode(barcode)!.gtin
        const product = products.current.get(gtin) ?? seeds.current.get(gtin)
        return { barcode, product, pending: !product }
      }) as [CompareSlot, CompareSlot]
      setSlots(pending)
      pending.forEach(async ({ barcode, pending }, index) => {
        if (!barcode || !pending) return
        const { product, providerErrors } = await lookup.lookup(barcode)
        if (product) products.current.set(product.barcode, product)
        if (current !== version.current) return
        setSlots(previous => {
          const updated = [...previous] as [CompareSlot, CompareSlot]
          updated[index] = { barcode, product: product ?? undefined, failed: providerErrors.length > 0 }
          return updated
        })
      })
      return
    }
    const raw = options.raw ?? { value: next.barcode }
    const code = normalizeBarcode(raw.value, raw.format)!
    const cached = products.current.get(code.gtin) ?? null
    setDetail({ barcode: code.gtin, raw, product: cached, pending: !cached || !!options.refresh })
    void (async () => {
      const found = !cached || options.refresh ? await lookup.lookup(raw.value, raw.format, options.refresh) : null
      if (current !== version.current) return
      const product = found?.product ?? cached ?? seeds.current.get(code.gtin) ?? null
      if (found?.product) products.current.set(code.gtin, found.product)
      setDetail({ barcode: code.gtin, raw, product, pending: false, providerErrors: found?.providerErrors })
      if (product && options.record) void remember(product).catch(() => setWarning('Could not save scan history.'))
    })()
  }, [remember])

  useEffect(() => {
    function restore() { applyRoute(parseUrlState(new URL(window.location.href)), browserNavigation()) }
    restore()
    window.addEventListener('popstate', restore)
    return () => { ++version.current; window.removeEventListener('popstate', restore) }
  }, [applyRoute])

  const navigate = useCallback((next: UrlRoute, nav: Navigation, replace = false) => {
    const href = buildUrlState(new URL(window.location.href), next)
    window.history[replace ? 'replaceState' : 'pushState']({ openLabel: nav }, '', href)
  }, [])

  const switchTab = useCallback((nextTab: Tab) => {
    const next = { kind: 'tab' } as const
    const nav = { tab: nextTab }
    if (route.kind !== 'tab' || nextTab !== tab) navigate(next, nav)
    applyRoute(next, nav)
  }, [applyRoute, navigate, route.kind, tab])

  const back = useCallback(() => {
    if (backTo) window.history.back()
    else switchTab(tab)
  }, [backTo, switchTab, tab])

  const routed = route.kind !== 'tab'
  useEffect(() => {
    if (!routed) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented || event.repeat) return
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable], dialog')) return
      back()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [back, routed])

  function open(raw: ScanResult, options: { seed?: NormalizedProduct; refresh?: boolean; record?: boolean } = {}) {
    const code = normalizeBarcode(raw.value, raw.format)
    if (!code) { setWarning('This barcode is not valid.'); return }
    const value = raw.value.trim()
    const barcode = normalizeBarcode(value)?.gtin === code.gtin ? value : code.gtin
    const next = { kind: 'product', barcode } as const
    const nav = { tab, backTo: options.refresh ? backTo : route.kind === 'product' ? 'product' : route.kind === 'compare' ? 'compare' : tab }
    if (options.seed) seeds.current.set(code.gtin, options.seed)
    if (!options.refresh) navigate(next, nav)
    applyRoute(next, nav, { raw, refresh: options.refresh, record: options.record !== false && !options.refresh })
  }

  function compare(barcodes: CompareBarcodes, seed?: NormalizedProduct) {
    if (seed) seeds.current.set(seed.barcode, seed)
    const next = { kind: 'compare', barcodes } as const
    const nav = { tab, backTo: route.kind === 'compare' ? backTo : route.kind === 'product' ? 'product' : tab }
    navigate(next, nav, route.kind === 'compare')
    applyRoute(next, nav)
  }

  async function saveLocal(product: NormalizedProduct) {
    await storage.putCustomProduct(product)
    products.current.set(product.barcode, product)
    await remember(product).catch(() => setWarning('Could not save scan history.'))
    setDetail(current => current && current.barcode === product.barcode ? { ...current, product } : current)
    setAlternatives(null)
  }

  async function bookmark(barcode: string) {
    const shouldSave = !saved.has(barcode)
    try {
      await storage.setSaved(barcode, shouldSave)
      setSaved(await storage.getSaved().then(values => new Set(values)))
    } catch { setWarning('Could not update the bookmark.') }
  }

  async function updatePreferences(next: UserPreferences) {
    const saving = storage.setPreferences(next)
    prefRef.current = next
    setPreferences(next)
    try { await saving } catch { setWarning('Could not save settings on this device.') }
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
    <ReleaseNotice />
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
      {route.kind === 'product' && <div><button onClick={back}>Back to {backTo ?? tab}</button></div>}
      {route.kind === 'compare' ? <Compare slots={slots} preferences={preferences} entries={entries}
        back={back} updateGoal={goal => void updatePreferences({ ...preferences, goal })}
        search={lookup.search} open={barcode => open({ value: barcode }, { record: false })}
        swap={() => compare([route.barcodes[1], route.barcodes[0]])}
        pick={(index, barcode, seed) => {
          const next: CompareBarcodes = [...route.barcodes]
          next[index] = barcode
          compare(next, seed)
        }} /> : detail ? <>
        {detail.pending ? <section className="card stack" aria-busy="true"><h2>Looking up product</h2>
          <p className="mono">{detail.barcode}</p><p>Checking food databases…</p></section> :
          <Product key={detail.barcode} barcode={detail.barcode} product={detail.product} preferences={preferences}
            alternatives={alternatives && alternatives.product === detail.product && alternatives.goal === preferences.goal &&
              alternatives.weights === preferences.weights ? alternatives.results : []}
            updateGoal={goal => void updatePreferences({ ...preferences, goal })}
            saved={saved.has(detail.barcode)} toggle={() => void bookmark(detail.barcode)}
            providerErrors={detail.providerErrors}
            refresh={() => void open(detail.raw, { refresh: true })} save={saveLocal}
            open={item => open({ value: item.barcode }, { seed: item })}
            compare={item => compare([route.kind === 'product' ? route.barcode : detail.barcode, item?.barcode ?? null], item)} />}
      </> : route.kind === 'product' ? null : tab === 'Scan' ? <Scan onScan={raw => void open(raw)} /> : tab === 'Search' ?
        <Search state={searchState} update={term => setSearchState(state => ({ ...state, term }))} search={search}
          open={item => void open({ value: item.barcode }, { seed: item })} preferences={preferences} /> : tab === 'History' ?
        <History entries={entries} bookmarks={saved} open={barcode => void open({ value: barcode }, { record: false })}
          compare={barcode => compare([barcode, null])}
          toggle={barcode => void bookmark(barcode)} remove={id => void updateHistory(() => storage.deleteHistory(id))}
          clear={() => void updateHistory(storage.clearHistory)} /> :
        <Settings preferences={preferences} update={updatePreferences} exportHistory={exportHistory}
          clearCache={async () => {
            try {
              await storage.clearCache()
              products.current.clear()
              seeds.current.clear()
            } catch { setWarning('Could not clear cached lookups.'); throw new Error('Storage unavailable') }
          }} />}
      <footer><span>Open food data. Local history.</span><span>OpenLabel / PWA</span></footer>
    </main>
  </>
}
