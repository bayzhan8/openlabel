# OpenLabel specification
Food only. OpenLabel is an independent web app, not affiliated with Yuka or the official Nutri-Score program. Scores are food comparison estimates, not medical or safety advice.

## Nutri-Score 2023
Reference: [official Q&A, calculation methods](https://www.santepubliquefrance.fr/sites/default/files/rdd/document/FAQ-updatedAlgo-V11.pdf). Use label values per 100 g (or 100 mL for beverages), as sold. Negative points N minus positive points P gives the raw score. Each threshold strictly exceeded adds one point (including repeated thresholds), except the fat ratio where equality counts.

| Component | General thresholds | Beverage override | Fats/oils/nuts/seeds override |
| --- | --- | --- | --- |
| Energy, kJ | 335, 670, 1005, 1340, 1675, 2010, 2345, 2680, 3015, 3350 | 30, 90, 150, 210, 240, 270, 300, 330, 360, 390 | Use saturates × 37 kJ/g: 120, 240, 360, 480, 600, 720, 840, 960, 1080, 1200 |
| Sugars, g | 3.4, 6.8, 10, 14, 17, 20, 24, 27, 31, 34, 37, 41, 44, 48, 51 | 0.5, 2, 3.5, 5, 6, 7, 8, 9, 10, 11 | Same |
| Saturates, g | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10 | Same | Use saturates ÷ total fat × 100 (zero for zero fat and saturates): 10, 16, 22, 28, 34, 40, 46, 52, 58, 64; inclusive |
| Salt, g | 0.2 to 4.0 in increments of 0.2 | Same | Same |
| NNS | None | +4 once if any eligible non-nutritive sweetener is present | None |
| Fiber, g | 3, 4.1, 5.2, 6.3, 7.4 | Same | Same |
| Protein, g | 2.4, 4.8, 7.2, 9.6, 12, 14, 17 | 1.2, 1.5, 1.8, 2.1, 2.4, 2.7, 3 | Same |
| Fruit/vegetable/legume (FVL), % | 40, 60, 80, 80, 80 | 40, 40, 60, 60, 80, 80 | Same; include eligible oils |

General foods exclude protein once N ≥ 11 except cheese; the 2023 official formula removed the earlier FVL exception. Red meat protein points are capped at two before applying exclusion. Fats exclude protein at N ≥ 7. Drinks never exclude protein. Plain water is A regardless of panel, raw 0 by app convention. Infer water only from explicit product metadata, not from zero calories.

NNS uses the EU list described in Q&A Appendix 3: E950, E951, E952, E954, E955, E957, E959, E960 and its variants, E961, E962, E969. Alitame (E956) and sugar alcohols are not counted.

| Category | A | B | C | D | E |
| --- | --- | --- | --- | --- | --- |
| General | ≤0 | 1–2 | 3–10 | 11–18 | ≥19 |
| Fats/oils/nuts/seeds | ≤−6 | −5–2 | 3–10 | 11–18 | ≥19 |
| Beverages | Plain water | ≤2 | 3–6 | 7–9 | ≥10 |

Missing or invalid negative nutrient inputs and protein prevent calculation. Missing fiber and FVL are conservatively counted as zero and flagged. Fat-category products require total fat rather than total energy. Missing beverage ingredient evidence means NNS is not confirmed and must be flagged. Provider classification and ingredient metadata can be incomplete; the score is not an official label.

## OpenLabel score
For General health, use linear interpolation between the raw points and nutrition quality knots below; clamp beyond endpoints. Water quality is 100. Scores higher on this scale are better.
- General: (−17,100), (0,84), (2,76), (10,50), (11,49), (18,30), (55,0).
- Fats: (−17,100), (−6,84), (2,76), (10,50), (11,49), (18,30), (55,0).
- Drinks other than water: (−18,90), (2,76), (6,50), (7,49), (9,30), (54,0).

Default component weights are Nutrition 50 / Processing 20 / Additives 20 / Organic 10, for all goals. Reset restores those weights. Custom finite nonnegative weights are normalized to sum to one; invalid or all-zero settings revert to defaults. Saved three-component weights retain their proportions and receive zero processing weight until the user changes it or resets. Unknown processing drops its weight and renormalizes the remaining weights; if none remain positive, use defaults for available components. Missing additive evidence keeps provisional additive points; it is not evidence of a clean ingredient list. Missing required nutrition still means no total/verdict.

Reported NOVA groups 1, 2, 3, 4 give processing quality 100, 75, 50, 0 respectively. When no reported group exists, use the highest applicable Open Food Facts NOVA-group marker (or equivalent explicit analysis marker), then ingredient/category heuristics if there is no applicable marker: ultra-processing markers such as added flavors, colors, emulsifiers, modified starch, industrial syrups, hydrogenated oils, protein isolates or sweeteners imply group 4; processed meat or a list combining culinary ingredients (salt, sugar, oil) with other foods implies group 3; a list consisting solely of culinary ingredients implies group 2; other ingredient lists default to group 1. All such inferences are labeled estimated; a short ingredient list cannot establish how a food was made. Without NOVA, usable group markers or ingredients, processing is unavailable.

Additives quality = max(0,30 − penalties) ÷ 30 × 100. Sum one penalty per distinct additive: none 0, limited 6, moderate 15, high 30. These are editorial evidence/concern tiers, not exposure estimates or regulatory claims. Organic quality is 100 if a recognized certification is documented, otherwise 0. Round the weighted total to the nearest integer; cap at 49 for Nutri-Score D/E, any high-risk additive, or detected processed meat. Detect processed meat using explicit meat categories or named cured, smoked or preserved products; E249–E252 is evidence only in a meat product. Don't infer processed meat from incidental ingredient names, words such as “champagne,” or an explicitly meat-free product. The cap and its reasons are editorial comparison rules. Excellent ≥75, Good ≥50, Poor ≥25, otherwise Bad.

### Goal-specific nutrition

Save the selected goal locally; General health is the default. Product Detail, Compare, Search and Better Alternatives use the same selected goal. History keeps the score and goal from the time of scanning. Links use the recipient's goal, not the sender's.

For goals other than General health, average the General health nutrition quality with the goal's weighted nutrient quality. Define lower-is-better quality as 100 × (1 − clamp(value ÷ ceiling, 0, 1)), and higher-is-better quality as 100 × clamp(value ÷ target, 0, 1). Amounts are per 100 g or mL; energy uses kcal (kJ ÷ 4.184). Protein density uses g protein per 100 kcal and is unavailable at zero or unknown energy. Exclude absent or invalid goal metrics, rescaling the remaining goal weights. If none are available, use only the general nutrition quality. Thresholds below are editorial comparison scales, not intake or treatment targets.

| Goal | Lower is better (ceiling; weight) | Higher is better (target; weight) |
| --- | --- | --- |
| Weight loss | Energy (400 kcal; 45%), total sugars (25 g; 20%) | Protein density (10 g; 15%), fiber (8 g; 20%) |
| Muscle gain | — | Protein density (10 g; 70%), protein (25 g; 30%) |
| Blood sugar | Total sugars (25 g; 75%) | Fiber (8 g; 25%) |
| Heart health | Salt (2 g; 40%), saturated fat (10 g; 40%) | Fiber (8 g; 20%) |

### Why this score

Show the cap, goal nutrient factors and processing evidence with plain-language explanations. Use distinct evidence labels for [Hall et al.](https://pubmed.ncbi.nlm.nih.gov/31105044/) (Controlled trial: about 500 kcal/day more and short-term weight gain on the tested ultra-processed diet), [Fiolet et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC5811844/) and [Lane et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC10899807/) (Observational: associations across diets or populations, not causal predictions about individual products), and [IARC volume 114](https://publications.iarc.who.int/564) (Expert classification: processed meat Group 1 for carcinogenicity hazard, not a measure of individual risk). Reserve Expert classification for hazard classifications. Link [WHO free sugars guidance](https://www.who.int/publications/i/item/9789241549028) (below 10% of energy) and [WHO sodium guidance](https://www.who.int/publications/i/item/9789241504836) as Public health guideline; total sugars on the product label are not the same as free sugars. Name goal cutoffs as OpenLabel’s own thresholds and WHO guidance as dietary context, not endorsement.

## Barcode and providers
Input is a digit string (surrounding whitespace ignored). Validate the GS1 right-to-left alternating 3/1 check digit for EAN-8, UPC-A, EAN-13, GTIN-14. UPC-E with number system 0 or 1 expands its six compressed digits per GS1 and validates the expanded UPC-A. An eight-digit string that validates as both is EAN-8 by default; scanner format may explicitly select UPC-E. Left-pad to 14 digits for cache identity and cross-provider comparison; query equivalent retail representations, including UPC-A and its leading-zero EAN-13. Do not conflate a nonzero GTIN-14 packaging indicator with the retail item.

Look up custom local product first, then fresh IndexedDB cache (seven-day TTL). On miss use Open Food Facts v2, USDA FoodData Central Branded, Open Products Facts v2, and optionally UPCitemdb Trial, in that order. Stop when adequate required nutrition and ingredients are present; otherwise fill absent fields from later exact GTIN matches. First present value wins, including numeric zero. Keep the ingredient text and additive tags together when switching ingredient sources; keep reported allergen tags even if the text comes from a different provider. Record per-field and per-nutrient provenance. Keep stale results as a fallback when providers are unavailable; do not refresh stale TTL on failure.

UPCitemdb's trial endpoint sends `Access-Control-Allow-Origin: https://www.upcitemdb.com`. The browser never calls it directly. Skip this provider unless the user sets `corsProxyUrl` in Settings, or a caller explicitly injects an endpoint for tests or non-browser use. Send a GET to the configured HTTPS proxy with an `upc` query parameter. The proxy must return the upstream JSON and HTTP status and allow the app's origin via CORS. A skipped provider is not a failure.

Independently time out each request. Keep per-provider errors for transport failures (including offline and CORS), timeouts, unsuccessful HTTP responses other than provider misses, and invalid responses. A provider's normal no-match responses do not count as errors. Return `not_found` only with no product and no provider errors; otherwise a missing product with errors is `partial_outage`. Show the failing providers and a retry above the local form. A found product, including a stale cached fallback, takes precedence over either missing state.

USDA defaults to DEMO_KEY; an optional user key goes only to USDA. Convert real per-serving quantities using the documented serving mass or volume. Do not substitute a text match for an exact GTIN. Name search queries Open Food Facts and USDA Branded Foods in parallel and merges results by canonical GTIN. If the primary Open Food Facts name search fails, query Search-a-licious and normalize its hits with the same GTIN and provenance rules. An empty successful response does not trigger fallback.

For a scored product below 75 with Open Food Facts category tags, query the last, most specific tag first. Try broader tags in reverse order only until four qualifying candidates are found or no tags remain. Exclude the current GTIN and deduplicate candidates by canonical GTIN. Use the current user's exact scoring weights and caps; only show strictly better scores, descending by score delta, at most four products. Each card shows improvement in points and separate Inspect and Compare actions.

## Product presentation
Show the active goal, score, cap, and weighted pillars up front. Scannable Signals summarizes score reasons, exposure, ingredient watch and allergens, additives, and the ingredient list. Each drawer starts closed and opens to show the underlying details and references; active ingredient alerts, nutrition, and better alternatives stay visible without opening a drawer. Ingredient Watch can be disabled without hiding reported allergens. Respect reduced-motion preferences.

## Links and comparison
Product and Aisle Compare links use `?barcode=<gtin>` and `?compare=<a>,<b>` without changing the current pathname. Validate each barcode; a comparison can have one empty slot while another is selected. If neither route contains a valid barcode, open the normal tab view. Opening a view or returning to a tab adds a browser history entry; swapping or editing comparison slots updates the current comparison entry. Browser Back and Forward restore the previous view and URL. A copied link contains barcodes, not local product data or preferences.

Compare two products by starting from a product, a suggested alternative, or History. Each slot can be changed with a barcode, a recent lookup, or live search. Load an uncached pair from a deep link in parallel. The split header shows both scores and the improvement in points. Head-to-head rows show nutrients, additives, and reported organic status; numeric bars share a scale within each row when the amounts can be compared. Exposure and Ingredient Watch counts appear in an initially closed drawer, omitted when both are disabled. For better-value highlights, leave ties, missing data, and different mass/volume bases unmarked; rank additives by lower highest risk tier, then by fewer additives. Scores and ingredient findings are not safety or religious determinations.

## Ingredient evidence
Match known aliases and E-numbers case-insensitively using whole-token boundaries in raw labels and exact normalized structured tags. Recognize Unicode separators, allow common E-number spacing, and deduplicate by canonical ID. The dataset is curated rather than exhaustive; absence of a match is not a safety claim. Cite each E-number's Open Food Facts taxonomy entry and specific scientific or regulatory assessments for major additives. Display any upstream allergen tags independently of user preferences. If any tag's readable name is not present in the ingredient text, flag the text as potentially incomplete.

Ingredient Watch is on by default and can be hidden in Settings. It checks raw ingredient text and upstream additive, ingredient-analysis, and label tags. Show exact raw matches and any matching tags. Distinguish named ingredients from those whose origin or processing depends on the supplier. List reported manufacturer/source labels separately without verifying them. The panel is informational and does not make halal/haram determinations or issue fatwas. Missing text limits the check even when upstream tags are present. No detected matches does not establish that unlisted ingredients are absent.

## Nutrition display and Macro Lens
Default to per 100 g (100 mL for drinks). A positive numeric serving quantity enables per-serving amounts: multiply each quantity by the serving quantity divided by 100; leave percentage values unchanged. Round only for display, to at most two decimal places. Nutrient levels and scores continue to use per-100 values. Settings can change the default display basis.

Macro Lens is on by default and can be hidden in Settings. Calculate protein density as grams of protein per 100 kcal, and estimate the percentage of calories from protein at 4 kcal per gram. With zero or missing calories or missing protein, report these as unavailable. Use “High protein density” at 10 g/100 kcal and “Good protein” at 5 g/100 kcal. Show the reported NOVA group and flag sugar at 15 g/100 g for solids and 7.5 g/100 mL for beverages. These notes do not affect scoring.

## Exposure notes
Exposure Notes are enabled by default. Settings can hide both the Product Detail panel and the informational Packaging, Hyper-palatable and Category guidance rows in Aisle Compare. These rows do not highlight better values or change an OpenLabel score, score cap, or alternative ranking.

Request Open Food Facts `packaging_materials_tags`, `packagings`, and `packaging_tags`. Normalize recognizable materials across all three, deduplicate them, and distinguish metal cans and cartons when the shape or material supports it. Do not infer plastic or glass from a bottle or jar shape alone. Attribute materials to the source; they are not verified, and unrecognized or absent data is unavailable. Cite [EFSA food-contact materials](https://www.efsa.europa.eu/en/topics/topic/food-contact-materials) and [FDA can-lining information](https://www.fda.gov/food/food-packaging-other-substances-come-contact-food-information-consumers/bisphenol-bpa-use-food-contact-application). A material is not a measurement of chemical migration or the composition of a lining.

Use category tags, name, and ingredient text to identify rice and rice products (including infant rice cereal; not licorice, rice vinegar, or rice-derived additives alone), fish (including tuna, swordfish, king mackerel, shark, and tilefish), and dark chocolate or cocoa solids/powder (not cocoa butter or white chocolate alone). Cite [FDA arsenic guidance](https://www.fda.gov/food/environmental-contaminants-food/arsenic-food), [FDA/EPA fish advice](https://www.epa.gov/mercury/guidelines-eating-fish-contain-mercury), and [FDA’s lead in foods page](https://www.fda.gov/food/environmental-contaminants-food/lead-food-and-foodwares), which links to lead and cadmium research on cocoa and chocolate. Every note says it is category-level guidance, not a test of the specific product; no match is not a safety guarantee.

For solid foods, apply the [Fazzino, Rohde & Sullivan (2019) research definition](https://pubmed.ncbi.nlm.nih.gov/31689013/) (DOI `10.1002/oby.22639`):

| Combination | Cutoffs |
| --- | --- |
| Fat + simple sugars | Fat >20% of kcal and total sugars >20% of kcal |
| Fat + sodium | Fat >25% of kcal and sodium ≥0.30% by weight |
| Carbohydrates + sodium | Carbohydrates excluding sugars and fiber >40% of kcal and sodium ≥0.20% by weight |

Use 9 kcal/g for fat, 4 kcal/g for sugars/carbohydrates, and sodium = salt ÷ 2.5. Prefer directly reported carbohydrates excluding fiber (OFF and EU-style OCR); otherwise subtract fiber from total carbohydrates (USDA and US-style OCR). Subtract total sugars in either case. Existing `totalFat` is reused. A verified match is Yes even if another combination is unavailable; No requires all combinations to be computable and none to match. Show Unknown for incomplete data with no match, nonpositive energy, or liquids (including drinks, water, and infant formula), which the paper excluded. Show inputs for each matched combination. This is not an addiction test; food addiction remains an active research question.

## Label-photo OCR
Missing and incomplete product forms accept an image of a nutrition or ingredient label. OCR loads on demand, uses the bundled English Tesseract model in a browser worker, and downscales the longest edge to 1,800 pixels before recognition. No photo or recognized text is sent to a server. The worker is terminated after the job; raw recognition is available for review and is not stored in the local record.

The parser reads US per-serving and explicit per-100 g or per-100 mL labels, including the per-100 column in a dual-column table. Convert kcal to kJ at 4.184 kJ per kcal, sodium to salt at 2.5 times the sodium mass, and serving values to per-100 amounts using a positive metric serving quantity. Without a usable quantity, leave serving-based nutrition amounts for manual entry. Prefer total sugars to added sugars; warn when only added sugars are available. Incompatible mass and volume units are not interchanged. Extract the ingredient list and explicit organic claims for review. The user can edit every filled field before saving. Partial or unreadable photos never block manual entry.

## Form controls
Use `#85837A` for input, select, and textarea borders. It contrasts at 3.80:1 on white and 3.64:1 on paper. Keep structural card and divider borders at `#D8D6CE`.

## Privacy and offline operation
No account, tracking, or application server. Camera and file decoding are local; barcode and search queries go to product providers, which can see request IP addresses. The IBM Plex Mono web font loads from Google Fonts with an offline system fallback. Service worker precaches the app shell. IndexedDB stores products, preferences, bookmarks, and history locally. With no network, only cached and custom product data are available.

The service worker checks for a new shell on launch and when the app becomes visible, including in an installed Home Screen window. A new worker activates after precaching and shows a non-blocking “New version — Reload” bar in open clients. The app never automatically reloads and clears unsaved form state. A first installation does not show the bar; an already-open client from before this feature must first load a version that includes it.
