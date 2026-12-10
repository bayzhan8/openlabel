import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { parseLabel } from '../lib/ocr/labelParser'
import type { LabelRecognizer } from '../lib/ocr/recognizeLabel'
import type { NormalizedProduct, Nutriments, ProductCategory } from '../types/product'
import { categoryNames } from './shared'

const fields: [keyof Nutriments, string, string][] = [
  ['energyKj', 'Energy (kJ)', '10000'], ['sugars', 'Sugars (g)', '100'],
  ['saturatedFat', 'Saturated fat (g)', '100'], ['totalFat', 'Total fat (g)', '100'],
  ['totalCarbohydrates', 'Total carbohydrates including fiber (g)', '100'],
  ['carbohydrates', 'Carbohydrates excluding fiber (g)', '100'],
  ['salt', 'Salt (g)', '100'], ['fiber', 'Fiber (g)', '100'], ['protein', 'Protein (g)', '100'],
  ['fvlPercent', 'Fruit, vegetables and legumes (%)', '100'],
]

const readPhoto: LabelRecognizer = async (file, progress) => (await import('../lib/ocr/recognizeLabel')).recognizeLabel(file, progress)
const perUnit = (category: ProductCategory) => category === 'beverage' || category === 'water' ? 'mL' : 'g'
const unreadable = 'Could not read nutrition values — enter manually or try a clearer photo.'

export function ProductForm({ barcode, product, save, recognize = readPhoto }: {
  barcode: string; product: NormalizedProduct | null; save: (product: NormalizedProduct) => Promise<void>; recognize?: LabelRecognizer
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState<number | null>(null)
  const [photo, setPhoto] = useState<{ notes: string[]; text: string; message?: string } | null>(null)
  const [category, setCategory] = useState<ProductCategory>(product?.category ?? 'general')
  const [nutrients, setNutrients] = useState<Partial<Record<keyof Nutriments, number | string>>>(product?.nutriments ?? {})
  const [ingredients, setIngredients] = useState(product?.ingredientsText ?? '')
  const [servingSize, setServingSize] = useState(product?.servingSize ?? '')
  const [servingQuantity, setServingQuantity] = useState<string | number>(product?.servingQuantityG ?? '')
  const [organic, setOrganic] = useState(product?.organicVerified ?? false)
  const request = useRef(0)
  useEffect(() => () => { ++request.current }, [])
  const title = product ? 'Complete product locally' : 'Add product locally'

  async function scanLabel(file: File) {
    const current = ++request.current
    setProgress(0)
    setPhoto(null)
    try {
      const text = await recognize(file, percent => {
        if (current === request.current) setProgress(percent)
      })
      if (current !== request.current) return
      const label = parseLabel(text)
      const nextCategory = label.unit === 'mL' && category === 'general' && !product?.category ? 'beverage' : category
      const unit = perUnit(nextCategory)
      const hasNutrition = Object.keys(label.nutriments).length > 0
      const mismatch = hasNutrition && label.unit !== unit
      if (nextCategory !== category) setCategory(nextCategory)
      if (!mismatch && hasNutrition) setNutrients(values => ({ ...values, ...label.nutriments }))
      if (label.ingredientsText) setIngredients(label.ingredientsText)
      if (label.organic) setOrganic(true)
      if (label.servingSize) {
        setServingSize(label.servingSize)
        setServingQuantity(label.servingUnit === unit ? label.servingQuantityG || '' : '')
      }
      const notes = [...label.confidenceNotes]
      if (mismatch) notes.push(`The label amounts are per 100 ${label.unit}, but this category uses per 100 ${unit}. Nutrition was not filled; review the category and values.`)
      if (label.servingQuantityG && label.servingUnit !== unit) notes.push('The label serving unit does not match the selected category. Enter a matching serving quantity if known.')
      setPhoto({ notes, text, message: !hasNutrition && !label.ingredientsText ? unreadable : undefined })
    } catch {
      if (current === request.current) setPhoto({ notes: [], text: '', message: unreadable })
    } finally {
      if (current === request.current) setProgress(null)
    }
  }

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
    const servingSize = read('servingSize') || undefined
    const servingQuantityG = Number(read('servingQuantityG')) || undefined
    const organicVerified = data.has('organic')
    if (brand) sources.brand = 'custom'
    else delete sources.brand
    if (ingredientsText !== product?.ingredientsText) {
      if (ingredientsText) sources.ingredientsText = 'custom'
      else delete sources.ingredientsText
      delete sources.additivesTags
      delete sources.ingredientsAnalysisTags
      delete sources.novaMarkerGroup
      delete sources.allergens
    }
    if (!organicVerified) delete sources.organicLabels
    for (const [key, value] of Object.entries({ servingSize, servingQuantityG }) as ['servingSize' | 'servingQuantityG', string | number | undefined][]) {
      if (value === undefined) delete sources[key]
      else if (value !== product?.[key]) sources[key] = 'custom'
    }
    setPending(true)
    try {
      await save({
        ...product, barcode, name, brand, category, ingredientsText, organicVerified, nutriments, servingSize, servingQuantityG, sources,
        additivesTags: ingredientsText === product?.ingredientsText ? product?.additivesTags : undefined,
        ingredientsAnalysisTags: ingredientsText === product?.ingredientsText ? product?.ingredientsAnalysisTags : undefined,
        novaMarkerGroup: ingredientsText === product?.ingredientsText ? product?.novaMarkerGroup : undefined,
        allergens: ingredientsText === product?.ingredientsText ? product?.allergens : undefined,
        organicLabels: organicVerified ? product?.organicLabels : undefined,
      })
    } catch { setError('Could not save this product on this device.') }
    finally { setPending(false) }
  }

  return <section className="card stack" aria-label={title}>
    <div><p className="eyebrow">Local record</p><h3>{title}</h3>
      <p>Use the label on your package. Leave values blank if they are unknown.</p></div>
    <div className="stack compact">
      <div><label className="button file-button">Scan label photo (OCR)
        <input type="file" accept="image/*" disabled={progress !== null || pending} onChange={event => {
          const file = event.currentTarget.files?.[0]
          event.currentTarget.value = ''
          if (file) void scanLabel(file)
        }} />
      </label></div>
      {progress !== null && <p className="mono" role="status">Reading label… {progress}%</p>}
      {photo && <div className="stack compact">
        <div role="status">{photo.message && <p>{photo.message}</p>}
          {photo.notes.length > 0 && <><p>Review the label readings before saving.</p>
            <ul>{photo.notes.map(note => <li key={note}>{note}</li>)}</ul></>}
        </div>
        {photo.text.trim() && <details><summary>Raw OCR text</summary><pre className="ocr-text">{photo.text}</pre></details>}
      </div>}
    </div>
    <form className="stack" onSubmit={event => void submit(event)}>
      <div className="field-grid">
        <label>Name <input name="name" defaultValue={product?.name} required /></label>
        <label>Brand <input name="brand" defaultValue={product?.brand} /></label>
        <label>Category <select name="category" value={category} disabled={progress !== null}
          onChange={event => {
            const next = event.target.value as ProductCategory
            if (perUnit(next) !== perUnit(category)) setServingQuantity('')
            setCategory(next)
          }}>
          {Object.entries(categoryNames).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>
      </div>
      <fieldset className="stack">
        <legend>Nutrition per 100 g or 100 mL</legend>
        <div className="field-grid">
          {fields.map(([id, label, max]) => <label key={id}>{label}
            <input name={id} type="number" min="0" max={max} step="any" value={nutrients[id] ?? ''} inputMode="decimal"
              onChange={event => setNutrients(values => ({ ...values, [id]: event.target.value }))} />
          </label>)}
        </div>
      </fieldset>
      <div className="field-grid">
        <label>Serving size <input name="servingSize" value={servingSize} onChange={event => setServingSize(event.target.value)} /></label>
        <label>Serving quantity ({perUnit(category)}) <input name="servingQuantityG" type="number" min="0" step="any"
          inputMode="decimal" value={servingQuantity} onChange={event => setServingQuantity(event.target.value)} /></label>
      </div>
      <label>Ingredients <textarea name="ingredients" rows={4} value={ingredients} onChange={event => setIngredients(event.target.value)} /></label>
      <label className="check-row"><input name="organic" type="checkbox" checked={organic}
        onChange={event => setOrganic(event.target.checked)} /> A certified organic label is on the package</label>
      <div className="actions"><button className="primary" disabled={pending || progress !== null}>{pending ? 'Saving…' : 'Save local product'}</button>
        <a className="button" href={`https://world.openfoodfacts.org/cgi/product.pl?type=add&code=${barcode}`} target="_blank" rel="noreferrer">Contribute to Open Food Facts</a></div>
      {error && <p className="alert" role="alert">{error}</p>}
    </form>
  </section>
}
