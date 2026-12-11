import { useState } from 'react'
import type { NormalizedProduct } from '../types/product'

type VisualProduct = Pick<NormalizedProduct, 'name' | 'imageUrl' | 'category' | 'categories'>

const drawings = {
  beverage: <><path d="M15 5h10v5H15zM16 10v5l-5 6v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V21l-5-6v-5" /><path fill="var(--visual-accent)" d="M11 22h18v8H11z" /><path d="M17 26h6" /></>,
  dairy: <><path d="m10 16 6-7h12l4 7v18H10zM16 9V6h12v3M10 16h22m-8 0 4-7v25" /><path fill="var(--visual-accent)" d="M14 21h9v8h-9z" /><path d="M17 25h3" /></>,
  spread: <><path d="M11 8h18v6H11zm2 6v3l-3 3v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V20l-3-3v-3M16 8v6m8-6v6" /><path fill="var(--visual-accent)" d="M10 22h20v7H10z" /><path d="M17 25.5h6" /></>,
  grain: <><path fill="var(--visual-accent)" d="M7 21c0-7 5-11 13-11s13 4 13 11l-3 3v8H10v-8z" /><path d="M14 17l-2 4m8-5-2 5m8-4-2 4M10 28h20" /></>,
  produce: <><path fill="var(--visual-accent)" d="M20 17c-5-5-13-3-13 5 0 6 4 12 9 12 2 0 3-2 4-2s2 2 4 2c5 0 9-6 9-12 0-8-8-10-13-5z" /><path d="M20 16c0-5-2-7-5-9m5 7c0-5 4-8 9-8-1 5-4 8-9 8zm-9 8c0-2 1-3 3-4" /></>,
  protein: <><path fill="var(--visual-accent)" d="M7 20c8-9 16-10 22-3l6-4v14l-6-4c-6 7-14 6-22-3z" /><path d="M19 15c3 3 3 7 0 10m-5-5h.1m5-7 4-4 3 5" /></>,
  snack: <><path fill="var(--visual-accent)" d="m9 12 5 2h12l5-2v16l-5-2H14l-5 2z" /><path d="M14 14v12m12-12v12m-8-8h4m-4 4h4" /></>,
  oil: <><path d="M15 6h10v5H15zm2 5v6l-5 5v12h16V22l-5-5v-6" /><path fill="var(--visual-accent)" d="M12 23h16v7H12z" /><path d="M20 24.5c2 2 2 4 0 4s-2-2 0-4z" /></>,
  package: <><path fill="var(--visual-accent)" d="M8 14l12-5 12 5v16l-12 5-12-5z" /><path d="m8 14 12 5 12-5M20 19v16m-6-19 12-5M11 23v4m3-3v4m3-3v4" /></>,
}

type Illustration = keyof typeof drawings
const groups: [Illustration, RegExp][] = [
  ['oil', /\b(?:oils?|vinegars?|vinaigrettes?|dressings?)\b/],
  ['spread', /\b(?:spreads?|nutella|(?:peanut|almond|nut|cashew) butters?|jams?|jellies|marmalades?|honey|hummus|houmous|sauces?|pesto)\b/],
  ['beverage', /\b(?:(?:oat|almond|soy|rice|coconut|plant based) milks?|waters?|sodas?|colas?|juices?|teas?|coffees?|soft drinks?|drinkable yogurts?)\b/],
  ['snack', /\b(?:chocolates?|cookies?|biscuits?|chips|crisps|cand(?:y|ies)|confectionery|bars?|snacks?)\b/],
  ['dairy', /\b(?:milks?|yog(?:h)?urts?|cheeses?|kefir|butters?|dair(?:y|ies)|cream)\b/],
  ['grain', /\b(?:breads?|cereals?|oats?|pastas?|rices?|flours?|crackers?|grains?|granolas?|muesli|noodles?)\b/],
  ['protein', /\b(?:fish|tuna|salmon|chickens?|beef|meats?|pork|eggs?|tofu|beans?|lentils?|seafood|legumes?)\b/],
  ['produce', /\b(?:apples?|bananas?|salads?|vegetables?|berr(?:y|ies)|fruits?|nuts?|seeds?)\b/],
]

function match(text: string) {
  const words = text.toLowerCase().replace(/^[a-z]{2}:/, '').replace(/[-_]/g, ' ')
  return groups.find(([, pattern]) => pattern.test(words))?.[0]
}

function illustration(product?: VisualProduct): Illustration {
  const tagged = [...(product?.categories ?? [])].reverse().map(match).find(Boolean)
  if (tagged) return tagged
  const named = product?.name && match(product.name)
  if (named) return named
  switch (product?.category) {
    case 'water': case 'beverage': return 'beverage'
    case 'cheese': return 'dairy'
    case 'red-meat': return 'protein'
    default: return 'package'
  }
}

function Visual({ url, kind }: { url?: string; kind: Illustration }) {
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  return <span className="product-visual" data-illustration={status === 'loaded' ? undefined : kind} aria-hidden="true">
    {status !== 'loaded' && <svg viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="1.5"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{drawings[kind]}</svg>}
    {url && status !== 'failed' && <img src={url} alt="" referrerPolicy="no-referrer"
      data-loaded={status === 'loaded'} onLoad={() => setStatus('loaded')} onError={() => setStatus('failed')} />}
  </span>
}

export function ProductVisual({ product }: { product?: VisualProduct }) {
  return <Visual key={product?.imageUrl} url={product?.imageUrl} kind={illustration(product)} />
}
