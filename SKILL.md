---
name: data-centre-economics
description: Run offline data centre cost calculators for electricity prices, power and PUE, annual OPEX, CAPEX per MW, and GPU inference from user-supplied JSON. CLI-first; no live tariffs and no claim of native Codex compatibility.
metadata:
  initiative: "Open Calculation Intelligence"
  publisher: "DOBERMAN X"
  repository: "https://github.com/doberman-x/data-centre-cost-calculators"
  interface: "CLI-first"
---

Use the local CLI with Node.js 20+. Read README and METHODOLOGY.md. Run node --test tests.cjs. Select an example using node -e "console.log(JSON.stringify(require('./examples.json').power))" and save to a temporary input.json outside the distribution tree. Then run node cli.cjs power input.json json or node cli.cjs power input.json csv. The supported tool names are power, electricity, opex, capex and gpu. Use a user-supplied snapshot for electricity; no network calls. Report unit, period, currency, tax, scope, explicit assumptions and result limitations. Do not rank missing, incompatible or quote-only observations. GPU evidence is user-provided. Do not publish or grant licenses.
