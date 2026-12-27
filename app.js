const FUNDS=[['017641','标普 A'],['019305','标普 C'],['019172','纳指 A'],['019173','纳指 C']];
const QDII_LIMIT_CHANGE={date:'2026-12-18',amounts:{'017641':1,'019305':0,'019172':1,'019173':0}};
const A500_PLAN={code:'022459',name:'易方达 A500 联接 A',start:'2026-12-11',day:11,baseAmount:1000,dividendMode:'reinvest'};
const ALL_FUNDS=[...FUNDS,[A500_PLAN.code,A500_PLAN.name]];
const HK_MONTHLY_BUDGET=1000;
const HK_DCA_PAUSED_FROM='2026-12-27';
const US_ETF_PLANS=[
  {symbol:'VOO',name:'标普 500',start:'2027-01-11',day:11,budgetHkd:1500},
  {symbol:'QQQM',name:'纳指 100',start:'2027-01-11',day:11,budgetHkd:400}
];
const HK_CONFIRMED_SHARES={'2026-11-10':82};
const HK_PURCHASES=[{date:'2026-12-08',shares:100,price:11.49}];
// Alipay A-class discounted subscription rates supplied by the user; annual fund fees are already in NAV.
const FUND_FEES={
 '017641':{subscription:[[500000,.0012],[1000000,.0008],[5000000,.0003],[Infinity,1000]],service:0,management:.005,custody:.0015,redemption:[[7,.015],[365,.005],[730,.0025],[Infinity,0]]},
 '019305':{subscription:[],service:.003,management:.005,custody:.0015,redemption:[[7,.015],[Infinity,0]]},
 '019172':{subscription:[[500000,.0012],[1000000,.0008],[5000000,.0003],[Infinity,1000]],service:0,management:.005,custody:.001,redemption:[[7,.015],[Infinity,0]]},
 '019173':{subscription:[],service:.003,management:.005,custody:.001,redemption:[[7,.015],[Infinity,0]]},
 '022459':{subscription:[[Infinity,.001]]}
};
function subscriptionFee(code,amount){let tier=FUND_FEES[code].subscription.find(([limit])=>amount<limit);if(!tier)return 0;let rate=tier[1];return Math.round((rate>=1?rate:amount-amount/(1+rate))*100)/100}
const BENCH=[['spx','标普500','#5278b9','USD'],['ndx','纳指100','#8d65b8','USD'],['hsi','恒生','#d79b37','HKD'],['csi300','沪深300','#d4686e','CNY'],['a500','中证A500','#b17a45','CNY'],['nikkei','日经225','#648eaa','JPY']];
const $=id=>document.getElementById(id),money=(v,c)=>new Intl.NumberFormat('zh-CN',{style:'currency',currency:c,maximumFractionDigits:2}).format(v),today=()=>new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Shanghai'});
let data=null,holdings=null,quotes={},dimmedSeries=new Set();try{quotes=JSON.parse(localStorage.getItem('dca-market-quotes-v1'))||{}}catch{}
function dateObj(s){return new Date(s+'T12:00:00+08:00')}
function weekdays(start,end){let result=[];for(let d=dateObj(start),last=dateObj(end);d<=last;d.setDate(d.getDate()+1))if(d.getDay()!==0&&d.getDay()!==6)result.push(d.toISOString().slice(0,10));return result}
function previousWorkday(date){let d=dateObj(date);do{d.setDate(d.getDate()-1)}while(d.getDay()===0||d.getDay()===6);return d.toISOString().slice(0,10)}
function nextWorkday(date,n){let d=dateObj(date);while(n){d.setDate(d.getDate()+1);if(d.getDay()!==0&&d.getDay()!==6)n--}return d.toISOString().slice(0,10)}
function months(start,end){let a=dateObj(start),b=dateObj(end),out=[];for(let y=a.getFullYear(),m=a.getMonth();y<b.getFullYear()||y===b.getFullYear()&&m<=b.getMonth();m++){if(m===12){y++;m=0}let d=new Date(y,m,10,12);if(d>=a&&d<=b)out.push(d.toISOString().slice(0,10))}return out}
function firstAtOrAfter(rows,date){let lo=0,hi=rows.length;while(lo<hi){let mid=(lo+hi)>>1;if(rows[mid].date<date)lo=mid+1;else hi=mid}return rows[lo]||null}
function lastAtOrBefore(rows,date){let lo=0,hi=rows.length;while(lo<hi){let mid=(lo+hi)>>1;if(rows[mid].date<=date)lo=mid+1;else hi=mid}return rows[lo-1]||null}
function qdiiDailyAmount(code,date){return date<QDII_LIMIT_CHANGE.date?10:(QDII_LIMIT_CHANGE.amounts[code]??10)}
function qdiiOrders(code,start,end){return weekdays(start,end).map(date=>({date,amount:qdiiDailyAmount(code,date)})).filter(order=>order.amount>0)}
function fundModel(code,end,start='2026-10-27',source=data?.funds){
  const navs=source?.[code]||[],days=weekdays(start,end),orders=qdiiOrders(code,start,end),settles=[];
  let unknown=0,notDue=0;
  for(const order of orders){
    const nav=firstAtOrAfter(navs,order.date),due=nextWorkday(order.date,2);
    if(nav&&due<=end){const fee=subscriptionFee(code,order.amount);settles.push({date:due>nav.date?due:nav.date,units:(order.amount-fee)/nav.nav,fee,amount:order.amount})}
    else if(due>end)notDue++;else unknown++;
  }
  settles.sort((a,b)=>a.date.localeCompare(b.date));
  let shares=0,idx=0,paid=0,cost=0,oi=0,fees=0,dividends=0,lastPublishedProfit=0,series=[];
  for(const d of days){
    const nav=lastAtOrBefore(navs,previousWorkday(d));
    if(nav?.date===previousWorkday(d)&&nav.dividend>0&&shares>0){shares+=shares*nav.dividend/nav.nav;dividends++}
    while(oi<orders.length&&orders[oi].date<=d)cost+=orders[oi++].amount;
    while(idx<settles.length&&settles[idx].date<=d){shares+=settles[idx].units;fees+=settles[idx].fee;paid+=settles[idx].amount;idx++}
    const pending=cost-paid,fresh=nav?.date===previousWorkday(d)&&shares>0;
    let value=shares*(nav?.nav||0)+pending;
    if(fresh)lastPublishedProfit=value-cost;else value=cost+lastPublishedProfit;
    series.push({date:d,cost,value,known:!!nav,fresh});
  }
  const last=series.at(-1)||{cost:0,value:0},nav=navs.at(-1);
  return{...last,nav,priced:idx,orders:orders.length,pending:last.cost-paid,notDue,unknown,fees,dividends,series};
}
function monthlyPlanDates(start,end,day){let [year,month]=start.split('-').map(Number),dates=[];while(true){let date=`${year}-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`;if(date>end)break;if(date>=start)dates.push(date);if(++month===13){year++;month=1}}return dates}
function deductionRate(change){
  // Compare rounded percentage points so an exact boundary is stable after NAV division.
  const p=Math.round(change*100*1e10)/1e10;
  if(p>=25)return .5;if(p>=20)return .525;if(p>=15)return .55;
  if(p>=10)return .6;if(p>=7.5)return .7;if(p>=5)return .8;if(p>=2.5)return .9;
  if(p> -2.5)return 1;if(p> -5)return 1.2;if(p> -7.5)return 1.4;
  if(p> -10)return 1.6;if(p> -15)return 1.8;if(p> -20)return 1.9;
  if(p> -25)return 1.95;return 2;
}
function a500Model(end,start='2026-10-27',source=data?.funds){
  const navs=source?.[A500_PLAN.code]||[],round=v=>Math.round((v+Number.EPSILON)*100)/100;
  const calendar=[...new Set([...navs,...(data?.benchmarks?.csi300||[])].map(p=>p.date))].sort();
  const tradingDay=date=>{const known=calendar.find(d=>d>=date);if(known)return known;return weekdays(date,nextWorkday(date,1))[0]};
  const nextTradingDay=date=>calendar.find(d=>d>date)||nextWorkday(date,1);
  const schedules=monthlyPlanDates(A500_PLAN.start,end,A500_PLAN.day).map(scheduled=>({scheduled,date:tradingDay(scheduled)}));
  let shares=0,cost=0,paid=0,fees=0,dividends=0,oi=0,fi=0,unknown=0,skipped=0,lastDividend='';
  const series=[],settles=[],orders=[];
  for(const d of weekdays(start,end)){
    const previousDays=calendar.filter(date=>date<d).slice(-2);
    const latestDay=previousDays.at(-1)||previousWorkday(d);
    const nav=lastAtOrBefore(navs,latestDay);
    if(nav?.dividend>0&&nav.date!==lastDividend){if(shares>0){shares=round(shares+shares*nav.dividend/nav.nav);dividends++}lastDividend=nav.date}
    while(fi<settles.length&&settles[fi].date<=d){const fill=settles[fi++];shares=round(shares+fill.units);paid+=fill.amount;fees+=fill.fee}
    while(oi<schedules.length&&schedules[oi].date<=d){
      const order=schedules[oi++],price=firstAtOrAfter(navs,order.date);
      if(price?.date===order.date&&price.dividend>0){orders.push({...order,status:'dividend'});skipped++;continue}
      const reference=lastAtOrBefore(navs,latestDay);
      if(cost>paid||shares>0&&(!reference||!previousDays.includes(reference.date))){orders.push({...order,status:'unknown'});unknown++;continue}
      const averageCost=shares?paid/shares:null,rate=averageCost?deductionRate(reference.nav/averageCost-1):1;
      const amount=round(A500_PLAN.baseAmount*rate),fee=subscriptionFee(A500_PLAN.code,amount),due=nextTradingDay(order.date);
      orders.push({...order,amount,rate,averageCost,referenceDate:reference?.date||null,due,status:'estimated'});
      cost+=amount;
      if(price?.date===order.date)settles.push({date:due,amount,fee,units:round((amount-fee)/price.nav)});
    }
    const pending=cost-paid,value=shares*(nav?.nav||0)+pending;
    series.push({date:d,cost,value,pending,shares,fresh:shares===0||nav?.date===latestDay,known:cost===0||!!nav});
  }
  const last=series.at(-1)||{cost:0,value:0,pending:0,shares:0};
  return{...last,series,nav:navs.at(-1),priced:fi,orders:orders.length,pending:last.pending,notDue:orders.filter(o=>o.due>end).length,unknown,fees,dividends,skipped,transactions:orders,started:end>=A500_PLAN.start};
}
function portfolio(end,start='2026-10-27',source=data?.funds){let models=[...FUNDS.map(f=>fundModel(f[0],end,start,source)),a500Model(end,start,source)],byDate=new Map();for(let m of models)for(let p of m.series){let x=byDate.get(p.date)||{date:p.date,cost:0,value:0,known:true,fresh:true};x.cost+=p.cost;x.value+=p.value;x.known&&=p.known;x.fresh&&=p.fresh;byDate.set(p.date,x)}let series=[...byDate.values()].map(x=>({...x,roi:x.cost?100*(x.value/x.cost-1):0,profit:x.value-x.cost}));return{models,series,cost:models.reduce((a,m)=>a+m.cost,0),value:models.reduce((a,m)=>a+m.value,0),pending:models.reduce((a,m)=>a+m.pending,0),notDue:models.reduce((a,m)=>a+m.notDue,0),unknown:models.reduce((a,m)=>a+m.unknown,0),dividends:models.reduce((a,m)=>a+m.dividends,0)}}
function hkdModel(end,start='2026-10-27',hkStart='2026-11-10'){
  const prices=data?.hk3195||[],fx=data?.fx||[],orders=months(hkStart,end).filter(date=>date<HK_DCA_PAUSED_FROM);
  const purchases=HK_PURCHASES.filter(p=>p.date>=start&&p.date>=hkStart&&p.date<=end);
  const fills=orders.map(order=>{
    const price=firstAtOrAfter(prices,order);
    if(!price)return null;
    const shares=HK_CONFIRMED_SHARES[order]??Math.floor(HK_MONTHLY_BUDGET/price.close);
    return{date:price.date,shares,spend:shares*price.close};
  }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
  const series=[];
  let shares=0,cash=0,cost=0,costRmb=0,priced=0,oi=0,fi=0,pi=0;
  for(const d of weekdays(start,end)){
    while(oi<orders.length&&orders[oi]<=d){
      cost+=HK_MONTHLY_BUDGET;
      cash+=HK_MONTHLY_BUDGET;
      costRmb+=HK_MONTHLY_BUDGET*(lastAtOrBefore(fx,orders[oi])?.HKD||0);
      oi++;
    }
    while(fi<fills.length&&fills[fi].date<=d){
      shares+=fills[fi].shares;
      cash-=fills[fi].spend;
      priced++;
      fi++;
    }
    while(pi<purchases.length&&purchases[pi].date<=d){
      const purchase=purchases[pi++],amount=purchase.shares*purchase.price;
      shares+=purchase.shares;
      cost+=amount;
      costRmb+=amount*(lastAtOrBefore(fx,purchase.date)?.HKD||0);
    }
    const historical=lastAtOrBefore(prices,d);
    const live=d===today()&&quotes.hk3195?.date===d?quotes.hk3195.price:null;
    const close=live??historical?.close??0;
    const marketValue=shares*close;
    const value=marketValue+cash;
    const rate=lastAtOrBefore(fx,d)?.HKD||0;
    series.push({date:d,cost,value,costRmb,valueRmb:value*rate,shares,cash,marketValue,fresh:oi===0||live!==null||historical?.date===d});
  }
  const last=series.at(-1)||{cost:0,value:0,costRmb:0,valueRmb:0,shares:0,cash:0,marketValue:0};
  return{...last,series,priced,orders:orders.length};
}
function usEtfOrders(plan,end){
  return monthlyPlanDates(plan.start,end,plan.day).map(scheduled=>({scheduled,date:weekdays(scheduled,nextWorkday(scheduled,1))[0],amount:plan.budgetHkd})).filter(order=>order.date<=end);
}
function usEtfModel(plan,end,start='2026-10-27'){
  const prices=data?.usEtfs?.[plan.symbol]||[],fx=data?.fx||[],orders=usEtfOrders(plan,end);
  const fills=orders.map(order=>{
    const price=firstAtOrAfter(prices,order.date);
    const rate=price&&lastAtOrBefore(fx,price.date);
    if(!price||!(price.close>0)||!(rate?.HKD>0)||!(rate?.USD>0))return null;
    const unitHkd=price.close*rate.USD/rate.HKD;
    const shares=Math.floor(order.amount/unitHkd*1e6)/1e6;
    return{date:price.date,shares,spend:shares*unitHkd};
  }).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
  let shares=0,cash=0,cost=0,costRmb=0,oi=0,fi=0;
  const series=[];
  for(const date of weekdays(start,end)){
    while(oi<orders.length&&orders[oi].date<=date){const order=orders[oi++];cost+=order.amount;cash+=order.amount;costRmb+=order.amount*(lastAtOrBefore(fx,order.date)?.HKD||0)}
    while(fi<fills.length&&fills[fi].date<=date){shares+=fills[fi].shares;cash-=fills[fi].spend;fi++}
    const price=lastAtOrBefore(prices,date),rate=lastAtOrBefore(fx,date);
    const marketValueUsd=shares*(price?.close||0),marketValue=rate?.HKD?marketValueUsd*(rate.USD||0)/rate.HKD:0,value=marketValue+cash;
    series.push({date,shares,cash,cost,costRmb,marketValueUsd,marketValue,value,valueRmb:value*(rate?.HKD||0),fresh:shares===0||price?.date===date});
  }
  return{...(series.at(-1)||{shares:0,cash:0,cost:0,costRmb:0,marketValueUsd:0,marketValue:0,value:0,valueRmb:0}),symbol:plan.symbol,series,priced:fi,orders:orders.length,price:lastAtOrBefore(prices,end)};
}
function usEtfPortfolio(end,start='2026-10-27'){
  const models=US_ETF_PLANS.map(plan=>usEtfModel(plan,end,start)),byDate=new Map();
  for(const model of models)for(const row of model.series){const sum=byDate.get(row.date)||{date:row.date,cost:0,value:0,costRmb:0,valueRmb:0,fresh:true};sum.cost+=row.cost;sum.value+=row.value;sum.costRmb+=row.costRmb;sum.valueRmb+=row.valueRmb;sum.fresh&&=row.fresh;byDate.set(row.date,sum)}
  const series=[...byDate.values()];return{...(series.at(-1)||{cost:0,value:0,costRmb:0,valueRmb:0}),models,series};
}
function combined(end,start='2026-10-27',fundSource=data?.funds,hkStart='2026-11-10'){
  const c=portfolio(end,start,fundSource),h=hkdModel(end,start,hkStart),u=usEtfPortfolio(end,start),byH=new Map(h.series.map(row=>[row.date,row])),byU=new Map(u.series.map(row=>[row.date,row]));
  const series=c.series.map(row=>{const hk=byH.get(row.date),us=byU.get(row.date),cost=row.cost+(hk?.costRmb||0)+(us?.costRmb||0),value=row.value+(hk?.valueRmb||0)+(us?.valueRmb||0);return{date:row.date,cost,value,roi:cost?100*(value/cost-1):0,profit:value-cost,fresh:row.fresh&&(hk?.fresh??true)&&(us?.fresh??true)}});
  return{c,h,u,series,cost:series.at(-1)?.cost||0,value:series.at(-1)?.value||0};
}
function cashflows(end){let fx=data?.fx||[],flows=weekdays('2026-10-27',end).map(date=>({date,due:nextWorkday(date,2),amount:FUNDS.reduce((sum,[code])=>sum+qdiiDailyAmount(code,date),0)})).filter(flow=>flow.amount>0);for(let date of months('2026-11-10',end).filter(date=>date<HK_DCA_PAUSED_FROM)){let rate=lastAtOrBefore(fx,date)?.HKD;if(rate)flows.push({date,due:date,amount:1000*rate})}for(let purchase of HK_PURCHASES.filter(p=>p.date<=end)){let rate=lastAtOrBefore(fx,purchase.date)?.HKD;if(rate)flows.push({date:purchase.date,due:purchase.date,amount:purchase.shares*purchase.price*rate})}for(const plan of US_ETF_PLANS)for(const order of usEtfOrders(plan,end)){const rate=lastAtOrBefore(fx,order.date)?.HKD;if(rate)flows.push({date:order.date,due:order.date,amount:order.amount*rate})}for(let order of a500Model(end).transactions)if(order.amount)flows.push({date:order.date,due:order.due,amount:order.amount});return flows.sort((a,b)=>a.date.localeCompare(b.date))}
function benchmarkSeries(key,currency,end){let raw=data?.benchmarks?.[key]||[],fx=data?.fx||[],prices=raw.map(row=>{let rate=currency==='CNY'?1:lastAtOrBefore(fx,row.date)?.[currency];return rate?{date:row.date,value:row.close*rate}:null}).filter(Boolean),flows=cashflows(end),fills=[];for(let flow of flows){let p=firstAtOrAfter(prices,flow.date);if(p)fills.push({date:flow.due>p.date?flow.due:p.date,units:flow.amount/p.value,amount:flow.amount})}fills.sort((a,b)=>a.date.localeCompare(b.date));let series=[],shares=0,cost=0,invested=0,flowIdx=0,fillIdx=0;for(let d of weekdays('2026-10-27',end)){while(flowIdx<flows.length&&flows[flowIdx].date<=d)cost+=flows[flowIdx++].amount;while(fillIdx<fills.length&&fills[fillIdx].date<=d){shares+=fills[fillIdx].units;invested+=fills[fillIdx].amount;fillIdx++}let p=lastAtOrBefore(prices,d),value=shares*(p?.value||0)+(cost-invested);series.push({date:d,roi:cost?100*(value/cost-1):0,fresh:p?.date===d})}return series}
function pct(v){return`${v>=0?'+':''}${v.toFixed(2)}%`}
function drawChart(total){let svg=$('returnsChart'),width=Math.max(320,Math.round(svg.clientWidth||650)),plotEnd=width-80;svg.setAttribute('viewBox',`0 0 ${width} 275`);let end=today(),all=[{name:'我的自选总收益',color:'#158b6f',rows:total.series.map(row=>({...row,fresh:true}))},...BENCH.map(([key,name,color,currency])=>({name,color,rows:benchmarkSeries(key,currency,end)}))],valid=all.flatMap(s=>s.rows.filter(r=>r.fresh).map(r=>r.roi)),lo=Math.min(-0.1,...valid),hi=Math.max(0.1,...valid);if(hi-lo<0.2){lo-=0.1;hi+=0.1}let dates=weekdays('2026-10-27',end),min=dateObj(dates[0]||end).getTime(),max=dateObj(dates.at(-1)||end).getTime(),x=d=>35+(plotEnd-35)*(max===min?0:(dateObj(d).getTime()-min)/(max-min)),y=v=>235-190*(v-lo)/(hi-lo),endpoints=[];let paths=all.map((s,i)=>{let rows=s.rows.filter(r=>r.fresh),last=rows.at(-1);if(last)endpoints.push({name:s.name,color:s.color,index:i,x:x(last.date),y:y(last.roi),roi:last.roi});return rows.length?`<path data-series="${i}" class="series-line" style="opacity:${dimmedSeries.has(i)?.18:1}" d="${rows.map((r,i)=>`${i?'L':'M'}${x(r.date).toFixed(1)},${y(r.roi).toFixed(1)}`).join(' ')}" fill="none" stroke="${s.color}" stroke-width="${s.name==='我的自选总收益'?3:1.8}"/><path data-series="${i}" class="series-hit" d="${rows.map((r,i)=>`${i?'L':'M'}${x(r.date).toFixed(1)},${y(r.roi).toFixed(1)}`).join(' ')}"/>`:''}).join('');endpoints.sort((a,b)=>a.y-b.y);let lastY=35,labels=endpoints.map(p=>{let yy=Math.max(p.y,lastY+14);lastY=yy;return{...p,labelY:yy}});if(labels.length&&labels.at(-1).labelY>232){let shift=labels.at(-1).labelY-232;labels.forEach(p=>p.labelY-=shift)}let tag=labels.map(p=>`<line data-series="${p.index}" x1="${p.x}" y1="${p.y}" x2="${plotEnd+5}" y2="${p.labelY}" stroke="${p.color}" stroke-width=".7" opacity="${dimmedSeries.has(p.index)?.18:1}"/><text data-series="${p.index}" x="${plotEnd+8}" y="${p.labelY+3}" style="fill:${p.color};font-weight:700;opacity:${dimmedSeries.has(p.index)?.18:1}">${pct(p.roi)}</text>`).join('');svg.innerHTML=`<line x1="35" y1="235" x2="${plotEnd}" y2="235"/><line x1="35" y1="45" x2="35" y2="235"/><line x1="35" y1="${y(0)}" x2="${plotEnd}" y2="${y(0)}" stroke-dasharray="4 4"/><text x="3" y="48">${hi.toFixed(1)}%</text><text x="3" y="238">${lo.toFixed(1)}%</text><text x="35" y="260">${dates[0]||end}</text><text x="${width-105}" y="260">${dates.at(-1)||end}</text>${paths}${tag}`;$('legend').innerHTML=all.map((s,i)=>{let last=s.rows.filter(r=>r.fresh).at(-1);return`<button type="button" class="legend-item ${dimmedSeries.has(i)?'muted':''}" data-series="${i}" aria-pressed="${!dimmedSeries.has(i)}"><i class="dot" style="background:${s.color}"></i>${s.name} <b>${last?pct(last.roi):'—'}</b></button>`}).join('')}
function drawHeatmap(total){let end=today(),month=calendarMonth||end.slice(0,7),first=month+'-01',lastDay=new Date(Number(month.slice(0,4)),Number(month.slice(5,7)),0).getDate(),map=new Map(total.series.map(p=>[p.date,p])),profitByDate=new Map(),prev=0;for(let p of total.series){profitByDate.set(p.date,p.profit-prev);prev=p.profit}let cells=['日','一','二','三','四','五','六'].map(x=>`<div class="calweek">${x}</div>`),offset=dateObj(first).getDay();for(let i=0;i<offset;i++)cells.push('<div class="calblank"></div>');let known=0;for(let day=1;day<=lastDay;day++){let d=`${month}-${String(day).padStart(2,'0')}`,p=map.get(d),change=profitByDate.get(d)||0,hasReturn=p?.fresh&&p.cost>0&&d<=end,cls=!hasReturn?'na':change>0?'pos':change<0?'neg':'zero';if(hasReturn)known++;cells.push(`<div class="calday ${cls}" title="${d} · ${hasReturn?`估算当日收益 ${money(change,'CNY')}`:'尚无可确认收益'}"><span>${day}</span><b>${hasReturn?`${change>=0?'+':''}${change.toFixed(2)}`:'—'}</b></div>`)}$('heatmap').innerHTML=cells.join('');}
let calendarMonth=null;
function shiftCalendar(n){let month=calendarMonth||today().slice(0,7),d=new Date(Number(month.slice(0,4)),Number(month.slice(5,7))-1+n,1);calendarMonth=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;if(data)drawHeatmap(combined(today()))}
function currentHoldings(end){
  if(!holdings||holdings.date>end||!ALL_FUNDS.every(([code])=>holdings.funds?.[code]))return null;
  const rows=ALL_FUNDS.map(([code,name])=>({code,name,...holdings.funds[code]}));
  const sum=key=>Math.round(rows.reduce((total,row)=>total+row[key],0)*100)/100;
  return{date:holdings.date,rows,cost:sum('cost'),value:sum('value'),profit:sum('profit')};
}
function render(){
  const end=today(),total=combined(end),p=total.c,h=total.h,u=total.u,actual=currentHoldings(end);
  const cnyCost=actual?.cost??p.cost,cnyValue=actual?.value??p.value;
  $('cnyValue').textContent=`${money(cnyCost,'CNY')} / ${data?money(cnyValue,'CNY'):'待净值'}`;
  $('cnyProfit').textContent=actual?`持仓成本 / 持有金额 · ${actual.date} 支付宝截图 · 持有收益 ${money(actual.profit,'CNY')}`:`投入 / 估算资产 · ${p.models.reduce((n,m)=>n+m.priced,0)}/${p.models.reduce((n,m)=>n+m.orders,0)} 笔已估份额 · 盈亏 ${money(p.value-p.cost,'CNY')}`;
  $('hkdValue').textContent=u.cost?`${money(h.value+u.value,'HKD')} · ETF 合计`:h.orders?`${h.shares} 股 · 市值 ${money(h.marketValue,'HKD')}`:'尚未开始';
  $('hkdProfit').textContent=u.cost?`投入 ${money(h.cost+u.cost,'HKD')} · 盈亏 ${money(h.value+u.value-h.cost-u.cost,'HKD')} · 含 03195 已有持仓`:`投入 ${money(h.cost,'HKD')} · 含估算余款 ${money(h.cash,'HKD')} 的总值 ${money(h.value,'HKD')} · 盈亏 ${money(h.value-h.cost,'HKD')} · ${h.priced}/${h.orders} 期`;
  const cost=actual?actual.cost+h.costRmb+u.costRmb:total.cost,value=actual?actual.value+h.valueRmb+u.valueRmb:total.value;
  $('totalValue').textContent=data?`${money(cost,'CNY')} / ${money(value,'CNY')}`:'待数据';
  $('totalNote').textContent=`${actual?'持仓成本 / 资产（支付宝截图＋富途估算）':'投入 / 估算资产（港币按每日汇率折算）'} · ${cost?pct(100*(value/cost-1)):'—'}`;
  $('fundRows').innerHTML=ALL_FUNDS.map(([code,name],i)=>{
    const m=p.models[i],row=actual?.rows[i];
    return `<tr><td><b>${name}</b> <span class="small">${code}</span></td><td>${m.nav?m.nav.nav.toFixed(4):'—'} <span class="small">${m.nav?.date||''}</span></td><td>${money(row?.cost??m.cost,'CNY')}</td><td>${money(row?.value??m.value,'CNY')}</td><td>${money(row?.profit??m.value-m.cost,'CNY')}${row?` <span class="small">${pct(row.roi)}</span>`:''}</td><td>${row?'—':money(m.fees,'CNY')}</td><td>${row?'—':`${m.priced}/${m.orders} 笔`}</td><td>${row?'—':money(m.pending,'CNY')}</td></tr>`;
  }).join('');
  $('dividendStatus').textContent=actual?` · ${actual.date} 支付宝持仓`:(p.dividends?` · 已计 ${p.dividends} 次红利再投事件`:' · 已设红利再投；目前无已识别分红');
  $('historyNote').textContent=actual?'当前金额按支付宝截图同步；曲线和日历仍为历史计划估算，未将持仓校准差额计为当日收益。截图未提供份额、费用及待确认明细，相关栏显示“—”。':'';
  $('usEtfRows').innerHTML=US_ETF_PLANS.map((plan,i)=>{const model=u.models[i],status=end<plan.start?'尚未开始':model.priced<model.orders?'待成交行情':'估算';return `<tr><td><b>${plan.symbol}</b> <span class="small">${plan.name}</span></td><td>${money(plan.budgetHkd,'HKD')} / 月</td><td>${plan.start}</td><td>${model.price?money(model.price.close,'USD'):'—'} <span class="small">${model.price?.date||''}</span></td><td>${model.shares.toFixed(6)} 股</td><td>${money(model.marketValueUsd,'USD')}</td><td>${status}</td></tr>`}).join('');
  if(data){drawChart(total);drawHeatmap(total)}
}
function renderQuotes(){let items=[['spx','标普500','点','纽约'],['ndx','纳指100','点','纽约'],['hk3195','3195','HK$','香港']];$('quotes').innerHTML=items.map(([key,name,unit,zone])=>{let q=quotes[key],pct=q?.changePct||0,stamp=q?.date|| (q?.timestamp?new Date(q.timestamp*1000).toLocaleString('zh-CN',{timeZone:zone==='香港'?'Asia/Hong_Kong':'America/New_York',hour12:false}):'—');return `<div class="card quote"><div><div class="label">${name}</div><div class="number">${q?`${unit==='HK$'?'HK$':''}${q.price.toLocaleString('zh-CN',{maximumFractionDigits:2})}`:'—'}</div><div class="small">${stamp} ${zone}</div></div><b class="${pct>0?'up':pct<0?'down':'flat'}">${q?`${pct>=0?'+':''}${pct.toFixed(2)}%`:'待行情'}</b></div>`}).join('')}
function parseDiff(j){let d=j?.data?.diff;return Array.isArray(d)?d:Object.values(d||{})}
async function refreshQuotes(){let symbols=[['us.INX','spx'],['usNDX','ndx'],['hk03195','hk3195']],results=await Promise.allSettled(symbols.map(async ([symbol,key])=>{let r=await fetch(`https://web.ifzq.gtimg.cn/appstock/app/fqkline/get?param=${symbol},day,,,2,qfq&_=${Date.now()}`,{cache:'no-store'});if(!r.ok)throw Error(r.status);let j=await r.json(),row=j.data?.[symbol],q=row?.qt?.[symbol];return q&&Number.isFinite(Number(q[3]))?{key,price:Number(q[3]),changePct:Number(q[32]),date:row.day?.at(-1)?.[0],source:'腾讯财经'}:null})),found=0;for(let item of results)if(item.status==='fulfilled'&&item.value){let q=item.value;if(!quotes[q.key]||!quotes[q.key].date||q.date>=quotes[q.key].date)quotes[q.key]=q;found++}if(found)localStorage.setItem('dca-market-quotes-v1',JSON.stringify(quotes));$('status').textContent=found?`行情已刷新 · ${found}/3 项 · QDII 净值 ${data?.funds?.['017641']?.at(-1)?.date||'待载入'}`:`行情暂不可用，显示上次数据 · QDII 净值 ${data?.funds?.['017641']?.at(-1)?.date||'待载入'}`;renderQuotes();render()}
async function loadData(){try{let r=await fetch(`data/market.json?t=${Date.now()}`,{cache:'no-store'});if(!r.ok)throw Error(r.status);data=await r.json();try{const hr=await fetch(`data/holdings.json?t=${Date.now()}`,{cache:'no-store'});if(hr.ok)holdings=await hr.json()}catch{}for(let [key,q] of Object.entries(data.quotes||{}))if(!quotes[key]||q.date&&(!quotes[key].date||q.date>=quotes[key].date)||Number(q.timestamp)>Number(quotes[key].timestamp))quotes[key]=q;if(!quotes.spx){let rows=data.benchmarks?.spx||[],last=rows.at(-1),prev=rows.at(-2);if(last&&prev)quotes.spx={price:last.close,changePct:100*(last.close/prev.close-1),date:last.date,source:'FRED收盘'}}$('status').textContent=`QDII 净值 ${data.funds?.['017641']?.at(-1)?.date||'—'} · 数据抓取 ${new Date(data.updatedAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'})}`;renderQuotes();render()}catch(e){$('status').textContent='数据源暂不可用，稍后重试'}}
function toggleSeries(event){let node=event.target.closest('[data-series]');if(!node)return;let i=Number(node.dataset.series);dimmedSeries.has(i)?dimmedSeries.delete(i):dimmedSeries.add(i);if(data)drawChart(combined(today()))} $('legend').onclick=toggleSeries;$('returnsChart').onclick=toggleSeries;$('refresh').onclick=()=>{loadData();refreshQuotes()};$('prevMonth').onclick=()=>shiftCalendar(-1);$('nextMonth').onclick=()=>shiftCalendar(1);renderQuotes();render();loadData();refreshQuotes();setInterval(refreshQuotes,60000);setInterval(loadData,3600000);window.addEventListener('resize',()=>{if(data)drawChart(combined(today()))});
