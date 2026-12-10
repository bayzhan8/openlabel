import { goalNutrition } from '../lib/scoring/goals'
import type { NormalizedProduct, ScoreBreakdown } from '../types/product'

const hall = 'https://pubmed.ncbi.nlm.nih.gov/31105044/'
const nova = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10260459/'
const fiolet = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5811844/'
const lane = 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10899807/'
const iarc = 'https://publications.iarc.who.int/564'
const sugars = 'https://www.who.int/publications/i/item/9789241549028'
const sodium = 'https://www.who.int/publications/i/item/9789241504836'
const diet = 'https://www.who.int/news-room/fact-sheets/detail/healthy-diet'
const nutriScore = 'https://www.santepubliquefrance.fr/en/nutri-score'
type Evidence = 'Controlled trial' | 'Observational' | 'Expert classification' | 'Public health guideline' | 'Scoring method' | 'Additive reference' | 'Processing framework'
type Reason = [string, Evidence, string]
const nutrients = {
  energy: ['Energy density', diet], sugars: ['Total sugars', sugars], proteinDensity: ['Protein per 100 kcal', diet],
  protein: ['Protein', diet], fiber: ['Fiber', diet], salt: ['Salt', sodium], saturatedFat: ['Saturated fat', diet],
}

export function ScoreReasons({ product, score }: { product: NormalizedProduct; score: ScoreBreakdown }) {
  const reasons: Reason[] = []
  if (score.capReasons.includes('processed-meat')) reasons.push([
    'Processed meat limits this score to 49; IARC Group 1 identifies a cancer hazard, not the size of an individual’s risk.', 'Expert classification', iarc,
  ])
  if (score.capReasons.includes('nutri-score')) reasons.push([
    `Nutri-Score ${score.nutriScore?.grade} limits this score to 49 under OpenLabel’s rules.`, 'Scoring method', nutriScore,
  ])
  const high = score.additives.find(additive => additive.risk === 'high')
  if (high?.citations.length) reasons.push([
    `OpenLabel’s high-concern additive tier for ${high.name} limits this score to 49.`, 'Additive reference', high.citations.at(-1)!,
  ])
  if (score.processing) {
    const { group, estimated } = score.processing
    if (score.maximums.processing > 0) reasons.push([`NOVA ${group}${estimated ? ' (estimated)' : ''} ${group === 1 ? 'earns full' : group === 4 ? 'earns no' : 'earns partial'} processing credit.`, 'Processing framework', nova])
    if (group === 4) reasons.push(
      ['People ate about 500 kcal/day more and gained weight on the ultra-processed diet tested in a short trial.', 'Controlled trial', hall],
      ['Higher ultra-processed food intake was associated with cancer diagnoses in one cohort; this does not establish causation.', 'Observational', fiolet],
      ['Across studies, higher intake was associated with outcomes including depression, type 2 diabetes, and cardiovascular mortality.', 'Observational', lane],
    )
  }
  const { metrics } = goalNutrition(0, product.nutriments, score.goal)
  if (score.nutritionQuality !== null && score.maximums.nutrition > 0) {
    if (score.goal === 'general') {
      const { sugars: totalSugars, salt, saturatedFat, fiber } = product.nutriments
      const { category } = product
      reasons.push([`Nutri-Score contributes a nutrition quality of ${Math.round(score.nutritionQuality)}/100 before weighting.`, 'Scoring method', nutriScore])
      if (category !== 'water') {
        if (totalSugars !== undefined && totalSugars > (category === 'beverage' ? 0.5 : 3.4)) reasons.push([
          'Total sugars lower the nutrition quality; WHO’s below-10%-of-energy guidance is for free sugars, not total sugars.', 'Public health guideline', sugars,
        ])
        if (salt !== undefined && salt > 0.2) reasons.push([
          'Salt lowers the nutrition quality. WHO recommends limiting sodium intake across the diet.', 'Public health guideline', sodium,
        ])
        if (category !== 'fat-oil-nuts-seeds' && saturatedFat !== undefined && saturatedFat > 1) reasons.push([
          'Saturated fat lowers the nutrition quality.', 'Public health guideline', diet,
        ])
        if (fiber !== undefined && fiber > 3) reasons.push([
          'Fiber improves the nutrition quality.', 'Public health guideline', diet,
        ])
      }
    }
    for (const { metric, quality } of metrics) {
      const [name, source] = nutrients[metric]
      reasons.push([`${name} ${quality > 50 ? 'supports' : quality < 50 ? 'limits' : 'is midway on'} this goal’s nutrition scale under OpenLabel’s own thresholds. WHO guidance is dietary context.`, 'Public health guideline', source])
    }
  }
  if (score.goal !== 'general' && metrics.some(metric => metric.metric === 'sugars')) reasons.push([
    'The score uses total sugars from the label; WHO’s below-10%-of-energy guidance is for free sugars.', 'Public health guideline', sugars,
  ])
  return <section className="card stack" aria-labelledby="score-reasons-heading">
    <h3 id="score-reasons-heading">Why this score</h3>
    <p className="note">These are comparison factors, not predictions about what an individual food will do to your health.</p>
    {!score.processing && <p className="note">Processing is unavailable, so it does not contribute to the score.</p>}
    {reasons.length ? <ul className="item-list evidence-list">{reasons.map(([reason, evidence, link]) => <li key={reason}>
      <p>{reason}</p><a className="badge" href={link} target="_blank" rel="noreferrer">{evidence}</a>
    </li>)}</ul> : <p>Not enough information to explain a score.</p>}
  </section>
}
