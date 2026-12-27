/* Local-only report calculation. Dates are civil dates (YYYY-MM-DD), not UTC timestamps from Polar. */
(function(root){
  'use strict';
  const date = (y,m,d)=>new Date(Date.UTC(y,m,d));
  const iso = d=>d.toISOString().slice(0,10);
  const localToday = ()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const validDate = s=>typeof s==='string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T00:00:00Z')) && iso(new Date(s+'T00:00:00Z'))===s;
  const number=v=>typeof v==='number' && Number.isFinite(v) && v>=0?v:null;
  const fields=[
    {key:'steps',label:'Askeleet',unit:'askelta',avg:true,chart:'bar'},
    {key:'activeMinutes',label:'Aktiivinen aika',unit:'min',avg:true,chart:'line'},
    {key:'totalCalories',label:'Kokonaiskalorit',unit:'kcal',avg:true,chart:'line'},
    {key:'activeCalories',label:'Aktiiviset kalorit',unit:'kcal',avg:true,chart:'line'},
    {key:'count',label:'Kirjatut harjoitukset',unit:'kpl',avg:false,chart:'bar'},
    {key:'durationMin',label:'Harjoitusten kesto',unit:'min',avg:false,chart:'bar'}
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
  function days(start,end){
    if(!validDate(start)||!validDate(end)||start>end)return [];
    const result=[];for(let t=Date.parse(start);t<=Date.parse(end);t+=86400000)result.push(iso(new Date(t)));return result;
  }
  function summarize(daily,workouts,start,end){
    const dates=days(start,end), keys=new Set(dates);
    const d=new Map(daily.filter(x=>keys.has(x.date)).map(x=>[x.date,x]));
    const w=workouts.filter(x=>keys.has(x.date));
    const metrics={};
    for(const f of fields.slice(0,4)){
      const values=dates.map(k=>number(d.get(k)?.[f.key])).filter(x=>x!==null);
      const total=values.length?values.reduce((a,b)=>a+b,0):null;
      metrics[f.key]={total,avg:total===null?null:total/values.length,n:values.length,expected:dates.length};
    }
    const durations=w.map(x=>number(x.durationMin)).filter(x=>x!==null);
    metrics.count={total:w.length?w.length:null,n:w.length,expected:null};
    metrics.durationMin={total:durations.length?durations.reduce((a,b)=>a+b,0):null,n:durations.length,expected:w.length};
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
  function change(current,previous){return current===null||previous===null?null:{absolute:current-previous,percent:previous===0?null:(current-previous)/previous*100}}
  const api={validDate,number,localToday,fields,range,days,summarize,buckets,change};
  if(typeof module!=='undefined')module.exports=api;else root.PolarReports=api;
})(typeof window!=='undefined'?window:globalThis);
