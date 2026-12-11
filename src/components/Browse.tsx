import { useState } from 'react'
import type { FormEvent } from 'react'
import { goalNames } from '../lib/scoring/goals'
import { calculateOpenLabelScore } from '../lib/scoring/openlabel'
import type { NormalizedProduct, ScanHistoryEntry, UserPreferences } from '../types/product'
import { ProductVisual } from './ProductVisual'
import { dateLabel, ScoreBadge, SourcePills } from './shared'

export interface SearchState {
  term: string
  pending: boolean
  results: NormalizedProduct[]
  searched: boolean
}

export function Search({ state, update, search, open, preferences }: {
  state: SearchState; update: (term: string) => void; search: (term: string) => void;
  open: (product: NormalizedProduct) => void; preferences: UserPreferences
}) {
  function submit(event: FormEvent) {
    event.preventDefault()
    if (state.term.trim()) search(state.term.trim())
  }
  return <div className="stack">
    <header><p className="eyebrow">02 / Product index</p><h2>Search foods</h2>
      <p>Search Open Food Facts and USDA FoodData Central by product name or brand.</p></header>
    <section className="card stack">
      <form className="stack compact" onSubmit={submit}>
        <label htmlFor="search-term">Product name or brand</label>
        <div className="input-row"><input id="search-term" type="search" value={state.term}
          onChange={event => update(event.target.value)} placeholder="e.g. rolled oats" />
          <button className="primary" disabled={!state.term.trim()}>Search</button></div>
      </form>
      {state.pending && <p role="status">Searching food databases…</p>}
      {!state.pending && state.searched && !state.results.length && <p role="status">No matches. Try a shorter name or scan a barcode.</p>}
      {!state.pending && state.results.length > 0 && <ul className="item-list" aria-label="Search results">
        {state.results.map(item => <li key={item.barcode}><button className="item-button" onClick={() => open(item)}>
          <span className="visual-label"><ProductVisual product={item} />
            <span className="stack compact"><strong>{item.name}</strong>{item.brand && <span className="note">{item.brand}</span>}<SourcePills product={item} /></span>
          </span>
          <ScoreBadge score={calculateOpenLabelScore(item, preferences.weights, preferences.goal)} />
        </button></li>)}
      </ul>}
    </section>
  </div>
}

export function History({ entries, bookmarks, open, compare, toggle, remove, clear }: {
  entries: ScanHistoryEntry[]; bookmarks: Set<string>; open: (barcode: string) => void;
  compare: (barcode: string) => void; toggle: (barcode: string) => void; remove: (id: string) => void; clear: () => void
}) {
  const [savedOnly, setSavedOnly] = useState(false)
  const [query, setQuery] = useState('')
  const [confirm, setConfirm] = useState(false)
  const filtered = entries.filter(({ barcode, name }) => (!savedOnly || bookmarks.has(barcode)) &&
    [barcode, name ?? ''].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  return <div className="stack">
    <header><p className="eyebrow">03 / Local records</p><h2>Scan history</h2>
      <p>Your lookups stay on this device.</p></header>
    <section className="card stack">
      <div className="actions" aria-label="History filter"><button aria-pressed={!savedOnly} onClick={() => setSavedOnly(false)}>All</button>
        <button aria-pressed={savedOnly} onClick={() => setSavedOnly(true)}>Saved</button></div>
      <label>Filter history<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or barcode" /></label>
      {filtered.length ? <ul className="item-list" aria-label="Scan history entries">
        {filtered.map(entry => <li key={entry.id} className="stack compact history-item">
          <button className="item-button" onClick={() => open(entry.barcode)}>
            <span className="visual-label"><ProductVisual product={entry} />
              <span className="stack compact"><strong>{entry.name ?? 'Unknown product'}</strong><span className="mono note">{entry.barcode}</span>
                <time className="note" dateTime={new Date(entry.scannedAt).toISOString()}>{dateLabel(entry.scannedAt)}</time>
                {entry.goal && entry.score != null && <span className="note">{goalNames[entry.goal]}</span>}</span>
            </span>
            <span className="badge" data-tone={entry.score == null ? undefined : entry.score >= 75 ? 'excellent' : entry.score >= 50 ? 'good' : entry.score >= 25 ? 'poor' : 'bad'}>
              {entry.score == null ? 'No score' : `${entry.score}/100`}</span>
          </button>
          <div className="actions history-actions">
            <button onClick={() => compare(entry.barcode)}>Compare</button>
            <button aria-pressed={bookmarks.has(entry.barcode)} onClick={() => toggle(entry.barcode)}>{bookmarks.has(entry.barcode) ? 'Remove bookmark' : 'Bookmark'}</button>
            <button onClick={() => remove(entry.id)} aria-label={`Delete ${entry.name ?? entry.barcode} from history`}>Delete</button>
          </div>
        </li>)}
      </ul> : <p>{entries.length ? 'No matching history entries.' : 'No scans yet.'}</p>}
      {entries.length > 0 && (confirm ? <div className="actions"><span>Delete all history entries?</span>
        <button onClick={() => { setConfirm(false); clear() }}>Confirm clear history</button>
        <button onClick={() => setConfirm(false)}>Cancel</button></div> :
        <div><button onClick={() => setConfirm(true)}>Clear history</button></div>)}
    </section>
  </div>
}
