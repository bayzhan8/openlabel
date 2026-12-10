import { useState } from 'react'
import type { FormEvent } from 'react'
import type { NormalizedProduct, Nutriments, ProductCategory } from '../types/product'
import { categoryNames } from './shared'

const fields: [keyof Nutriments, string, string][] = [
  ['energyKj', 'Energy (kJ)', '10000'], ['sugars', 'Sugars (g)', '100'],
  ['saturatedFat', 'Saturated fat (g)', '100'], ['totalFat', 'Total fat (g)', '100'],
  ['salt', 'Salt (g)', '100'], ['fiber', 'Fiber (g)', '100'], ['protein', 'Protein (g)', '100'],
  ['fvlPercent', 'Fruit, vegetables and legumes (%)', '100'],
]

export function ProductForm({ barcode, product, save }: {
  barcode: string; product: NormalizedProduct | null; save: (product: NormalizedProduct) => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const title = product ? 'Complete product locally' : 'Add product locally'
  const category = product?.category ?? 'general'

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const data = new FormData(event.currentTarget)
    const read = (key: string) => String(data.get(key) ?? '').trim()
    const name = read('name')
    if (!name) { setError('Enter a product name.'); return }
    const nutriments: Nutriments = {}
    const sources: NormalizedProduct['sources'] = { ...product?.sources, name: 'custom', category: 'custom', organicVerified: 'custom' }
    for (const [key] of fields) {
      const input = read(key)
      if (input === '') {
        delete sources[`nutriments.${key}`]
        continue
      }
      nutriments[key] = Number(input)
      if (nutriments[key] !== product?.nutriments[key]) sources[`nutriments.${key}`] = 'custom'
    }
    if (nutriments.totalFat !== undefined && nutriments.saturatedFat !== undefined && nutriments.saturatedFat > nutriments.totalFat) {
      setError('Saturated fat cannot exceed total fat.')
      return
    }
    const brand = read('brand') || undefined
    const ingredientsText = read('ingredients') || undefined
    const organicVerified = data.has('organic')
    if (brand) sources.brand = 'custom'
    else delete sources.brand
    if (ingredientsText !== product?.ingredientsText) {
      if (ingredientsText) sources.ingredientsText = 'custom'
      else delete sources.ingredientsText
      delete sources.additivesTags
      delete sources.ingredientsAnalysisTags
      delete sources.allergens
    }
    if (!organicVerified) delete sources.organicLabels
    setPending(true)
    try {
      await save({
        ...product, barcode, name, brand, category: read('category') as ProductCategory, ingredientsText, organicVerified, nutriments, sources,
        additivesTags: ingredientsText === product?.ingredientsText ? product?.additivesTags : undefined,
        ingredientsAnalysisTags: ingredientsText === product?.ingredientsText ? product?.ingredientsAnalysisTags : undefined,
        allergens: ingredientsText === product?.ingredientsText ? product?.allergens : undefined,
        organicLabels: organicVerified ? product?.organicLabels : undefined,
      })
    } catch { setError('Could not save this product on this device.') }
    finally { setPending(false) }
  }

  return <section className="card stack" aria-label={title}>
    <div><p className="eyebrow">Local record</p><h3>{title}</h3>
      <p>Use the label on your package. Leave values blank if they are unknown.</p></div>
    <form className="stack" onSubmit={event => void submit(event)}>
      <div className="field-grid">
        <label>Name <input name="name" defaultValue={product?.name} required /></label>
        <label>Brand <input name="brand" defaultValue={product?.brand} /></label>
        <label>Category <select name="category" defaultValue={category}>
          {Object.entries(categoryNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <fieldset className="stack">
        <legend>Nutrition per 100 g or 100 mL</legend>
        <div className="field-grid">
          {fields.map(([id, label, max]) => <label key={id}>{label}
            <input name={id} type="number" min="0" max={max} step="any" defaultValue={product?.nutriments[id]} inputMode="decimal" />
          </label>)}
        </div>
      </fieldset>
      <label>Ingredients <textarea name="ingredients" rows={4} defaultValue={product?.ingredientsText} /></label>
      <label className="check-row"><input name="organic" type="checkbox" defaultChecked={product?.organicVerified} /> A certified organic label is on the package</label>
      <div className="actions"><button className="primary" disabled={pending}>{pending ? 'Saving…' : 'Save local product'}</button>
        <a className="button" href={`https://world.openfoodfacts.org/cgi/product.pl?type=add&code=${barcode}`} target="_blank" rel="noreferrer">Contribute to Open Food Facts</a></div>
      {error && <p className="alert" role="alert">{error}</p>}
    </form>
  </section>
}
