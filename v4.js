/* Local V4 analysis. No network calls, no raw sample persistence.
 * Minute MET values are treated as estimates for the observed minute only. */
(function(root){
  "use strict";
  const FORMAT="polar-activity-v4-samples-1", DAY=86400000;
  const validDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+"T00:00:00Z"))&&new Date(Date.parse(s+"T00:00:00Z")).toISOString().slice(0,10)===s;
  const num=(v,max)=>typeof v==="number"&&Number.isFinite(v)&&v>=0&&v<=max?v:null;
  function clock(t){
    const m=typeof t==="string"&&/^(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,9}))?)?$/.exec(t);
    if(!m||+m[1]>23||+m[2]>59||+(m[3]||0)>59)return null;
    return (+m[1]*3600+ +m[2]*60+ +(m[3]||0))*1000+Number(("0."+(m[4]||"0")))*1000;
  }
  function buckets(day,kind){
    const out=[];
    const devices=Array.isArray(day?.devices)?day.devices:[];
    if(devices.length>31)throw Error("V4-päivän laitetietoja on liikaa.");
    for(const device of devices){
      if(!Array.isArray(device)||device.length>200)throw Error("V4-mittaussarjan rakenne ei kelpaa.");
      for(const row of device){
        const s=row?.[kind];if(!s)continue;
        const start=clock(s.startTime),interval=s.interval;
        if(start===null||!Number.isSafeInteger(interval)||interval<1||interval>DAY||!Array.isArray(s.values)||s.values.length>86400)continue;
        // Only one-minute MET buckets: no guessing how accumulated longer
        // bucket values should be converted to instantaneous MET.
        if(kind==="met"&&interval!==60000)continue;
        for(let i=0;i<s.values.length;i++){
          const a=start+i*interval,b=a+interval;if(a<0||b>DAY)continue;
          const n=num(s.values[i],kind==="met"?50:250000);
          if(n===null||(kind==="met"&&n===0)||(kind==="steps"&&!Number.isSafeInteger(n)))continue;
          out.push({a,b,n});
          if(out.length>200000)throw Error("Päivässä on liian monta V4-mittausta.");
        }
      }
    }
    // Duplicate identical readings may occur across devices. Exclude an
    // entire conflicting overlapping component instead of double-counting
    // or splitting a count whose distribution is unknown.
    out.sort((x,y)=>x.a-y.a||x.b-y.b||x.n-y.n);
    const unique=[]; for(const x of out){const p=unique.at(-1);if(!p||p.a!==x.a||p.b!==x.b||p.n!==x.n)unique.push(x)}
    const clean=[];
    for(let i=0;i<unique.length;){
      let j=i+1,end=unique[i].b;while(j<unique.length&&unique[j].a<end){end=Math.max(end,unique[j].b);j++}
      if(j===i+1)clean.push(unique[i]);i=j;
    }
    return clean;
  }
  function summarizeDay(day){
    const out={};
    const steps=buckets(day,"steps");
    if(steps.length){
      const total=steps.reduce((n,x)=>n+x.n,0),minutes=steps.reduce((n,x)=>n+(x.b-x.a)/60000,0);
      if(Number.isSafeInteger(total)&&total<=250000&&minutes>0&&minutes<=1440.001){out.steps=total;out.stepMinutes=Math.min(1440,minutes)}
    }
    const met=buckets(day,"met");
    if(met.length){
      let metSum=0,netMetSum=0,lightMin=0,moderateMin=0,vigorousMin=0;
      for(const x of met){
        metSum+=x.n;netMetSum+=Math.max(0,x.n-1);
        if(x.n>=6)vigorousMin++;else if(x.n>=3)moderateMin++;else if(x.n>1.5)lightMin++;
      }
      Object.assign(out,{metMinutes:met.length,metSum,netMetSum,lightMin,moderateMin,vigorousMin});
    }
    return Object.keys(out).length?out:null;
  }
  function sanitize(s){
    if(!s||typeof s!=="object")return null;
    const out={};
    if(Number.isSafeInteger(s.steps)&&num(s.steps,250000)!==null&&num(s.stepMinutes,1440)>0)Object.assign(out,{steps:s.steps,stepMinutes:s.stepMinutes});
    if(Number.isSafeInteger(s.metMinutes)&&s.metMinutes>0&&s.metMinutes<=1440&&
       num(s.metSum,s.metMinutes*50)>0&&num(s.netMetSum,s.metSum)!==null&&
       [s.lightMin,s.moderateMin,s.vigorousMin].every(n=>Number.isSafeInteger(n)&&n>=0)&&
       s.lightMin+s.moderateMin+s.vigorousMin<=s.metMinutes){
      for(const k of ["metMinutes","metSum","netMetSum","lightMin","moderateMin","vigorousMin"])out[k]=s[k];
    }
    return Object.keys(out).length?out:null;
  }
  function parse(data,today=new Date().toISOString().slice(0,10)){
    if(data?.format!==FORMAT||typeof data.month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month)||!Array.isArray(data.days)||data.days.length>31)throw Error("Valitse V4-yhteystyökalun lataama JSON.");
    const seen=new Set(),rows=[];
    for(const day of data.days){
      if(!validDate(day?.date)||!day.date.startsWith(data.month+"-")||day.date>today||seen.has(day.date))throw Error("V4-tiedostossa on virheellinen tai toistuva päivä.");
      seen.add(day.date);
      const summary=sanitize(summarizeDay(day));if(summary)rows.push({date:day.date,v4:summary});
    }
    return {month:data.month,rows,requested:Number.isInteger(data.expectedDays)&&data.expectedDays>=1&&data.expectedDays<=31?data.expectedDays:null};
  }
  function mergedSummary(old,incoming){
    const a=sanitize(old)||{},b=sanitize(incoming)||{},out={...a};
    if(b.stepMinutes!==undefined&&(a.stepMinutes===undefined||b.stepMinutes>a.stepMinutes))for(const k of ["steps","stepMinutes"])out[k]=b[k];
    if(b.metMinutes!==undefined&&(a.metMinutes===undefined||b.metMinutes>a.metMinutes))for(const k of ["metMinutes","metSum","netMetSum","lightMin","moderateMin","vigorousMin"])out[k]=b[k];
    return sanitize(out);
  }
  function merge(current,rows){
    const daily=new Map(current.daily.map(x=>[x.date,x]));let updated=0,filledSteps=0,metDays=0;
    for(const row of rows){
      const old=daily.get(row.date),v4=mergedSummary(old?.v4,row.v4);if(!v4)continue;
      const next={...(old||{date:row.date,source:"import"}),v4};
      // Never replace pre-existing steps, including older estimates.
      if(next.steps===undefined||next.steps===null){if(v4.steps!==undefined){next.steps=v4.steps;next.stepsMethod="samples-estimated";filledSteps++}}
      if(JSON.stringify(old)!==JSON.stringify(next))updated++;
      if(v4.metMinutes!==undefined)metDays++;
      daily.set(row.date,next);
    }
    return {data:{...current,daily:[...daily.values()]},updated,filledSteps,metDays};
  }
  const weight=v=>typeof v==="number"&&Number.isFinite(v)&&v>=20&&v<=400?v:null;
  function refWeight(settings){return weight((Array.isArray(settings)?settings:[]).find(x=>x.key==="v4-weight")?.kg)}
  function derive(row,kg){
    const v=sanitize(row.v4);if(!v||v.metMinutes===undefined)return row;
    const out={...row,v4Minutes:v.metMinutes,v4MetSum:v.metSum,v4MeanMet:v.metSum/v.metMinutes,v4ActiveMin:v.lightMin+v.moderateMin+v.vigorousMin,v4LightMin:v.lightMin,v4ModerateMin:v.moderateMin,v4VigorousMin:v.vigorousMin};
    // Energy proxy: 1 MET ≈ 1 kcal/kg/hour, observed minutes only.
    if(weight(kg)!==null){out.v4TotalKcal=v.metSum*kg/60;out.v4ActiveKcal=v.netMetSum*kg/60}
    return out;
  }
  const api={FORMAT,parse,sanitize,merge,derive,refWeight,weight,summarizeDay};
  if(typeof module!=="undefined")module.exports=api;else root.PolarV4=api;
})(typeof window!=="undefined"?window:globalThis);
