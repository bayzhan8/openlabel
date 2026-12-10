import { useState } from 'react'
import attributionUrl from '../../DATA_ATTRIBUTION.md?url&no-inline'
import { flags } from '../lib/preferences'
import { parseUpcProxyUrl } from '../lib/db/upcItemDb'
import { defaultWeights, normalizedWeights, scoreComponents } from '../lib/scoring/openlabel'
import type { UserPreferences } from '../types/product'
import { formatNumber } from './shared'
import { ScoreGoal } from './ScoreGoal'

export function Settings({ preferences, update, exportHistory, clearCache }: {
  preferences: UserPreferences; update: (preferences: UserPreferences) => Promise<void>;
  exportHistory: () => void; clearCache: () => Promise<void>
}) {
  const [keyDraft, setKey] = useState<string | null>(null)
  const key = keyDraft ?? preferences.usdaApiKey ?? ''
  const [proxyDraft, setProxy] = useState<string | null>(null)
  const proxy = proxyDraft ?? preferences.corsProxyUrl ?? ''
  const [proxyError, setProxyError] = useState('')
  const [message, setMessage] = useState('')
  const weights = preferences.weights ?? defaultWeights
  const effective = normalizedWeights(weights)

  return <div className="stack">
    <header><p className="eyebrow">04 / Device preferences</p><h2>Settings</h2>
      <p>These settings apply only on this device.</p></header>
    <section className="card stack">
      <h3>Install on iPhone (Safari)</h3>
      <p>Open this site in Safari, tap Share, then Add to Home Screen. If Safari shows an Open as Web App option, leave it on. Tap Add.</p>
    </section>
    <section className="card stack"><h3>Data sources</h3>
      <form className="stack" onSubmit={event => {
        event.preventDefault()
        void update({ ...preferences, usdaApiKey: key.trim() || undefined }).then(() => setMessage('USDA API key updated.'))
      }}>
        <label>USDA API key<input type="password" value={key} onChange={event => setKey(event.target.value)}
          autoComplete="off" placeholder="DEMO_KEY" /></label>
        <p>The default demo key has a low request limit. <a href="https://api.data.gov/signup/" target="_blank" rel="noreferrer">Get a free API key</a>.</p>
        <div><button className="primary">Save USDA key</button></div>
      </form>
      <form className="stack" onSubmit={event => {
        event.preventDefault()
        const endpoint = proxy.trim() ? parseUpcProxyUrl(proxy.trim()) : undefined
        if (proxy.trim() && !endpoint) { setProxyError('Enter an HTTPS proxy URL, not a UPCitemdb URL.'); return }
        setProxyError('')
        void update({ ...preferences, corsProxyUrl: endpoint?.href }).then(() => setMessage('UPCitemdb proxy updated.'))
      }}>
        <label>UPCitemdb proxy URL <input type="url" value={proxy} onChange={event => { setProxy(event.target.value); setProxyError('') }}
          placeholder="https://proxy.example/upc" aria-describedby="upc-proxy-help" aria-invalid={Boolean(proxyError)} /></label>
        <p id="upc-proxy-help">UPCitemdb blocks requests from other websites. It is skipped unless you set a trusted HTTPS proxy endpoint that accepts an upc query parameter. The proxy sees each barcode it looks up.</p>
        {proxyError && <p className="alert" role="alert">{proxyError}</p>}
        <div><button>Save UPCitemdb proxy</button></div>
      </form>
    </section>
    <section className="card stack" aria-labelledby="preferences-heading"><h3 id="preferences-heading">Allergens and dietary preferences</h3>
      <p>Show alerts when a tag or ingredient matches. A missing alert does not mean a food is safe.</p>
      <div className="field-grid">{flags.map(flag => <label className="check-row" key={flag.id}>
        <input type="checkbox" checked={preferences.flags?.includes(flag.id) ?? false}
          onChange={event => {
            const enabled = new Set(preferences.flags)
            if (event.target.checked) enabled.add(flag.id)
            else enabled.delete(flag.id)
            void update({ ...preferences, flags: [...enabled] })
          }} /> {flag.name}
      </label>)}</div>
    </section>
    <section className="card stack" aria-labelledby="product-display-heading">
      <h3 id="product-display-heading">Product display</h3>
      <label className="check-row"><input type="checkbox" checked={preferences.showIngredientWatch !== false}
        onChange={event => void update({ ...preferences, showIngredientWatch: event.target.checked })} /> Show Ingredient Watch</label>
      <label className="check-row"><input type="checkbox" checked={preferences.showMacroLens !== false}
        onChange={event => void update({ ...preferences, showMacroLens: event.target.checked })} /> Show Fitness / Macro Lens</label>
      <label className="check-row"><input type="checkbox" checked={preferences.showExposureNotes !== false}
        onChange={event => void update({ ...preferences, showExposureNotes: event.target.checked })} /> Show Exposure Notes</label>
      <label>Default nutrition basis
        <select value={preferences.nutritionBasis ?? 'per100'}
          onChange={event => void update({ ...preferences, nutritionBasis: event.target.value === 'serving' ? 'serving' : 'per100' })}>
          <option value="per100">Per 100 g / mL</option>
          <option value="serving">Per serving</option>
        </select>
      </label>
    </section>
    <section className="card stack" aria-labelledby="weights-heading"><h3 id="weights-heading">Score weights</h3>
      <ScoreGoal goal={preferences.goal} update={goal => void update({ ...preferences, goal })} />
      <p>Weights are normalized to 100%. Score caps still apply. All zero uses the defaults.</p>
      <div className="field-grid weight-grid">{scoreComponents.map(key => <label key={key}>
        <span className="capitalize">{key} weight</span><input type="number" inputMode="numeric" min="0" max="100" step="1"
          value={weights[key] ?? 0} onChange={event => {
            const value = event.target.valueAsNumber
            const amount = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0
            void update({ ...preferences, weights: { ...weights, [key]: amount } })
          }} /><span className="note mono">{formatNumber(effective[key] * 100)}%</span>
      </label>)}</div>
      <div><button onClick={() => void update({ ...preferences, weights: defaultWeights })}>Reset to default 50/20/20/10</button></div>
    </section>
    <section className="card stack"><h3>Data management</h3>
      <div className="actions"><button onClick={exportHistory}>Export history JSON</button>
        <button onClick={() => void clearCache().then(() => setMessage('Cached lookups cleared.')).catch(() => setMessage('Could not clear cached lookups.'))}>Clear cached lookups</button></div>
      <details>
        <summary>Data attribution</summary>
        <div className="detail-body stack compact">
          <p>Open Food Facts and Open Products Facts databases are <a href="https://opendatacommons.org/licenses/odbl/1-0/" target="_blank" rel="noreferrer">ODbL 1.0</a>. Product images have separate terms.</p>
          <p>USDA FoodData Central data is public domain and released under CC0. UPCitemdb supplies UPC metadata under its API terms.</p>
          <a href={attributionUrl} target="_blank" rel="noreferrer">Read full data attribution</a>
        </div>
      </details>
      {message && <p role="status">{message}</p>}
    </section>
  </div>
}
