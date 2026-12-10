import type { AdditiveMatch, RiskTier } from '../types/product'

interface AdditiveDefinition extends AdditiveMatch {
  aliases: readonly string[]
}

const nns = new Set([950, 951, 952, 954, 955, 957, 959, 960, 961, 962, 969])
const limited = new Set([104, 120, 122, 124, 132, 133, 150, 210, 211, 212, 213, 220, 221, 222, 223, 224, 226, 227, 228, 310, 319, 338, 339, 340, 341, 343, 433, 450, 451, 452, 466, 950, 954, 955])
const moderate = new Set([102, 110, 129, 320, 321, 407, 952])
const high = new Set([127, 171, 249, 250, 924])
const notes: Record<string, [RiskTier, string]> = {
  '150c': ['limited', 'A caramel color made using ammonia; manufacturing conditions affect the level of 4-MEI.'],
  '150d': ['limited', 'A dark caramel color made using sulfite and ammonia; manufacturing conditions affect 4-MEI.'],
  '127': ['high', 'The FDA revoked US food authorization for Red No. 3, with a transition period for reformulation.'],
  '171': ['high', 'EFSA could not rule out genotoxicity concerns for this white color. Regulatory status varies by country.'],
  '249': ['high', 'A curing salt that suppresses dangerous bacteria. Added nitrite can contribute to nitrosamine formation.'],
  '250': ['high', 'A curing salt that suppresses dangerous bacteria. Added nitrite can contribute to nitrosamine formation.'],
  '407': ['moderate', 'A seaweed-derived thickener. Food-grade carrageenan differs from degraded carrageenan; EFSA called for more data.'],
  '924a': ['high', 'A flour treatment agent classified by IARC as possibly carcinogenic to humans; authorization varies by country.'],
  '951': ['moderate', 'IARC classified aspartame as possibly carcinogenic; JECFA retained its acceptable daily intake. People with PKU must manage phenylalanine intake.'],
  '956': ['none', 'A high-intensity sweetener that is not authorized in the EU and does not contribute to the Nutri-Score beverage penalty.'],
}

const iarcNitrate = 'https://www.iarc.who.int/news-events/iarc-publications-iarc-monographs-volume-94/'
const additiveTaxonomy = 'https://raw.githubusercontent.com/openfoodfacts/openfoodfacts-server/main/taxonomies/additives.txt'
const references: [codes: string, ...urls: string[]][] = [
  ['102', 'https://doi.org/10.2903/j.efsa.2009.1331'],
  ['104', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11883131/?report=classic'],
  ['110', 'https://www.efsa.europa.eu/en/press/news/140715'],
  ['120', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13189440/?report=classic'],
  ['122', 'https://doi.org/10.2903/j.efsa.2009.1332'],
  ['124', 'https://doi.org/10.2903/j.efsa.2009.1328'],
  ['127', 'https://www.fda.gov/industry/color-additives/fdc-red-no-3'],
  ['129', 'https://doi.org/10.2903/j.efsa.2009.1327'],
  ['132', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10369292/?report=classic'],
  ['133', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13129995/?report=classic'],
  ['150a 150b 150c 150d', 'https://doi.org/10.2903/j.efsa.2011.2004'],
  ['171', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC8101360/?report=classic'],
  ['210 211 212 213', 'https://doi.org/10.2903/j.efsa.2016.4433'],
  ['220 221 222 223 224 226 227 228', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9685353/?report=classic'],
  ['249 250', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7009987/?report=classic', iarcNitrate],
  ['251 252', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7010087/?report=classic', iarcNitrate],
  ['310', 'https://doi.org/10.2903/j.efsa.2014.3642'],
  ['319', 'https://doi.org/10.2903/j.efsa.2016.4363'],
  ['320', 'https://doi.org/10.2903/j.efsa.2011.2392'],
  ['321', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13151845/?report=classic'],
  ['338 339 340 341 343 450 451 452', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7009158/?report=classic'],
  ['407 407a', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7009739/?report=classic'],
  ['432 433 434 435 436', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC13151592/?report=classic'],
  ['466', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7009359/?report=classic'],
  ['620 621 622 623 624 625', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7009848/?report=classic'],
  ['924a', 'https://publications.iarc.who.int/Book-And-Report-Series/Iarc-Monographs-On-The-Identification-Of-Carcinogenic-Hazards-To-Humans/Some-Chemicals-That-Cause-Tumours-Of-The-Kidney-Or-Urinary-Bladder-In-Rodents-And-Some-Other-Substances-1999'],
  ['950', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12041894/?report=classic'],
  ['951', 'https://www.iarc.who.int/news-events/aspartame-hazard-and-risk-assessment-results-released', 'https://www.efsa.europa.eu/en/topics/topic/aspartame'],
  ['952', 'https://www.fao.org/food/food-safety-quality/scientific-advice/jecfa/jecfa-additives/detail/en/c/297/'],
  ['954', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC11565076/?report=classic'],
  ['955', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12911467/?report=classic'],
  ['956', 'https://www.fao.org/food/food-safety-quality/scientific-advice/jecfa/jecfa-additives/details-simple/en/?ins_id=956'],
]
const referencesByCode = new Map(references.flatMap(([codes, ...urls]) => codes.split(' ').map(code => [code, urls] as const)))

function functionDescription(number: number, risk: RiskTier): string {
  if (nns.has(number)) return 'A high-intensity sweetener used to add sweetness with little contribution to sugars.'
  if (number <= 180) return 'A color added to change or standardize a food’s appearance.'
  if (number >= 220 && number <= 228) return 'A preservative that can trigger reactions in people sensitive to sulfites.'
  if (number <= 252) return 'A preservative used to limit spoilage; sensitivities and permitted uses vary by compound.'
  if (number >= 300 && number <= 321) return 'An antioxidant used to slow oxidation and protect flavor or color.'
  if (number >= 400 && number < 500) return 'A texture ingredient used to thicken, stabilize or blend a food.'
  if (number >= 500 && number < 600) return 'A processing ingredient used for functions such as controlling acidity, texture or clumping.'
  if (number >= 620 && number <= 635) return 'A flavor enhancer used to strengthen savory taste.'
  if (number >= 953 && number <= 968 && risk === 'none') return 'A bulk sweetener; large amounts of some sugar alcohols can cause digestive discomfort.'
  if (number >= 1400) return 'A modified starch used to stabilize or thicken food.'
  return 'An ingredient added for a technological purpose in food; authorized uses vary by jurisdiction.'
}

const catalogue = `100|Curcumin
101|Riboflavins|riboflavin
102|Tartrazine|yellow 5;yellow no 5;fd c yellow 5
104|Quinoline Yellow
110|Sunset Yellow FCF|yellow 6;yellow no 6;fd c yellow 6
120|Carmine|cochineal;carmines;carminic acid
122|Azorubine|carmoisine
123|Amaranth|red 2
124|Ponceau 4R
127|Erythrosine|red 3;red no 3
129|Allura Red AC|red 40;red no 40;fd c red 40
131|Patent Blue V
132|Indigotine|indigo carmine;blue 2;blue no 2
133|Brilliant Blue FCF|blue 1;blue no 1
140|Chlorophylls|chlorophyll
141|Copper chlorophyllins|copper complexes of chlorophylls;sodium copper chlorophyllin
150a|Plain caramel|caramel color;caramel colour
150b|Caustic sulfite caramel
150c|Ammonia caramel
150d|Sulfite ammonia caramel
151|Brilliant Black BN
153|Vegetable carbon
155|Brown HT
160a|Carotenes|beta carotene
160b|Annatto|bixin;norbixin
160c|Paprika extract|capsanthin;capsorubin
160d|Lycopene
160e|Beta-apo-8′-carotenal
161b|Lutein
162|Beetroot red|betanin
163|Anthocyanins
170|Calcium carbonate
171|Titanium dioxide
172|Iron oxides|iron hydroxides
173|Aluminium|aluminum
174|Silver
175|Gold
180|Litholrubine BK
200|Sorbic acid
202|Potassium sorbate
203|Calcium sorbate
210|Benzoic acid
211|Sodium benzoate
212|Potassium benzoate
213|Calcium benzoate
214|Ethyl parahydroxybenzoate|ethylparaben
215|Sodium ethyl parahydroxybenzoate
218|Methyl parahydroxybenzoate|methylparaben
219|Sodium methyl parahydroxybenzoate
220|Sulfur dioxide|sulphur dioxide
221|Sodium sulfite|sodium sulphite
222|Sodium bisulfite|sodium hydrogen sulfite
223|Sodium metabisulfite|sodium metabisulphite
224|Potassium metabisulfite|potassium metabisulphite
226|Calcium sulfite|calcium sulphite
227|Calcium bisulfite|calcium hydrogen sulfite
228|Potassium bisulfite|potassium hydrogen sulfite
234|Nisin
235|Natamycin|pimaricin
239|Hexamethylenetetramine|hexamine
242|Dimethyl dicarbonate|DMDC
249|Potassium nitrite
250|Sodium nitrite
251|Sodium nitrate
252|Potassium nitrate|saltpeter
260|Acetic acid
261|Potassium acetate
262|Sodium acetate|sodium diacetate
263|Calcium acetate
270|Lactic acid
280|Propionic acid
281|Sodium propionate
282|Calcium propionate
283|Potassium propionate
290|Carbon dioxide
296|Malic acid
297|Fumaric acid
300|Ascorbic acid|vitamin c
301|Sodium ascorbate
302|Calcium ascorbate
304|Ascorbyl palmitate|ascorbyl stearate
306|Tocopherol-rich extract|mixed tocopherols
307|Alpha-tocopherol
308|Gamma-tocopherol
309|Delta-tocopherol
310|Propyl gallate
315|Erythorbic acid|isoascorbic acid
316|Sodium erythorbate|sodium isoascorbate
319|Tertiary butylhydroquinone|TBHQ
320|Butylated hydroxyanisole|BHA
321|Butylated hydroxytoluene|BHT
322|Lecithins|lecithin;soy lecithin;sunflower lecithin
325|Sodium lactate
326|Potassium lactate
327|Calcium lactate
330|Citric acid
331|Sodium citrates|sodium citrate;trisodium citrate
332|Potassium citrates|potassium citrate
333|Calcium citrates|calcium citrate
334|Tartaric acid
335|Sodium tartrates|sodium tartrate
336|Potassium tartrates|potassium tartrate;cream of tartar
337|Sodium potassium tartrate
338|Phosphoric acid
339|Sodium phosphates|sodium phosphate;disodium phosphate;trisodium phosphate
340|Potassium phosphates|potassium phosphate;dipotassium phosphate
341|Calcium phosphates|calcium phosphate;monocalcium phosphate;dicalcium phosphate;tricalcium phosphate
343|Magnesium phosphates|magnesium phosphate
350|Sodium malates|sodium malate
351|Potassium malate
352|Calcium malates|calcium malate
355|Adipic acid
356|Sodium adipate
357|Potassium adipate
363|Succinic acid
385|Calcium disodium EDTA|calcium disodium edetate
392|Rosemary extracts|rosemary extract
400|Alginic acid
401|Sodium alginate
402|Potassium alginate
403|Ammonium alginate
404|Calcium alginate
405|Propylene glycol alginate
406|Agar|agar agar
407|Carrageenan
407a|Processed eucheuma seaweed
410|Locust bean gum|carob bean gum
412|Guar gum
413|Tragacanth gum|gum tragacanth
414|Gum arabic|acacia gum;gum acacia
415|Xanthan gum
416|Karaya gum
417|Tara gum
418|Gellan gum
420|Sorbitol|sorbitol syrup
421|Mannitol
422|Glycerol|glycerin;glycerine
425|Konjac|konjac gum;konjac glucomannan
426|Soybean hemicellulose
427|Cassia gum
431|Polyoxyethylene (40) stearate
432|Polysorbate 20
433|Polysorbate 80
434|Polysorbate 40
435|Polysorbate 60
436|Polysorbate 65
440|Pectins|pectin
450|Diphosphates|sodium acid pyrophosphate
451|Triphosphates|sodium tripolyphosphate
452|Polyphosphates|sodium hexametaphosphate
460|Cellulose|microcrystalline cellulose;powdered cellulose
461|Methylcellulose
463|Hydroxypropyl cellulose
464|Hydroxypropyl methylcellulose|HPMC
465|Ethyl methyl cellulose
466|Carboxymethyl cellulose|cellulose gum;sodium carboxymethylcellulose
468|Cross-linked sodium carboxymethyl cellulose
469|Enzymatically hydrolyzed carboxymethyl cellulose
470a|Sodium potassium and calcium salts of fatty acids|sodium stearate
470b|Magnesium salts of fatty acids|magnesium stearate
471|Mono- and diglycerides of fatty acids|mono and diglycerides
472a|Acetic acid esters of mono- and diglycerides
472b|Lactic acid esters of mono- and diglycerides
472c|Citric acid esters of mono- and diglycerides
472e|Diacetyl tartaric acid esters of mono- and diglycerides|DATEM
473|Sucrose esters of fatty acids
475|Polyglycerol esters of fatty acids
476|Polyglycerol polyricinoleate|PGPR
477|Propylene glycol esters of fatty acids
481|Sodium stearoyl lactylate
482|Calcium stearoyl lactylate
491|Sorbitan monostearate
492|Sorbitan tristearate
495|Sorbitan monopalmitate
500|Sodium carbonates|sodium bicarbonate;baking soda;sodium carbonate
501|Potassium carbonates|potassium bicarbonate;potassium carbonate
503|Ammonium carbonates|ammonium bicarbonate
504|Magnesium carbonates|magnesium carbonate
507|Hydrochloric acid
508|Potassium chloride
509|Calcium chloride
511|Magnesium chloride
513|Sulfuric acid|sulphuric acid
514|Sodium sulfates|sodium sulfate
515|Potassium sulfates|potassium sulfate
516|Calcium sulfate
524|Sodium hydroxide
525|Potassium hydroxide
526|Calcium hydroxide
527|Ammonium hydroxide
528|Magnesium hydroxide
529|Calcium oxide
530|Magnesium oxide
551|Silicon dioxide
552|Calcium silicate
553b|Talc
570|Fatty acids|stearic acid
575|Glucono-delta-lactone|gluconolactone
576|Sodium gluconate
577|Potassium gluconate
578|Calcium gluconate
620|Glutamic acid
621|Monosodium glutamate|MSG
622|Monopotassium glutamate
623|Calcium diglutamate
624|Monoammonium glutamate
625|Magnesium diglutamate
626|Guanylic acid
627|Disodium guanylate
630|Inosinic acid
631|Disodium inosinate
635|Disodium ribonucleotides|disodium 5 ribonucleotides
900|Dimethyl polysiloxane|dimethylpolysiloxane
901|Beeswax
902|Candelilla wax
903|Carnauba wax
904|Shellac|confectioners glaze
920|L-cysteine|l cysteine;cysteine
924a|Potassium bromate
938|Argon
939|Helium
941|Nitrogen
942|Nitrous oxide
948|Oxygen
950|Acesulfame potassium|acesulfame k;ace k
951|Aspartame
952|Cyclamates|cyclamate;sodium cyclamate;calcium cyclamate
953|Isomalt
954|Saccharins|saccharin;sodium saccharin
955|Sucralose
956|Alitame
957|Thaumatin
959|Neohesperidin DC|neohesperidin dihydrochalcone
960|Steviol glycosides|stevia extract;stevia leaf extract;reb a;rebaudioside a
960a|Steviol glycosides from stevia
960b|Steviol glycosides from fermentation
960c|Enzymatically produced steviol glycosides
960d|Glucosylated steviol glycosides
961|Neotame
962|Salt of aspartame and acesulfame|aspartame acesulfame salt
964|Polyglycitol syrup
965|Maltitols|maltitol;maltitol syrup
966|Lactitol
967|Xylitol
968|Erythritol
969|Advantame
1103|Invertase
1105|Lysozyme
1200|Polydextrose
1201|Polyvinylpyrrolidone
1404|Oxidized starch
1410|Monostarch phosphate
1412|Distarch phosphate
1413|Phosphated distarch phosphate
1414|Acetylated distarch phosphate
1420|Acetylated starch|starch acetate
1422|Acetylated distarch adipate
1440|Hydroxypropyl starch
1442|Hydroxypropyl distarch phosphate
1450|Starch sodium octenyl succinate
1451|Acetylated oxidized starch`

export const additiveDataset: readonly AdditiveDefinition[] = [
  ...catalogue.split('\n').map(line => {
    const [code, name, aliases = ''] = line.split('|')
    const number = Number.parseInt(code)
    const [risk, explanation] = notes[code] ?? [
      high.has(number) ? 'high' : moderate.has(number) ? 'moderate' : limited.has(number) ? 'limited' : 'none',
      undefined,
    ] as const
    return {
      id: `e${code}`, name, aliases: aliases ? aliases.split(';') : [], risk,
      explanation: explanation ?? functionDescription(number, risk),
      citations: [`${additiveTaxonomy}#:~:text=${encodeURIComponent(`en: E${code}`)}`, ...(referencesByCode.get(code) ?? [])],
      nonNutritiveSweetener: nns.has(number),
    }
  }),
  {
    id: 'hfcs', name: 'High-fructose corn syrup', aliases: ['HFCS', 'glucose-fructose syrup'],
    risk: 'none', explanation: 'An added sugar, not a non-nutritive sweetener. Its sugar content is already counted in the nutritional calculation.',
    citations: ['https://www.fda.gov/food/food-additives-petitions/high-fructose-corn-syrup-questions-and-answers'],
  },
]
