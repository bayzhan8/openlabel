import { categoryExposure, packagingNotes } from '../lib/scoring/exposure'
import { hyperpalatable } from '../lib/scoring/hyperpalatable'
import type { NormalizedProduct } from '../types/product'
import { formatNumber, providerNames } from './shared'

type Match = Extract<ReturnType<typeof hyperpalatable>, { status: 'yes' }>['matches'][number]

function describeMatch(match: Match) {
  const kcal = (value: number) => `${formatNumber(value)}% of kcal`
  const weight = (value: number) => `${formatNumber(value)}% by weight`
  switch (match.id) {
    case 'fat-sugars': return `Fat + simple sugars: fat ${kcal(match.fat)}, sugars ${kcal(match.sugars)}.`
    case 'fat-sodium': return `Fat + sodium: fat ${kcal(match.fat)}, sodium ${weight(match.sodium)}.`
    case 'carbs-sodium': return `Carbohydrates + sodium: carbs excluding fiber and sugars ${kcal(match.carbs)}, sodium ${weight(match.sodium)}.`
  }
}

export function ExposureNotes({ product }: { product: NormalizedProduct }) {
  const notes = categoryExposure(product)
  const materials = product.packagingMaterials
  const source = product.sources.packagingMaterials
  const result = hyperpalatable(product)
  return <section className="card stack" aria-labelledby="exposure-heading">
    <h3 id="exposure-heading">Exposure Notes</h3>
    <p className="note">Not counted in the OpenLabel score. These notes do not measure exposure or determine product safety.</p>
    <div className="stack compact">
      <h4>Packaging</h4>
      {materials?.length ? <>
        <p className="note">Materials reported by {source ? providerNames[source] : 'the data source'}; not independently verified.</p>
        <ul>{materials.map(material => {
          const note = packagingNotes[material]
          return <li key={material}><strong>{material}</strong>{note && <> — {note.text} <a href={note.url} target="_blank" rel="noreferrer">{note.source}</a></>}</li>
        })}</ul>
      </> : <p>Packaging information is unavailable.</p>}
    </div>
    <div className="stack compact">
      <h4>Contaminant guidance</h4>
      {notes.length ? <ul>{notes.map(note => <li key={note.id}>
        <strong>{note.title}</strong> — {note.text} <a href={note.url} target="_blank" rel="noreferrer">{note.source}</a>
        <p className="note">Category-level guidance, not a test of this product.</p>
      </li>)}</ul> : <p>No category guidance matched. That does not mean contaminants are absent.</p>}
    </div>
    <div className="stack compact">
      <h4>Hyperpalatable</h4>
      {result.status === 'yes' ? <><p>Yes — matches the research definition.</p>
        <ul>{result.matches.map(match => <li key={match.id}>{describeMatch(match)}</li>)}</ul>
      </> : <p>{result.status === 'no' ? 'No — no combination meets the research thresholds.' :
        result.reason === 'liquid' ? 'Unknown — this solid-food definition was not designed for drinks or infant formula.' :
          'Unknown — cannot be computed from the available nutrition data.'}</p>}
      <p className="note"><a href="https://pubmed.ncbi.nlm.nih.gov/31689013/" target="_blank" rel="noreferrer">Fazzino et al. (2019)</a> used nutrient combinations, not an addiction test. Food addiction remains an active research question.</p>
    </div>
  </section>
}
