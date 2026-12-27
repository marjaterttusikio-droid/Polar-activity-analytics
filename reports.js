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
    {key:'activeCalories',label:'Aktiiviset kalorit',unit:'kcal',avg:true,chart:'line'},
    {key:'count',label:'Kirjatut harjoitukset',unit:'kpl',avg:false,chart:'bar'},
    {key:'durationMin',label:'Harjoitusten kesto',unit:'min',avg:false,chart:'bar'}
  ];
  const fields=allFields.filter(f=>["steps","count","durationMin"].includes(f.key));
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
  function summarize(daily,workouts,start,end){
    const dates=days(start,end), keys=new Set(dates);
    const d=new Map(daily.filter(x=>keys.has(x.date)).map(x=>[x.date,x]));
    const w=workouts.filter(x=>keys.has(x.date));
    const metrics={};
    for(const f of allFields.filter(f=>f.avg)){
      const values=dates.map(k=>number(d.get(k)?.[f.key])).filter(x=>x!==null);
      const total=values.length?values.reduce((a,b)=>a+b,0):null;
      metrics[f.key]={total,avg:total===null?null:total/values.length,n:values.length,expected:dates.length};
    }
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
  function historySeries(period,daily,workouts,today=localToday()){
    const validRows=rows=>rows.filter(r=>r&&validDate(r.date)&&r.date<=today);
    const ds=validRows(daily),ws=validRows(workouts);
    let first=null,last=null;
    for(const row of [...ds,...ws]){
      if(first===null||row.date<first)first=row.date;
      if(last===null||row.date>last)last=row.date;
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
      const s=summarize(g.daily,g.workouts,r.start,r.end);
      periods.push({key,start:r.start,end:r.end,ongoing:r.end===today,hasRows:g.daily.length+g.workouts.length>0,metrics:s.metrics,recorded:s.recorded});
      const [y,m=1]=key.split('-').map(Number);
      key=keyFor(period,iso(period==='year'?date(y+1,0,1):date(y,m,1)));
    }
    return {first,last,periods,overall:summarize(ds,ws,first,last)};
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
    const groups=new Map();
    for(const d of days(first,today)){
      const key=d.slice(0,7);
      if(!groups.has(key))groups.set(key,{key,start:d,end:d,expected:0,measured:0,missing:0});
      const g=groups.get(key);g.end=d;g.expected++;
      if(measured.has(d))g.measured++;else g.missing++;
    }
    return {first,last:today,months:[...groups.values()].reverse()};
  }
  function change(current,previous){return current===null||previous===null?null:{absolute:current-previous,percent:previous===0?null:(current-previous)/previous*100}}
  const api={validDate,number,localToday,fields,range,days,summarize,buckets,change,compareRanges,keyFor,previousKey,historySeries,monthlyCoverage};
  if(typeof module!=='undefined')module.exports=api;else root.PolarReports=api;
})(typeof window!=='undefined'?window:globalThis);
