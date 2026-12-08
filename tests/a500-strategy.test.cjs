const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync('app.js', 'utf8').split("$('refresh').onclick")[0];
function createContext() {
  const elements = {};
  const context = { Date, Intl, JSON, Map, Math, Set,
    localStorage: { getItem: () => null },
    document: { getElementById: id => elements[id] ||= { setAttribute() {}, clientWidth: 650 } },
  };
  vm.createContext(context);
  vm.runInContext(source, context);
  return { context, elements, run: expr => vm.runInContext(expr, context) };
}

const { run } = createContext();
for (const [change, rate] of [
  [30,.5],[25,.5],[24,.525],[20,.525],[15,.55],[10,.6],[7.5,.7],[5,.8],[2.5,.9],
  [0,1],[-2.49,1],[-2.5,1.2],[-4.99,1.2],[-5,1.4],[-7.5,1.6],[-10,1.8],
  [-15,1.9],[-20,1.95],[-25,2],[-30,2],
]) assert.equal(run(`deductionRate(${change}/100)`), rate, `${change}% tier`);
assert.equal(run('subscriptionFee("022459",1500)'), 1.50);
assert.equal(run('subscriptionFee("022459",3000)'), 3.00);
assert.equal(run('JSON.stringify(monthlyPlanDates("2026-12-11","2027-03-11",11))'),
  '["2026-12-11","2027-01-11","2027-02-11","2027-03-11"]');

function fixture({ missing = [], dividend = false, holiday = false } = {}) {
  const setup = createContext();
  setup.run(`
    const dates=weekdays('2026-12-10','2027-01-13').filter(d=>${holiday ? "d!=='2027-01-11'" : 'true'});
    data={funds:{'022459':dates.filter(d=>!${JSON.stringify(missing)}.includes(d)).map(date=>({date,nav:1}))},
      benchmarks:{csi300:dates.map(date=>({date,close:1}))},fx:[]};
    const average=1500/1498.5;
    for(const date of ['2027-01-07','2027-01-08']){
      const row=data.funds['022459'].find(p=>p.date===date);if(row)row.nav=average*.95;
    }
    ${dividend ? "data.funds['022459'].find(p=>p.date==='2027-01-11').dividend=.1;" : ''}
  `);
  return setup;
}

const sim = fixture();
const before = sim.run("a500Model('2026-12-10')");
assert.equal(before.cost, 0);
assert.equal(before.orders, 0);
const first = sim.run("a500Model('2026-12-11')");
assert.equal(first.cost, 1500);
assert.equal(first.value, 1500);
assert.equal(first.pending, 1500);
assert.equal(first.priced, 0);
assert.equal(first.transactions[0].rate, 1);
assert.equal(first.transactions[0].due, '2026-12-14');
const confirmed = sim.run("a500Model('2026-12-14')");
assert.equal(confirmed.shares, 1498.5);
assert.equal(confirmed.pending, 0);
assert.equal(confirmed.fees, 1.50);
assert.equal(confirmed.priced, 1);

const second = sim.run("a500Model('2027-01-11')");
assert.equal(second.transactions[1].referenceDate, '2027-01-08');
assert.equal(second.transactions[1].rate, 1.4);
assert.equal(second.transactions[1].amount, 2100);
assert.equal(second.cost, 3600);
assert.equal(second.pending, 2100);
sim.run("data.funds['022459'].find(p=>p.date==='2027-01-11').nav=100");
assert.equal(sim.run("a500Model('2027-01-11').transactions[1].amount"), 2100, 'order NAV cannot affect its deduction rate');
sim.run("data.funds['022459'].find(p=>p.date==='2027-01-11').nav=1");
const secondConfirmed = sim.run("a500Model('2027-01-12')");
assert.equal(secondConfirmed.shares, 3596.4);
assert.equal(secondConfirmed.fees, 3.60);
assert.equal(secondConfirmed.pending, 0);
assert.equal(sim.run("cashflows('2027-01-11').find(f=>f.date==='2027-01-11'&&f.amount===2100).due"), '2027-01-12');

const fallback = fixture({ missing: ['2027-01-08'] });
assert.equal(fallback.run("a500Model('2027-01-11').transactions[1].referenceDate"), '2027-01-07');
const stale = fixture({ missing: ['2027-01-07','2027-01-08'] });
assert.equal(stale.run("a500Model('2027-01-11').transactions[1].status"), 'unknown');
assert.equal(stale.run("a500Model('2027-01-11').cost"), 1500);
const missingFill = fixture({ missing: ['2026-12-11'] });
assert.equal(missingFill.run("a500Model('2027-01-11').transactions[1].status"), 'unknown');

const dividend = fixture({ dividend: true });
assert.equal(dividend.run("a500Model('2027-01-11').transactions[1].status"), 'dividend');
assert.equal(dividend.run("a500Model('2027-01-11').cost"), 1500);
assert.equal(dividend.run("a500Model('2027-01-12').dividends"), 1);
assert.equal(dividend.run("a500Model('2027-01-12').shares"), 1648.35);
assert.equal(dividend.run("a500Model('2027-01-13').dividends"), 1, 'do not apply a dividend twice');
const holiday = fixture({ holiday: true });
assert.equal(holiday.run("a500Model('2027-01-11').orders"), 1);
assert.equal(holiday.run("a500Model('2027-01-12').transactions[1].date"), '2027-01-12');
const weekend = createContext();
weekend.run(`const dates=weekdays('2026-12-10','2027-04-13');data={funds:{'022459':dates.map(date=>({date,nav:1}))},benchmarks:{csi300:dates.map(date=>({date,close:1}))},fx:[]}`);
assert.equal(weekend.run("a500Model('2027-04-11').orders"), 4);
assert.equal(weekend.run("a500Model('2027-04-12').transactions.at(-1).date"), '2027-04-12');
assert.equal(weekend.run("a500Model('2027-04-12').cost"), 7500);

const live = createContext();
live.context.Date = class extends Date { constructor(...args) { super(...(args.length ? args : ['2026-12-08T04:00:00Z'])); } };
live.run(`data=${fs.readFileSync('data/market.json','utf8')}`);
live.run('render()');
assert.match(live.elements.strategyStatus.textContent, /尚未开始/);
assert.match(live.elements.strategyStatus.textContent, /2026-12-11/);
assert.match(live.elements.fundRows.innerHTML, /022459/);
assert.equal(live.run("a500Model('2026-12-08').cost"), 0);
console.log('A500 strategy: tiers, fees, no look-ahead, settlement, cash flows, missing NAV, dividend, holiday and initial display passed');
