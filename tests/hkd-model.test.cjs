const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8').split("$('refresh').onclick")[0];
const context = {
  Date, Intl, JSON, Map, Math, Set,
  localStorage: { getItem: () => null },
  document: { getElementById: () => ({}) },
};
vm.createContext(context);
vm.runInContext(source, context);
vm.runInContext(`data=${fs.readFileSync('data/market.json', 'utf8')}`, context);
// Fix valuation fixtures independently of subsequent daily market refreshes.
vm.runInContext(`data.hk3195=data.hk3195.filter(row=>row.date<='2026-12-08');
  data.hk3195=data.hk3195.filter(row=>row.date!=='2026-12-08');
  data.hk3195.push({date:'2026-12-08',close:11.49});`, context);

const first = vm.runInContext("hkdModel('2026-11-10')", context);
assert.equal(first.shares, 82);
assert.equal(first.cost, 1000);
assert.equal(first.priced, 1);
assert.equal(first.marketValue.toFixed(2), '982.36');
assert.equal(first.cash.toFixed(2), '17.64');

const later = vm.runInContext("hkdModel('2026-11-13')", context);
assert.equal(later.shares, 82);
assert.equal(later.marketValue.toFixed(2), '987.28');
assert.equal(later.value.toFixed(2), '1004.92');

const beforePurchase = vm.runInContext("hkdModel('2026-12-07')", context);
assert.equal(beforePurchase.shares, 82);
assert.equal(beforePurchase.cost, 1000);

const purchased = vm.runInContext("hkdModel('2026-12-08')", context);
assert.equal(purchased.shares, 182);
assert.equal(purchased.cost, 2149);
assert.equal(purchased.orders, 1);
assert.equal(purchased.priced, 1);
assert.equal(purchased.cash.toFixed(2), '17.64');
assert.equal(purchased.marketValue.toFixed(2), '2091.18');
assert.equal(purchased.value.toFixed(2), '2108.82');
assert.equal((purchased.value - purchased.cost).toFixed(2), '-40.18');
const purchaseRate = vm.runInContext("lastAtOrBefore(data.fx,'2026-12-08').HKD", context);
assert.equal(purchased.costRmb - beforePurchase.costRmb, 1149 * purchaseRate);
const purchaseFlows = vm.runInContext("cashflows('2026-12-08').filter(f=>f.date==='2026-12-08')", context);
assert.equal(purchaseFlows.length, 2);
assert.equal(purchaseFlows[1].amount, 1149 * purchaseRate);
const total = vm.runInContext("combined('2026-12-08')", context);
assert.equal(total.cost, total.c.cost + purchased.costRmb);
assert.equal(total.value, total.c.value + purchased.valueRmb);

vm.runInContext("data.hk3195.push({date:'2026-12-10',close:12.34})", context);
const second = vm.runInContext("hkdModel('2026-12-10')", context);
assert.equal(second.shares, 263);
assert.equal(second.cost, 3149);
assert.equal(second.orders, 2);
assert.equal(second.priced, 2);
assert.equal(second.cash.toFixed(2), '18.10');

console.log('HK share and valuation model passed');
