import { Fragment } from 'react'
import { ingredientWatch } from '../lib/scoring/ingredientWatch'
import type { NormalizedProduct } from '../types/product'

export function IngredientWatch({ product }: { product: NormalizedProduct }) {
  const { flags, certifications, ingredientTextMissing } = ingredientWatch(product)
  return <section className="card stack" aria-labelledby="ingredient-watch-heading">
    <h3 id="ingredient-watch-heading">Ingredient Watch</h3>
    {flags.length > 0 && <ul className="stack item-list">
      {flags.map(({ label, category, phrases, tags, note }) => <li key={label} className="stack compact">
        <p><strong>{label}</strong> <span className="badge">{category === 'direct' ? 'Listed ingredient' : 'Check source'}</span></p>
        {phrases.length > 0 && <p>Matched text: {phrases.map((phrase, index) => <Fragment key={phrase}>{index > 0 && ', '}<q>{phrase}</q></Fragment>)}</p>}
        {tags.length > 0 && <p className="note">Database tags: {tags.join(', ')}</p>}
        <p>{note}</p>
      </li>)}
    </ul>}
    {certifications.length > 0 && <p><strong>Labelled by manufacturer/source:</strong> {certifications.join(', ')}. Not independently verified by OpenLabel.</p>}
    {ingredientTextMissing ? <p>Ingredient list not provided by database — cannot check for unlisted ingredients</p> :
      !flags.length && <p>No watched animal-derived or alcohol ingredients detected in listed text.</p>}
    {!ingredientTextMissing && <p className="note">Check the package or manufacturer for ingredients and sources not listed here.</p>}
  </section>
}
