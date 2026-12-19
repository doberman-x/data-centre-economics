# Data Centre Cost Calculators

**Open Calculation Intelligence** is a DOBERMAN X initiative for transparent, reproducible data centre economics.

Use five offline Node.js calculators for electricity prices, annual power cost and PUE, operating expenditure (OPEX), capital expenditure per MW (CAPEX), and GPU inference cost. Enter your own inputs or run the included synthetic examples. Results export as JSON or CSV, with units, scope and comparison limits made explicit. The CLI has no live market data or default tariffs.

![Data Centre Cost Calculators, Open Calculation Intelligence by DOBERMAN X](https://repository-images.githubusercontent.com/1502847704/9632ab5f-c93f-4c05-9d56-c06267a7ad98)

[Download the verified v0.7 release](https://github.com/doberman-x/data-centre-cost-calculators/releases/tag/v0.7) · [European Data Centre Grid Connections](https://github.com/doberman-x/european-data-centre-grid-connections)

Author: Edward Trubin · Publisher: [DOBERMAN X](https://dobermanx.com/)

## What it calculates

| Tool | CLI name |
|---|---|
| Annual electricity cost and power usage effectiveness (PUE) | `power` |
| Electricity price profiles, history, ranking and year-over-year change | `electricity` |
| Annual operating expenditure (OPEX) | `opex` |
| Capital expenditure per MW on a stated capacity basis | `capex` |
| GPU ownership, rental, cloud and API inference cost scenarios | `gpu` |

Calculations use explicit units, periods, currency, tax treatment and scope. Comparable scenarios share the required basis. GPU comparisons additionally require matched user-supplied workload evidence.

## Quick start

Require Node.js 20 or later. No package installation is necessary. Extract the verified release ZIP and run the commands below. If you prefer a Git clone, clone the canonical URL first and run the same tests and CLI commands from the checkout. Skip `node preflight.cjs` in the clone because the archive inventory does not include `.git`.

```sh
git clone https://github.com/doberman-x/data-centre-cost-calculators.git
cd data-centre-cost-calculators
```

```sh
node preflight.cjs
node --test tests.cjs
node -e "require('node:fs').writeFileSync('../power-input.json', JSON.stringify(require('./examples.json').power, null, 2))"
node cli.cjs power ../power-input.json json
node cli.cjs power ../power-input.json csv
```

The example command writes its input outside the distribution folder. Use the same CLI invocation for the other tool names. For an eligible scenario comparison, pass an array of two input objects; the electricity tool instead accepts a profile and observation array. Invalid input returns a structured JSON error on standard error and a nonzero exit code. The integrity preflight checks the exact distribution path inventory and file hashes; run it from an archive extraction with no extra files.

- [Input contract](schema.json) and [output contract](output-schema.json)
- [Synthetic examples](examples.json)
- [Methodology, source references and limits](METHODOLOGY.md)
- [Citation](CITATION.cff)
- [Optional experimental manual agent guidance](SKILL.md). The CLI is the supported interface; native agent integration is unspecified.

## Scope and sources

Inputs are supplied locally. There are no network calls, live market feeds, default electricity/GPU tariffs, bundled Eurostat observations or automatic currency conversion. The output is JSON and flat CSV. Selected worked examples reproduce corresponding public DOBERMAN X numeric results; the CLI has its own schema, inputs, eligibility guards and output format. Website UX, live data selection, full report layout and PDF/XLSX exports are outside the CLI interface. User workload reports, quotes and other inputs are not independently validated.

The methodology links public authority and measurement sources, including [EU Regulation 2024/1364](https://eur-lex.europa.eu/eli/reg_del/2024/1364/oj), [Eurostat electricity price metadata](https://ec.europa.eu/eurostat/cache/metadata/en/nrg_prc_e_sims.htm), [vLLM benchmark definitions](https://docs.vllm.ai/en/stable/benchmarking/cli/) and [Scaleway billing](https://www.scaleway.com/en/docs/instances/reference-content/understanding-instance-pricing/). Public tool references are linked in the methodology.

## Rights

Original authorized materials © 2026 Edward Trubin. The code, tests, schemas and manual Skill guidance use MIT. Original documentation and synthetic examples use CC BY 4.0. See the [exact file-rights table](LICENSE.md) and standard [MIT](LICENSES/MIT.txt) and [CC BY 4.0](LICENSES/CC-BY-4.0.txt) texts. Source links are references to third-party material, outside those grants. Publisher and brand names are attribution, with no trademark or other private IP grant.
