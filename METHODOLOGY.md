# Methodology and interface

Open Calculation Intelligence v0.7  
Edward Trubin · DOBERMAN X

## Input, output and comparison

Run Node.js 20 or later. Inputs are supplied locally as a JSON object or a two-object comparison array. The electricity tool accepts a profile and observations. See [schema.json](schema.json) and [output-schema.json](output-schema.json) for the typed contracts and [tests.cjs](tests.cjs) for independently specified expected results. Each calculator uses explicit currency, period, tax and scope. Tax values are `excluding-all`, `excluding-recoverable` and `including-all`. No automatic FX, inflation, extrapolation or time assumptions. The runtime validates the documented schema subset and additional semantic constraints; generic JSON Schema conformance is outside this contract.

JSON preserves finite numeric outputs, null unavailable values and structured comparison states. CSV flattens the result to path/value rows, escapes untrusted spreadsheet text and represents null as an empty quoted field. A malformed input yields a structured error containing code, JSON-style path and message, with nonzero exit. Extra fields and mode-incompatible fields are rejected. Only the supplied inputs and defined calculations are evaluated.

## Power and PUE

The calculation supports three modes.

- IT energy (MWh) = average IT power (MW) × modeled hours × load fraction. Facility energy = IT energy × PUE. Purchased electricity = facility energy × purchased fraction.
- Average purchased power (MW) × modeled hours = purchased electricity (MWh).
- Direct purchased electricity (MWh) uses the supplied quantity.

Only IT mode determines the facility and IT energy. Annual electricity cost = purchased MWh × currency/MWh. A rate entered per kWh is multiplied by 1,000. Manual rates may be negative. Purchased share and load fractions are between zero and one; PUE is at least one. Hours are bounded by the stated calendar year, 8,760 or 8,784.

An optional user-supplied historical non-household Eurostat IE benchmark uses a full-year purchased volume from 20,000 to under 70,000 MWh. Confirm annual applicability and supply the matching country, tax and currency, exact rate, observation half-year, status, source, capture ID and retrieval date. The benchmark period and modeled year are distinct. Invalid or incompatible inputs refuse the CLI calculation. National end-user historical prices are distinct from wholesale prices and negotiated site tariffs; there is no embedded benchmark dataset or automated lookup.

Primary source: [EU 2024/1364 Annex III](https://eur-lex.europa.eu/eli/reg_del/2024/1364/oj) and [Eurostat electricity price metadata](https://ec.europa.eu/eurostat/cache/metadata/en/nrg_prc_e_sims.htm).

## Electricity price profiles

User observations specify customer class, consumption band, tax, currency, half-year, country, normalized status, price per kWh and source. Household profiles use DA–DE, non-household profiles use IA–IG, and ALL is available for either customer class. Every observation is validated before selection. Duplicate observation identities are rejected; unsupported extra or raw statistical flag fields are rejected. Convert raw source statuses explicitly to the documented normalized status enum before supplying data. Retain the source dataset independently for full provenance.

The selected profile is exact. Rankings use descending numeric eligible observations within the supplied snapshot, with sequential rank and explicit prior status. A provisional observation retains its status. Breaks, rounded-zero, missing, confidential and other unavailable states are excluded from ranking. No missing price is inferred, and negative statistical prices are outside the snapshot contract. The sequence reflects only supplied rows, so a partial snapshot is not a full-country ranking.

Year-over-year change (%) = 100 × (current / prior same semester − 1). The calculation withholds change when the current or prior value is unavailable, the prior value is zero or an explicit reported series break lies between the same-semester observations. The prior period/status, available prior price and reason are returned. The normalized input cannot represent every raw multi-flag combination. All prices are expressed per kWh; multiply by 1,000 for price per MWh.

Sources: [Eurostat electricity price metadata](https://ec.europa.eu/eurostat/cache/metadata/en/nrg_prc_e_sims.htm) and [Electricity price statistics](https://ec.europa.eu/eurostat/statistics-explained/index.php?title=Electricity_price_statistics).

## Annual OPEX

Annual OPEX equals the electricity cost plus separately priced non-electric cooling, water and wastewater, maintenance, staffing, network and other operating expenses. Electric cooling within purchased MWh is already included. Water is a separate annual quote; a user may derive volume using IT MWh × WUE (m³/MWh) and applicable tariffs. Additional electricity charges outside the volumetric rate require explicit exclusion-from-rate confirmation and a reference. They are added once.

The includedIn ledger identifies bundled rows with zero separate cost and a separately priced category; chains and cycles are refused. A null category is incomplete and is distinct from explicit zero. Confirm coverage, shared tax basis and no double counting. Known subtotal is available, while a false confirmation or incomplete costs yields null complete total and comparison. Missing confirmation is invalid input. The modeled calendar year matches the electricity calculation. CAPEX, depreciation, financing and one-time installation charges fall outside recurring operating expense scope. The CLI relies on user-entered expense amounts and scope confirmation rather than verifying each underlying invoice.

Source: [EU 2024/1364 Annex III](https://eur-lex.europa.eu/eli/reg_del/2024/1364/oj).

## CAPEX per MW

CAPEX ratio = user-supplied project cost / positive active-power capacity (MW). Capacity entered in kW is divided by 1,000; MVA is unsupported. IT, facility design, requested grid, access-permitted grid, contracted grid and energized grid capacity are distinct denominators.

Currency, tax, scope, reporting period, price year, estimate status, denominator, IT subtype, phase, ownership identity/share, construction type, maturity and technical standard must match for comparison. The amount is stated for the full selected project scope; ownership share is a comparison dimension. Rated IT, installed IT and explicitly defined design-critical IT may compare on the same basis. Planned or otherwise ambiguous IT subtype produces a labelled ratio only. Unknown, unverified or unspecified phase/ownership/technical standard labels withhold comparison. Native currency basis is required for comparison, and no currency conversion is provided. An announcement or unknown price year may yield a ratio but cannot establish a comparable project-cost delta. Cost evidence is a user-supplied source rather than a full underlying project ledger.

Reference: [EU 2024/1364](https://eur-lex.europa.eu/eli/reg_del/2024/1364/oj) for data centre reporting terminology. The explicit cost and comparable-scope convention is part of this calculator's method.

## GPU cost and workload evidence

### Quote horizon and billing

The horizon is a whole-month period, default one. Requests, active and billed hours, billed tokens, precomputed whole-system kWh and recurring expenses are monthly. Setup is per unit once, operations per unit per month, and fixed cost is a single horizon-wide amount. For a modeled workload, replicas = ceiling(monthly requests / demonstrated requests per replica). Explicit replica quotes are distinct from modeled workload input. Monthly planned and measured service hours cannot exceed 744; physical hours and billed commitments are separate.

- **Ownership:** straight-line allocated capital = replicas × (purchase − residual) / useful life × horizon. Whole-system electricity can use supplied kWh per replica-month or active W × active hours plus idle W × remaining powered hours, divided by 1,000. Multiply by rate, replicas and horizon. Include setup, recurring operating and variable expenses in cost; cash outlay includes original purchase and operating costs before realized sale. A horizon exceeding stated useful life is refused. No financing or replacement schedule.
- **Physical rental:** per-replica periodic quote or hourly billing. The latter uses stated billable hours or rounded minimum/increment policy. Positive billable duration incurs at least one increment; exact floating-point boundaries retain the intended increment count.
- **Cloud:** VM and dedicated managed inference have distinct labels; hourly rate applies to quoted billable hours per replica per month, or the specified minimum/increment calculation.
- **Token API:** one endpoint; billed input and output tokens including retries are priced per million. For inclusive accounting supply total output tokens; for separate reasoning supply visible and separate reasoning counts, mutually exclusive with inclusive output. Total output is their sum, with reasoning counted once. Positive total billed tokens are required. Setup and monthly operating costs apply once per unit according to the horizon.

The API declares logical demand covered by billed usage and billing semantics: `all-requests-metered` or `discounted-or-exempt`. An all-requests-metered quote with total billed tokens covering at least the logical request count and exactly matched token demand is required for comparison. Discounted/exempt or insufficient token coverage may retain a quote cost with no ranking; tokens are never inferred from an assumed usage distribution. Rental, ownership, cloud and API quote-only paths can estimate stated costs without workload comparison. Varying rates or dedicated commitments require a separately scoped quote.

### Comparable workload

An eligible scenario requires a dated quote with source, provider, SKU, region and configuration, and a documented dated measurement report with matching task, model revision, quality and traffic protocols, service region, time window, retry policy and quoted provider/SKU/configuration. It requires accepted logical successes within SLO divided by measured logical attempts, a measured quality score, p95 TTFT and TPOT, sustainable request rate, measured peak, covered hours, reported replica step, and API endpoint limits. One quoted API endpoint requires exactly one measured endpoint. Measured sustained rate cannot exceed measured peak or claim more measured requests than it supports over the recorded duration. Planned hours × sustainable rate × 3,600 must cover monthly demand. No sustainable rate is inferred from peak alone.

The projected accepted successes equal logical requests × accepted success fraction × horizon. Cost per projected success divides total horizon cost by that count. Compare only two eligible scenarios on matching currency, tax, scope, period, horizon, monthly planned hours and demand, and workload identifiers and thresholds. If evidence is insufficient, the cost remains available but comparison is null with a categorical reason. Quote-only results, different workload bases, unsupported capacities and unmet service thresholds receive no ranking. Results are scenarios from user-provided evidence, without independent platform validation or market ranking.

Sources: [vLLM benchmark definitions](https://docs.vllm.ai/en/stable/benchmarking/cli/), [Scaleway instance billing](https://www.scaleway.com/en/docs/instances/reference-content/understanding-instance-pricing/) and [model as a service](https://www.scaleway.com/en/model-as-a-service/). No provider tariffs or measured workloads are bundled.

## Public references and interface limits

- [Power cost and PUE](https://dobermanx.com/tools/power-cost-pue) and [electricity cost](https://dobermanx.com/knowledge-base/electricity-cost).
- [Electricity prices](https://dobermanx.com/tools/electricity-prices).
- [Data centre OPEX](https://dobermanx.com/tools/data-centre-opex) and [cost ledger](https://dobermanx.com/knowledge-base/data-centre-opex-cost-ledger).
- [CAPEX per MW](https://dobermanx.com/tools/capex-per-mw) and [CAPEX guide](https://dobermanx.com/knowledge-base/capex-per-mw).
- [GPU TCO](https://dobermanx.com/tools/gpu-tco) and [cost per successful request](https://dobermanx.com/knowledge-base/gpu-inference-cost-per-successful-request).

Selected numeric worked examples were checked against corresponding public calculators. The CLI provides explicit user input contracts and its own deterministic JSON and spreadsheet-safe CSV, covering the calculations described here. Full website UX, live data selection, raw source flag combinations, richer project and source-evidence ledgers, PDF/XLSX presentation reports and exhaustive behavioral parity are outside the current offline interface. The original source links are references; their data, assets, brand marks and website implementations are outside the scoped distribution.

Original authorized methodology © 2026 Edward Trubin. Rights: [LICENSE.md](LICENSE.md).
