---
name: data-centre-economics
description: Calculate explicitly scoped energy, electricity profiles, annual OPEX, CAPEX per MW and GPU inference quote scenarios from user JSON.
---

Use the local CLI with Node.js 20+. Read README and METHODOLOGY.md. Run node --test tests.cjs. Select an example using node -e "console.log(JSON.stringify(require('./examples.json').power))" and save to a temporary input.json outside the distribution tree. Then run node cli.cjs power input.json json or node cli.cjs power input.json csv. The supported tool names are power, electricity, opex, capex and gpu. Use a user-supplied snapshot for electricity; no network calls. Report unit, period, currency, tax, scope, explicit assumptions and result limitations. Do not rank missing, incompatible or quote-only observations. GPU evidence is user-provided. Do not publish or grant licenses.
