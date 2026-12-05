import type { NormalizedBarcode } from '../barcode'
import { fetchFactsProduct } from './openFoodFacts'
import type { JsonFetch } from './shared'

export function lookupOpenProductsFacts(code: NormalizedBarcode, get: JsonFetch) {
  return fetchFactsProduct(code, get, 'open-products-facts', 'https://world.openproductsfacts.org')
}
