/* Local-only report calculation. Dates are civil dates (YYYY-MM-DD), not UTC timestamps from Polar. */
(function(root){
  'use strict';
  const date = (y,m,d)=>new Date(Date.UTC(y,m,d));
  const iso = d=>d.toISOString().slice(0,10);
  const localToday = ()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const validDate = s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T00:00:00Z')) && iso(new Date(s+'T00:00:00Z'))===s;
  const number=v=>typeof v==='number' && Number.isFinite(v) && v>=0?v:null;
  const allFields=[
    {key:'steps',label:'Askeleet',unit:'askelta',avg:true,chart:'bar'},
    {key:'activeMinutes',label:'Aktiivinen aika',unit:'min',avg:true,chart:'line'},
    {key:'totalCalories',label:'Kokonaiskalorit',unit:'kcal',avg:true,chart:'line'},
    {key:'count',label:'Kirjatut harjoitukset',unit:'kpl',avg:false,chart:'bar'},
    {key:'durationMin',label:'Harjoitusten kesto',unit:'min',avg:false,chart:'bar'}
  ];
  const fields=allFields.filter(f=>["steps","count","durationMin"].includes(f.key));
  const v4Fields=[
    {key:"v4Goal",label:"Aktiivisuustavoite (korjattu arvio)",unit:"%",avg:true,averageOnly:true,goal:true,chart:"line",v4:true},
    {key:'v4ActiveMin',label:'Aktiivinen aika (MET-arvio)',unit:'min',avg:true,chart:'line',v4:true},
    {key:'v4LightMin',label:'Kevyt aktiivisuus (MET)',unit:'min',avg:true,chart:'line',v4:true,metZone:true},
    {key:'v4ModerateMin',label:'Kohtalainen aktiivisuus (MET)',unit:'min',avg:true,chart:'line',v4:true,metZone:true},
    {key:'v4VigorousMin',label:'Rasittava aktiivisuus (MET)',unit:'min',avg:true,chart:'line',v4:true,metZone:true},
    {key:'v4ClassLightMin',label:'Kevyt aktiivisuus (Polar-luokka)',unit:'min',avg:true,chart:'line',v4:true,classZone:true},
    {key:'v4ClassModerateMin',label:'Kohtalainen aktiivisuus (Polar-luokka)',unit:'min',avg:true,chart:'line',v4:true,classZone:true},
    {key:'v4ClassVigorousMin',label:'Rasittava aktiivisuus (Polar-luokka)',unit:'min',avg:true,chart:'line',v4:true,classZone:true},
    {key:'v4MeanMet',label:'Keskimääräinen MET',unit:'MET',avg:true,averageOnly:true,chart:'line',v4:true},
    {key:'v4TotalKcal',label:'Kokonaiskalorit (korjattu arvio)',unit:'kcal',avg:true,chart:'line',v4:true}
  ];
  function range(period,key,today=localToday()){
    const [y,m=1]=key.split('-').map(Number);
    const start=date(y,period==='year'?0:m-1,1);
    const next=period==='year'?date(y+1,0,1):date(y,m,1);
    const end=new Date(next-86400000);
    const prevStart=period==='year'?date(y-1,0,1):date(y,m-2,1);
    const prevFullEnd=new Date(start-86400000);
    const currentEnd=iso(end)>today?today:iso(end);
    const partial=currentEnd<iso(end);
    let prevEnd=iso(prevFullEnd);
    if(partial && currentEnd>=iso(start)){
      const [,cm,cd]=currentEnd.split('-').map(Number);
      const pm=period==='year'?cm-1:prevStart.getUTCMonth();
      const py=prevStart.getUTCFullYear();
      prevEnd=iso(date(py,pm,Math.min(cd,date(py,pm+1,0).getUTCDate())));
    }
    return {start:iso(start),end:currentEnd,fullEnd:iso(end),prevStart:iso(prevStart),prevEnd,partial, future:currentEnd<iso(start)};
  }
  function keyFor(period,dateString){return dateString.slice(0,period==='year'?4:7)}
  function previousKey(period,key){return keyFor(period,range(period,key).prevStart)}
  // Both full periods remain full. For a live period, align calendar positions
  // symmetrically, clamping to the shorter month (including leap February).
  function compareRanges(period,selected,comparison,today=localToday(),mode='matched'){
    const a=range(period,selected,today),b=range(period,comparison,today);
    const ongoing=(!a.future&&a.end===today)||(!b.future&&b.end===today);
    let aligned=false;
    if(mode==='matched'&&!a.future&&!b.future&&ongoing){
      if(period==='month'){
        const day=Math.min(Number(a.end.slice(8)),Number(b.end.slice(8)));
        a.end=a.start.slice(0,7)+'-'+String(day).padStart(2,'0');
        b.end=b.start.slice(0,7)+'-'+String(day).padStart(2,'0');
      }else{
        const suffix=[a.end.slice(5),b.end.slice(5)].sort()[0];
        const month=Number(suffix.slice(0,2));
        const day=Math.min(Number(suffix.slice(3)),date(Number(a.start.slice(0,4)),month,0).getUTCDate(),date(Number(b.start.slice(0,4)),month,0).getUTCDate());
        const cut=String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
        a.end=a.start.slice(0,4)+'-'+cut;b.end=b.start.slice(0,4)+'-'+cut;
      }
      aligned=true;
    }
    return {selected:a,comparison:b,aligned,ongoing};
  }
  function days(start,end){
    if(!validDate(start)||!validDate(end)||start>end)return [];
    const result=[];for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000)result.push(iso(new Date(t)));return result;
  }
  const estimatedStep=r=>["samples-estimated","v4-estimated"].includes(r?.stepsMethod);
  // A Flow total is a separate, manually supplied calendar-month aggregate.
  // Never synthesize daily values from it. Future/incomplete months are excluded.
  function monthlyCorrections(settings,today=localToday()){
    const out=new Map();
    for(const s of Array.isArray(settings)?settings:[]){
      const m=typeof s?.key==="string"&&/^flow-month-(\d{4}-(?:0[1-9]|1[0-2]))$/.exec(s.key);
      if(!m||m[1]<"1980-01"||m[1]>=today.slice(0,7)||!Number.isSafeInteger(s.steps)||s.steps<0||s.steps>7750000)continue;
      out.set(m[1],{month:m[1],steps:s.steps});
    }
    return [...out.values()].sort((a,b)=>a.month.localeCompare(b.month));
  }
  function validHrLimits(limits){
    return Array.isArray(limits)&&limits.length===6&&limits.every((n,i)=>Number.isInteger(n)&&n>=20&&n<=250&&(i===0||n>limits[i-1]));
  }
  function hrLimits(settings){
    const row=(Array.isArray(settings)?settings:[]).find(s=>s?.key==="hr-zones");
    return validHrLimits(row?.limits)?[...row.limits]:null;
  }
  function heartZones(histogram,limits){
    if(!validHrLimits(limits)||!Array.isArray(histogram)||!histogram.length)return null;
    const zones=limits.slice(0,5).map((low,i)=>({index:i+1,low,high:i===4?limits[5]:limits[i+1]-1,seconds:0}));
    let below=0,above=0,total=0;
    for(const [hr,sec] of histogram){
      if(!Number.isInteger(hr)||number(sec)===null)continue;
      total+=sec;
      if(hr<limits[0])below+=sec;
      else if(hr>limits[5])above+=sec;
      else{const z=zones.find(x=>hr>=x.low&&hr<=x.high);if(z)z.seconds+=sec}
    }
    return {zones,below,above,total};
  }
  function summarize(daily,workouts,start,end,corrections=[]){
    const dates=days(start,end), keys=new Set(dates);
    const d=new Map(daily.filter(x=>keys.has(x.date)).map(x=>[x.date,x]));
    const w=workouts.filter(x=>keys.has(x.date));
    const metrics={};
    for(const f of allFields.filter(f=>f.avg)){
      const values=dates.map(k=>number(d.get(k)?.[f.key])).filter(x=>x!==null);
      const total=values.length?values.reduce((a,b)=>a+b,0):null;
      metrics[f.key]={total,avg:total===null?null:total/values.length,n:values.length,expected:dates.length};
    }
    for(const f of v4Fields){
      if(f.goal){
        const rows=dates.map(k=>d.get(k)).filter(r=>number(r?.v4Goal)!==null);
        const avg=rows.length?rows.reduce((n,r)=>n+r.v4Goal,0)/rows.length:null;
        metrics[f.key]={total:avg,avg,n:rows.length,expected:dates.length,estimated:rows.filter(r=>r.v4GoalEstimated).length,partial:rows.filter(r=>r.v4GoalEstimated&&r.v4GoalMinutes<1404).length};
        continue;
      }
      const timeKey=f.classZone?"v4ClassMinutes":"v4Minutes";
      const rows=dates.map(k=>d.get(k)).filter(r=>number(r?.[f.key])!==null&&number(r?.[timeKey])>0);
      const measured=rows.reduce((n,r)=>n+r[timeKey],0),fullDays=rows.filter(r=>r[timeKey]>=1440).length;
      const total=rows.length?rows.reduce((n,r)=>n+r[f.key],0):null;
      const avg=f.averageOnly?(measured?rows.reduce((n,r)=>n+r.v4MetSum,0)/measured:null):total===null?null:total/rows.length;
      metrics[f.key]={total:f.averageOnly?avg:total,avg,n:rows.length,expected:dates.length,measured,fullDays};
    }
    const step=metrics.steps,overrides=new Map();
    for(const c of corrections){
      if(!c||!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.month)||!Number.isSafeInteger(c.steps)||c.steps<0||c.steps>7750000)continue;
      const r=range("month",c.month,"9999-12-31");
      if(r.start>=start&&r.fullEnd<=end)overrides.set(c.month,{steps:c.steps,days:days(r.start,r.fullEnd).length});
    }
    let sum=0,covered=0,estimated=0,estimatedDays=0;
    for(const k of dates){
      const row=d.get(k),v=number(row?.steps);
      if(v!==null&&estimatedStep(row))estimatedDays++;
      if(overrides.has(k.slice(0,7))||v===null)continue;
      sum+=v;covered++;if(estimatedStep(row))estimated++;
    }
    for(const o of overrides.values()){sum+=o.steps;covered+=o.days}
    Object.assign(step,{total:covered?sum:null,avg:covered?sum/covered:null,coverageN:covered,estimated,estimatedDays,correctedMonths:overrides.size});
    const durations=w.map(x=>number(x.durationMin)).filter(x=>x!==null);
    // Zero means zero recorded sessions in a period containing data; truly empty days remain unknown.
    metrics.count={total:w.length?w.length:d.size?0:null,n:w.length,expected:null};
    metrics.durationMin={total:durations.length?durations.reduce((a,b)=>a+b,0):(!w.length&&d.size?0:null),n:durations.length,expected:w.length};
    const sports=new Map();
    for(const item of w){
      const name=typeof item.sport==='string'&&item.sport.trim()?item.sport.trim():'Tuntematon laji';
      const s=sports.get(name)||{name,count:0,duration:null,known:0};s.count++;
      const v=number(item.durationMin);if(v!==null){s.duration=(s.duration??0)+v;s.known++}sports.set(name,s);
    }
    return {metrics,sports:[...sports.values()].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'fi')),dates,recorded:d.size};
  }
  function buckets(period,range,daily,workouts){
    const ds=days(range.start,range.end);
    if(period==='month')return ds.map(d=>({label:d.slice(8),detail:d,...summarize(daily,workouts,d,d).metrics}));
    const months=[...new Set(ds.map(d=>d.slice(0,7)))];
    return months.map(m=>{const dates=ds.filter(d=>d.startsWith(m));return {label:new Date(m+'-01T12:00:00').toLocaleDateString('fi-FI',{month:'short'}),detail:m,...summarize(daily,workouts,dates[0],dates.at(-1)).metrics}});
  }
  // Group data once, then include every intervening calendar period; empty
  // periods remain empty rather than being silently dropped or filled as zero.
  function historySeries(period,daily,workouts,today=localToday(),corrections=[]){
    const validRows=rows=>rows.filter(r=>r&&validDate(r.date)&&r.date<=today);
    const ds=validRows(daily),ws=validRows(workouts);
    let first=null,last=null;
    for(const row of [...ds,...ws]){
      if(first===null||row.date<first)first=row.date;
      if(last===null||row.date>last)last=row.date;
    }
    for(const c of corrections){
      if(!c||!/^\d{4}-(0[1-9]|1[0-2])$/.test(c.month)||c.month>=today.slice(0,7))continue;
      const r=range("month",c.month,today);
      if(first===null||r.start<first)first=r.start;
      if(last===null||r.end>last)last=r.end;
    }
    if(first===null)return {first:null,last:null,periods:[],overall:null};
    const grouped=new Map();
    function add(row,kind){
      const k=keyFor(period,row.date);
      if(!grouped.has(k))grouped.set(k,{daily:[],workouts:[]});
      grouped.get(k)[kind].push(row);
    }
    ds.forEach(row=>add(row,'daily'));ws.forEach(row=>add(row,'workouts'));
    const periods=[],lastKey=keyFor(period,last);
    let key=keyFor(period,first);
    while(key<=lastKey){
      const r=range(period,key,today),g=grouped.get(key)||{daily:[],workouts:[]};
      const s=summarize(g.daily,g.workouts,r.start,r.end,corrections);
      periods.push({key,start:r.start,end:r.end,ongoing:r.end===today,hasRows:g.daily.length+g.workouts.length>0||s.metrics.steps.correctedMonths>0,metrics:s.metrics,recorded:s.recorded});
      const [y,m=1]=key.split('-').map(Number);
      key=keyFor(period,iso(period==='year'?date(y+1,0,1):date(y,m,1)));
    }
    return {first,last,periods,overall:summarize(ds,ws,first,last,corrections)};
  }
  // Coverage is measured per civil calendar day, including explicitly recorded zero steps.
  // The estimate starts with the first known local record and ends today.
  function monthlyCoverage(daily,workouts,today=localToday()){
    if(!validDate(today))return {first:null,last:null,months:[]};
    const validRow=r=>r&&validDate(r.date)&&r.date>= "1980-01-01"&&r.date<=today;
    const records=[...daily.filter(validRow),...workouts.filter(validRow)];
    if(!records.length)return {first:null,last:null,months:[]};
    const first=records.reduce((min,r)=>r.date<min?r.date:min,today);
    const measured=new Set(daily.filter(r=>validRow(r)&&number(r.steps)!==null).map(r=>r.date));
    const estimated=new Set(daily.filter(r=>validRow(r)&&number(r.steps)!==null&&estimatedStep(r)).map(r=>r.date));
    const groups=new Map();
    for(const d of days(first,today)){
      const key=d.slice(0,7);
      if(!groups.has(key))groups.set(key,{key,start:d,end:d,expected:0,measured:0,missing:0,estimated:0});
      const g=groups.get(key);g.end=d;g.expected++;
      if(measured.has(d))g.measured++;else g.missing++;if(estimated.has(d))g.estimated++;
    }
    return {first,last:today,months:[...groups.values()].reverse()};
  }
  // Require data on every civil day, plus >=97.5% temporal coverage.
  // Never extrapolate missing intervals, and continue to label their coverage.
  function v4Comparable(m){return !!m&&m.expected>0&&m.n===m.expected&&m.measured+1e-6>=m.expected*1440*.975}
  function v4CoveragePercent(m){return m?.expected>0?Math.min(100,m.measured/(m.expected*1440)*100):null}
  function classComparisonWarning(a,b){
    if(!a?.n||!b?.n)return false;
    return a.n<a.expected||b.n<b.expected||Math.abs(v4CoveragePercent(a)-v4CoveragePercent(b))>5+1e-8;
  }
  function visibleV4Fields(metrics){
    const hasClasses=metrics.some(m=>v4Fields.some(f=>f.classZone&&m[f.key]?.n>0));
    return v4Fields.filter(f=>!(hasClasses&&f.metZone)&&metrics.some(m=>m[f.key]?.n>0));
  }
  function change(current,previous){return current===null||previous===null?null:{absolute:current-previous,percent:previous===0?null:(current-previous)/previous*100}}
  // Consumer summaries reuse the existing report metrics. A live month is
  // compared to the same calendar days in earlier months, never extrapolated.
  function monthComparisons(key,daily,workouts,corrections=[],today=localToday()){
    const current=range("month",key,today),rows=[];
    let k=key;
    for(let i=0;i<3;i++){
      k=previousKey("month",k);
      const r=range("month",k,today);
      if(current.partial){
        const day=Math.min(Number(current.end.slice(8)),Number(r.fullEnd.slice(8)));
        r.end=k+"-"+String(day).padStart(2,"0");
      }
      rows.push({key:k,...r,data:summarize(daily,workouts,r.start,r.end,corrections)});
    }
    return {current,rows,matched:current.partial};
  }
  function comparisonValue(key,rows){
    const ms=rows.map(r=>r.data.metrics[key]);
    if(!ms.length)return null;
    if(key==="steps"||key==="v4Goal"){
      const counts=ms.map(m=>key==="steps"?m.coverageN:m.n);
      if(ms.some((m,i)=>m.avg===null||!counts[i]))return null;
      return ms.reduce((n,m,i)=>n+m.avg*counts[i],0)/counts.reduce((n,c)=>n+c,0);
    }
    if(ms.some(m=>m.total===null||(key==="durationMin"&&m.n!==m.expected)))return null;
    return ms.reduce((n,m)=>n+m.total,0)/ms.length;
  }
  // Aggregate only five known zone durations, weighting by time, not by
  // sessions or per-session percentages. Outside-zone time is separate.
  function zoneDistribution(workouts,limits,sanitizeHistogram,sanitizeZones){
    const seconds=[0,0,0,0,0],bounds=new Set();
    let covered=0,manualCount=0,nativeCount=0,outside=0;
    for(const w of workouts){
      const hist=sanitizeHistogram(w.hrHistogram);
      const manual=hist&&limits?heartZones(hist,limits):null;
      const zones=manual?.zones??sanitizeZones(w.hrZones);
      if(!zones)continue;
      if(manual)outside+=manual.below+manual.above;
      const total=zones.reduce((n,z)=>n+z.seconds,0);
      if(!total)continue;
      covered++;if(manual)manualCount++;else nativeCount++;
      bounds.add(zones.map(z=>z.index+":"+z.low+"-"+z.high).join(","));
      zones.forEach(z=>seconds[z.index-1]+=z.seconds);
    }
    const total=seconds.reduce((a,b)=>a+b,0);
    return {seconds,total,covered,expected:workouts.length,manualCount,nativeCount,outside,mixed:bounds.size>1||manualCount>0&&nativeCount>0,percent:total?seconds.map(s=>s/total*100):null};
  }
  // Shares of recorded active MET time only; not Polar activity classes.
  // The three daily totals are derived together from the same V4 sample series.
  function metDistribution(metrics){
    const rows=["v4LightMin","v4ModerateMin","v4VigorousMin"].map(k=>metrics?.[k]);
    const coverage=rows[0];
    const valid=coverage?.n>0&&number(coverage.measured)>0&&rows.every(m=>m&&
      number(m.total)!==null&&m.n===coverage.n&&m.expected===coverage.expected&&Math.abs(m.measured-coverage.measured)<1e-6);
    if(!valid)return {minutes:null,total:null,percent:null,coverage:null};
    const minutes=rows.map(m=>m.total),total=minutes.reduce((a,b)=>a+b,0);
    return {minutes,total,percent:total>0?minutes.map(n=>100*n/total):null,coverage};
  }
  // Body measurements are stored as independent, dated settings records.
  // Existing vault schema and Polar import paths remain unchanged.
  const Body=(()=>{
    const fields=["weight","waist","height"],limits={weight:[1,500],waist:[20,300],height:[40,300]};
    const names={weight:"Paino",waist:"Vyötärön ympärys",height:"Pituus",bmi:"BMI",whtr:"Vyötärö-pituussuhde"};
    const validValue=(k,v)=>typeof v==="number"&&Number.isFinite(v)&&v>=limits[k][0]&&v<=limits[k][1];
    function clean(row,today=localToday()){
      if(!row||typeof row.key!=="string"||!row.key.startsWith("body-"))return null;
      const date=row.key.slice(5);
      if(!validDate(date)||date<"1900-01-01"||date>today)return null;
      const out={key:"body-"+date};
      for(const k of fields)if(validValue(k,row[k]))out[k]=row[k];
      return fields.some(k=>out[k]!==undefined)?out:null;
    }
    function records(settings,today=localToday()){
      const map=new Map();
      for(const row of Array.isArray(settings)?settings:[]){
        const v=clean(row,today);if(v)map.set(v.key,{...map.get(v.key),...v});
      }
      return [...map.values()].sort((a,b)=>a.key.localeCompare(b.key));
    }
    function at(rows,date){
      const out={};
      for(const row of rows){
        const d=row.key.slice(5);if(d>date)break;
        for(const k of fields)if(row[k]!==undefined)out[k]={value:row[k],date:d};
      }
      if(out.weight&&out.height)out.bmi={value:out.weight.value/(out.height.value/100)**2,date:out.weight.date>out.height.date?out.weight.date:out.height.date,weightDate:out.weight.date,heightDate:out.height.date};
      if(out.waist&&out.height)out.whtr={value:out.waist.value/out.height.value,date:out.waist.date>out.height.date?out.waist.date:out.height.date,waistDate:out.waist.date,heightDate:out.height.date};
      return out;
    }
    const bmiBands=[
      {low:0,high:18.5,label:"Alipaino",color:"#dbeaf8",short:"Alle 18,5"},
      {low:18.5,high:25,label:"Normaalipaino",color:"#d8efdf",short:"18,5–alle 25"},
      {low:25,high:30,label:"Ylipaino",color:"#fcf0cb",short:"25–alle 30"},
      {low:30,high:35,label:"Lihavuus, luokka I",color:"#fbe1c8",short:"30–alle 35"},
      {low:35,high:40,label:"Lihavuus, luokka II",color:"#f6c6b3",short:"35–alle 40"},
      {low:40,high:Infinity,label:"Lihavuus, luokka III",color:"#f1b6bb",short:"40 tai yli"}
    ];
    const whtrBands=[
      {low:0,high:.4,label:"Alle luokitellun viitealueen",color:"#dbeaf8",short:"Alle 0,40"},
      {low:.4,high:.5,label:"Tavanomainen viitealue",color:"#d8efdf",short:"0,40–alle 0,50"},
      {low:.5,high:.6,label:"Kohonnut terveysriski",color:"#fcf0cb",short:"0,50–alle 0,60"},
      {low:.6,high:Infinity,label:"Selvemmin kohonnut terveysriski",color:"#f1b6bb",short:"0,60 tai yli"}
    ];
    function classification(k,value){
      if(!Number.isFinite(value)||value<0)return null;
      return (k==="bmi"?bmiBands:k==="whtr"?whtrBands:[]).find(b=>value>=b.low&&value<b.high)||null;
    }
    // A real observation on a weight/waist day is counted once. Height changes
    // update calculated values, but do not manufacture new weight/waist observations.
    function points(rows,k,start,end){
      const out=[];let state={};
      for(const row of rows){
        const date=row.key.slice(5);if(date>end)break;
        for(const f of fields)if(row[f]!==undefined)state[f]={value:row[f],date};
        if(date<start)continue;
        if(fields.includes(k)&&row[k]!==undefined)out.push({date,value:row[k],actual:true});
        if(k==="bmi"&&state.weight&&state.height&&(row.weight!==undefined||row.height!==undefined))
          out.push({date,value:state.weight.value/(state.height.value/100)**2,actual:row.weight!==undefined,weightDate:state.weight.date,heightDate:state.height.date});
        if(k==="whtr"&&state.waist&&state.height&&(row.waist!==undefined||row.height!==undefined))
          out.push({date,value:state.waist.value/state.height.value,actual:row.waist!==undefined,waistDate:state.waist.date,heightDate:state.height.date});
      }
      return out;
    }
    function summary(rows,k,start,end){
      const obs=points(rows,k,start,end).filter(p=>p.actual);
      const latest=at(rows,end)[k]||null,prior=at(rows, new Date(Date.parse(start+"T00:00:00Z")-86400000).toISOString().slice(0,10))[k]||null;
      const first=obs[0]||null,baseline=prior||first;
      const event=points(rows,k,start,end).at(-1)||null;
      return {latest,avg:obs.length?obs.reduce((s,p)=>s+p.value,0)/obs.length:null,n:obs.length,change:event&&baseline&&(prior||event.date!==baseline.date)?event.value-baseline.value:null,baselineDate:baseline?.date??null};
    }
    return {fields,names,limits,validValue,clean,records,at,points,summary,classification,bmiBands,whtrBands};
  })();
  const api={validDate,number,validHrLimits,hrLimits,heartZones,monthlyCorrections,estimatedStep,localToday,fields,v4Fields,v4Comparable,v4CoveragePercent,classComparisonWarning,visibleV4Fields,range,days,summarize,buckets,change,compareRanges,keyFor,previousKey,historySeries,monthlyCoverage,monthComparisons,comparisonValue,zoneDistribution,metDistribution,Body};
  if(typeof module!=='undefined')module.exports=api;else root.PolarReports=api;
})(typeof window!=='undefined'?window:globalThis);
