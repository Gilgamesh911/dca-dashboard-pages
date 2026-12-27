const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function setup(){
  const elements={},context={Date,Intl,JSON,Map,Math,Set,localStorage:{getItem:()=>null},document:{getElementById:id=>elements[id]||=({setAttribute(){},clientWidth:650})}};
  vm.createContext(context);const run=expr=>vm.runInContext(expr,context);
  run(fs.readFileSync('app.js','utf8').split("$('refresh').onclick")[0]);
  run(`data={funds:{},hk3195:[{date:'2026-11-10',close:10},{date:'2026-12-10',close:10},{date:'2027-01-10',close:10}],
    usEtfs:{VOO:[{date:'2027-01-11',close:500},{date:'2027-02-11',close:550}],QQQM:[{date:'2027-01-11',close:200},{date:'2027-02-11',close:220}]},
    fx:weekdays('2026-10-27','2027-03-15').map(date=>({date,HKD:.8,USD:6.4,JPY:1})),benchmarks:{}};`);
  return{elements,context,run};
}
const {run}=setup();
assert.equal(run('US_ETF_PLANS[0].budgetHkd'),1500);
assert.equal(run('US_ETF_PLANS[1].budgetHkd'),400);
assert.equal(run('US_ETF_PLANS[0].start'),'2027-01-11');
assert.equal(run("hkdModel('2027-01-11').orders"),2,'03195 does not place a January order');
assert.equal(run("hkdModel('2027-01-11').shares"),run("hkdModel('2026-12-24').shares"),'pausing is not selling');
assert.equal(run("hkdModel('2027-01-11').cost"),3149,'past contributions retained');
for(const index of [0,1]){
  const before=run(`usEtfModel(US_ETF_PLANS[${index}],'2027-01-08')`);
  assert.equal(before.cost,0);assert.equal(before.shares,0);assert.equal(before.orders,0);
}
const first=run("usEtfPortfolio('2027-01-11')");
assert.equal(first.cost,1900);assert.equal(first.costRmb,1520);
assert.equal(first.models[0].shares,.375,'HKD1500 converts to USD187.50, not USD1500');
assert.equal(first.models[1].shares,.25,'HKD400 converts to USD50');
assert.equal(first.models[0].marketValueUsd,187.5);
assert.equal(first.value,1900);assert.equal(first.valueRmb,1520);
const flows=run("cashflows('2027-01-11').filter(row=>row.date==='2027-01-11')");
assert.equal(flows.filter(row=>row.amount===1200).length,1);
assert.equal(flows.filter(row=>row.amount===320).length,1);
assert.equal(run("cashflows('2027-01-11').filter(row=>row.date==='2027-01-10').length"),0,'old HK monthly flow is stopped');
const total=run("combined('2027-01-11')");
assert.equal(total.cost,total.c.cost+total.h.costRmb+total.u.costRmb);
assert.equal(total.value,total.c.value+total.h.valueRmb+total.u.valueRmb);
assert.equal(run("usEtfPortfolio('2027-02-11').cost"),3800);
assert.equal(run("usEtfPortfolio('2027-02-11').models[0].orders"),2);

const holiday=setup();
holiday.run("data.usEtfs.VOO[0].date='2027-01-12';data.usEtfs.QQQM[0].date='2027-01-12'");
const pending=holiday.run("usEtfPortfolio('2027-01-11')");
assert.equal(pending.cost,1900);assert.equal(pending.value,1900);
assert.equal(pending.models[0].shares,0);assert.equal(pending.models[0].cash,1500);
assert.equal(holiday.run("usEtfPortfolio('2027-01-12').models[0].priced"),1);
assert.equal(holiday.run("usEtfPortfolio('2027-01-12').value"),1900);

const unavailable=setup();
unavailable.run('data.usEtfs={};');
assert.equal(unavailable.run("usEtfPortfolio('2027-01-11').value"),1900);
assert.equal(unavailable.run("usEtfPortfolio('2027-01-11').models[0].priced"),0);
unavailable.run("data.usEtfs.VOO=[{date:'2027-01-11',close:500}];data.fx=[]");
assert.equal(unavailable.run("usEtfPortfolio('2027-01-11').models[0].shares"),0,'missing FX must not create a fill');

const weekend=setup();
weekend.run("data.usEtfs.VOO.push({date:'2027-03-15',close:500});data.usEtfs.QQQM.push({date:'2027-03-15',close:200})");
// Custom plan exercises a Sunday with a 14th-of-month schedule.
assert.equal(weekend.run("usEtfModel({...US_ETF_PLANS[0],start:'2027-03-14',day:14},'2027-03-14').orders"),0);
assert.equal(weekend.run("usEtfModel({...US_ETF_PLANS[0],start:'2027-03-14',day:14},'2027-03-15').orders"),1);

const live=setup();
live.context.Date=class extends Date{constructor(...args){super(...(args.length?args:['2026-12-27T06:00:00Z']))}};
live.run(`data=${fs.readFileSync('data/market.json','utf8')};holdings=${fs.readFileSync('data/holdings.json','utf8')};render()`);
assert.match(live.elements.usEtfRows.innerHTML,/VOO/);assert.match(live.elements.usEtfRows.innerHTML,/QQQM/);
assert.match(live.elements.usEtfRows.innerHTML,/2027-01-11/);
assert.equal((live.elements.usEtfRows.innerHTML.match(/尚未开始/g)||[]).length,2);
assert.match(live.elements.cnyValue.textContent,/2,491.27/);
console.log('US ETF plans: start date, stop legacy orders, HKD budgets, fractional shares, FX, pending holidays, totals and display passed');
