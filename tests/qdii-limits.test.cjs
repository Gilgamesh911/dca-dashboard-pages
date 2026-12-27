const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const elements = {};
const context = {
  Date, Intl, JSON, Map, Math, Set,
  localStorage: { getItem: () => null },
  document: { getElementById: id => elements[id] ||= { setAttribute() {}, clientWidth: 650 } },
};
vm.createContext(context);
const run = expr => vm.runInContext(expr, context);
run(fs.readFileSync('app.js', 'utf8').split("$('refresh').onclick")[0]);
run(`data={funds:{},benchmarks:{},fx:[],hk3195:[]};
  for(const [code] of FUNDS)data.funds[code]=weekdays('2026-12-14','2026-12-28').map(date=>({date,nav:1}));`);

for (const code of ['017641', '019172']) {
  assert.equal(run(`qdiiDailyAmount('${code}','2026-12-17')`), 10);
  assert.equal(run(`qdiiDailyAmount('${code}','2026-12-18')`), 1);
  const before = run(`fundModel('${code}','2026-12-17','2026-12-14')`);
  assert.equal(before.cost, 40);
  const changed = run(`fundModel('${code}','2026-12-18','2026-12-14')`);
  assert.equal(changed.cost, 41);
  assert.equal(changed.pending, 11);
  assert.equal(changed.orders, 5);
  assert.equal(changed.fees.toFixed(2), '0.03');
  const settled = run(`fundModel('${code}','2026-12-22','2026-12-14')`);
  assert.equal(settled.cost, 43);
  assert.equal(settled.pending, 2);
  assert.equal(settled.priced, 5);
  assert.equal(settled.fees.toFixed(2), '0.04');
  assert.equal((settled.value - settled.cost).toFixed(2), '-0.04');
}

for (const code of ['019305', '019173']) {
  assert.equal(run(`qdiiDailyAmount('${code}','2026-12-17')`), 10);
  assert.equal(run(`qdiiDailyAmount('${code}','2026-12-18')`), 0);
  const changed = run(`fundModel('${code}','2026-12-18','2026-12-14')`);
  assert.equal(changed.cost, 40);
  assert.equal(changed.pending, 10);
  assert.equal(changed.orders, 4);
  assert.equal(changed.priced, 3);
  const settled = run(`fundModel('${code}','2026-12-22','2026-12-14')`);
  assert.equal(settled.cost, 40);
  assert.equal(settled.pending, 0);
  assert.equal(settled.orders, 4);
  assert.equal(settled.priced, 4, 'orders from before suspension still settle');
  assert.equal(settled.notDue, 0);
  assert.equal(settled.value, 40);
  run(`data.funds['${code}'].find(row=>row.date==='2026-12-21').nav=1.1`);
  assert.equal(run(`fundModel('${code}','2026-12-22','2026-12-14').value`), 44, 'suspended funds retain their units and still accrue NAV returns');
  run(`data.funds['${code}'].find(row=>row.date==='2026-12-21').dividend=.1`);
  assert.equal(run(`fundModel('${code}','2026-12-22','2026-12-14').dividends`), 1, 'suspension does not disable reinvestment');
}

assert.equal(run("cashflows('2026-12-18').find(row=>row.date==='2026-12-17').amount"), 40);
assert.equal(run("cashflows('2026-12-18').find(row=>row.date==='2026-12-18').amount"), 2);
assert.equal(run("cashflows('2026-12-21').find(row=>row.date==='2026-12-21').amount"), 2);
assert.equal(run("cashflows('2026-12-21').filter(row=>row.date==='2026-12-19'||row.date==='2026-12-20').length"), 0);
assert.equal(run('A500_PLAN.baseAmount'), 1000);
assert.equal(run('HK_MONTHLY_BUDGET'), 1000);

// The six benchmarks use the same reduced contributions as the portfolio.
run(`for(const [key] of BENCH)data.benchmarks[key]=weekdays('2026-10-27','2026-12-28').map(date=>({date,close:100}));
  data.fx=weekdays('2026-10-27','2026-12-28').map(date=>({date,USD:1,HKD:1,JPY:1}));`);
for (const [key, currency] of [['spx','USD'],['ndx','USD'],['hsi','HKD'],['csi300','CNY'],['a500','CNY'],['nikkei','JPY']]) {
  const rows = run(`benchmarkSeries('${key}','${currency}','2026-12-23')`);
  assert.ok(rows.every(row => Math.abs(row.roi) < 1e-9), key);
}

console.log('QDII limit date boundary, fees, settlement, suspension valuation, dividends and benchmark cash flows passed');
