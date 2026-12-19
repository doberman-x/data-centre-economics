const assert = require('node:assert/strict');
function number(value, name, min = 0, max = Number.MAX_SAFE_INTEGER) {
  assert(typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max, name + ' out of range');
  return value;
}
function string(value, name) {
  assert(typeof value === 'string' && value.trim().length > 0, name + ' required');
  return value;
}
function choice(value, values, name) {
  assert(values.includes(value), name + ' unsupported');
  return value;
}
function basis(input) {
  assert(/^[A-Z]{3}$/.test(string(input.currency, 'currency')), 'currency must be ISO-style code');
  choice(input.tax, ['excluding-all','excluding-recoverable','including-all'], 'tax');
  return {currency: input.currency, tax: input.tax, period: string(input.period,'period'), scope: string(input.scope,'scope')};
}
function finite(value) { assert(Number.isFinite(value), 'result overflow'); return value; }
function same(left,right) { return Object.keys(left).every(key => left[key] === right[key]); }
function comparison(left,right,metric) {
  if (!same(left.basis,right.basis) || left[metric] == null || right[metric] == null) return {status:'ineligible',delta:null};
  return {status:'comparable',delta:finite(right[metric]-left[metric])};
}
module.exports={number,string,choice,basis,finite,same,comparison,assert};
