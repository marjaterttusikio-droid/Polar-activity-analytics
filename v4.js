/* Local V4 analysis. No network calls, no raw sample persistence.
 * MET sample values are treated as estimates for the observed bucket only. */
(function(root){
  "use strict";
  const FORMAT="polar-activity-v4-samples-1", RANGE_FORMAT="polar-activity-v4-range-1", DAY=86400000;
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
        const start=clock(s.startTime),interval=typeof s.interval==="string"&&/^\d+$/.test(s.interval)?Number(s.interval):s.interval;
        if(start===null||!Number.isSafeInteger(interval)||interval<1||interval>DAY||!Array.isArray(s.values)||s.values.length>86400)continue;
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
  // Polar activityInfos are change events, not periodic samples.
  // Bound durations to continuous measured spans of the same recording.
  // Do not infer the earlier class or carry a class across a measurement gap.
  const classMap={SLEEP:"rest",SEDENTARY:"rest",LIGHT:"light",CONTINUOUS_MODERATE:"moderate",INTERMITTENT_MODERATE:"moderate",MODERATE:"moderate",CONTINUOUS_VIGOROUS:"vigorous",INTERMITTENT_VIGOROUS:"vigorous",VIGOROUS:"vigorous"};
  function classSummary(day){
    const events=[];
    for(const device of day.devices||[]){
      if(!Array.isArray(device))continue;
      for(const row of device){
        if(!Array.isArray(row?.classes)||!row.classes.length||row.classes.length>20000)continue;
        // A per-recording timeline avoids borrowing time from another device.
        const samples=buckets({devices:[[row]]},"met");
        if(!samples.length)continue;
        const spans=[];
        for(const x of samples){
          const last=spans.at(-1);
          if(last&&x.a<=last.b+0.001)last.b=Math.max(last.b,x.b);
          else spans.push({a:x.a,b:x.b});
        }
        const byTime=new Map();
        for(const c of row.classes){
          const t=clock(c?.time);if(t===null)continue;
          const name=typeof c.activityClass==="string"?c.activityClass.replace(/^ACTIVITY_CLASS_/,""):"";
          const k=Object.hasOwn(classMap,name)?classMap[name]:"unknown";
          byTime.set(t,byTime.has(t)&&byTime.get(t)!==k?"unknown":k);
        }
        const changes=[...byTime].sort((a,b)=>a[0]-b[0]);let i=0;
        for(let si=0;si<spans.length;si++){
          const {a,b}=spans[si];
          // The first span may start after the initial change event;
          // subsequent spans may not borrow a class across a data gap.
          let k="unknown",cursor=a;
          while(i<changes.length&&changes[i][0]<=a){if(si===0||changes[i][0]===a)k=changes[i][1];i++}
          while(i<changes.length&&changes[i][0]<b){
            const [t,next]=changes[i++];if(t>cursor)events.push([cursor,t,k]);cursor=t;k=next;
          }
          if(b>cursor)events.push([cursor,b,k]);
          if(events.length>200000)throw Error("V4-aktiivisuusluokkia on liikaa.");
        }
      }
    }
    // Sweep overlapping intervals; identical classifications count once.
    // Unknown/non-wear/conflicting device classification is not measured.
    const marks=[];
    for(const [a,b,k] of events){marks.push([a,k,1],[b,k,-1])}
    marks.sort((a,b)=>a[0]-b[0]);
    const counts=new Map(),tot={rest:0,light:0,moderate:0,vigorous:0};
    let prev=0;
    for(let i=0;i<marks.length;){
      const t=marks[i][0];
      if(t>prev&&counts.size===1){const k=counts.keys().next().value;if(k!=="unknown")tot[k]+=(t-prev)/60000}
      while(i<marks.length&&marks[i][0]===t){const [,k,delta]=marks[i++];const n=(counts.get(k)||0)+delta;if(n)counts.set(k,n);else counts.delete(k)}
      prev=t;
    }
    const round=n=>Math.round(n*1e8)/1e8,measured=round(Object.values(tot).reduce((a,b)=>a+b,0));
    return measured>0?{classMinutes:Math.min(1440,measured),classLightMin:round(tot.light),classModerateMin:round(tot.moderate),classVigorousMin:round(tot.vigorous)}:null;
  }
  function summarizeDay(day){
    const out={};
    const steps=buckets(day,"steps");
    if(steps.length){
      const total=steps.reduce((n,x)=>n+x.n,0),minutes=steps.reduce((n,x)=>n+(x.b-x.a)/60000,0);
      if(Number.isSafeInteger(total)&&total<=250000&&minutes>0&&minutes<=1440.001){out.steps=total;out.stepMinutes=Math.min(1440,minutes)}
    }
    let goalNet=0;
    const met=buckets(day,"met");
    if(met.length){
      let metMinutes=0,metSum=0,lightMin=0,moderateMin=0,vigorousMin=0;
      for(const x of met){
        const minutes=(x.b-x.a)/60000;
        metMinutes+=minutes;metSum+=x.n*minutes;goalNet+=Math.max(0,x.n-1)*minutes;
        if(x.n>=6)vigorousMin+=minutes;else if(x.n>=3)moderateMin+=minutes;else if(x.n>1.5)lightMin+=minutes;
      }
      // Floating-point round-off must not invalidate an otherwise complete day.
      const round=n=>Math.round(n*1e8)/1e8;
      Object.assign(out,{metMinutes:round(Math.min(1440,metMinutes)),metSum:round(metSum),lightMin:round(lightMin),moderateMin:round(moderateMin),vigorousMin:round(vigorousMin)});
    }
    const target=num(day?.target?.minDailyMetGoal,100000);
    if(target>0){out.goalTarget=target;if(met.length){out.goalNet=goalNet;out.goalMinutes=out.metMinutes}}
    const direct=num(day?.activityGoalPercent,100000);if(direct!==null)out.goalPercent=direct;
    const classes=classSummary(day);if(classes)Object.assign(out,classes);
    return Object.keys(out).length?out:null;
  }
  const timestamp=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:null;
  const groups=[
    ["stepMinutes","stepFetchedAt",["steps","stepMinutes"]],
    ["metMinutes","metFetchedAt",["metMinutes","metSum","lightMin","moderateMin","vigorousMin"]],
    ["classMinutes","classFetchedAt",["classMinutes","classLightMin","classModerateMin","classVigorousMin"]],
    ["goalMinutes","goalFetchedAt",["goalMinutes","goalNet"]],
    ["goalTarget","targetFetchedAt",["goalTarget"]],
    ["goalPercent","percentFetchedAt",["goalPercent"]]
  ];
  function sanitize(s){
    if(!s||typeof s!=="object")return null;
    const out={};
    if(Number.isSafeInteger(s.steps)&&num(s.steps,250000)!==null&&num(s.stepMinutes,1440)>0)Object.assign(out,{steps:s.steps,stepMinutes:s.stepMinutes});
    if(num(s.metMinutes,1440)>0&&
       num(s.metSum,s.metMinutes*50+1e-6)>0&&
       [s.lightMin,s.moderateMin,s.vigorousMin].every(n=>num(n,1440)!==null)&&
       s.lightMin+s.moderateMin+s.vigorousMin<=s.metMinutes+1e-6){
      for(const k of ["metMinutes","metSum","lightMin","moderateMin","vigorousMin"])out[k]=s[k];
    }
    if(num(s.classMinutes,1440)>0&&[s.classLightMin,s.classModerateMin,s.classVigorousMin].every(n=>num(n,1440)!==null)&&s.classLightMin+s.classModerateMin+s.classVigorousMin<=s.classMinutes+1e-6){
      for(const k of ["classMinutes","classLightMin","classModerateMin","classVigorousMin"])out[k]=s[k];
    }
    if(num(s.goalTarget,100000)>0)out.goalTarget=s.goalTarget;
    if(num(s.goalMinutes,1440)>0&&num(s.goalNet,49*s.goalMinutes+1e-6)!==null){out.goalNet=s.goalNet;out.goalMinutes=s.goalMinutes}
    if(num(s.goalPercent,100000)!==null)out.goalPercent=s.goalPercent;
    for(const [coverage,stamp] of groups)if(out[coverage]!==undefined&&timestamp(s[stamp]))out[stamp]=s[stamp];
    return Object.keys(out).length?out:null;
  }
  function parse(data,today=new Date().toISOString().slice(0,10)){
    if(!Array.isArray(data?.days)||data.days.length>31)throw Error("Valitse V4-yhteystyökalun lataama JSON.");
    const rolling=data.format===RANGE_FORMAT||data.format==="polar-activity-v4-range-2";
    let requestedDates=[],label,errors=[],empty=0;
    if(rolling){
      const from=data.from,to=data.to;
      const length=(Date.parse(to+"T00:00:00Z")-Date.parse(from+"T00:00:00Z"))/DAY+1;
      if(!validDate(from)||!validDate(to)||to>today||![7,14,30].includes(length)||data.expectedDays!==length||!timestamp(data.fetchedAt))throw Error("V4-hakujakso on virheellinen.");
      requestedDates=Array.from({length},(_,i)=>new Date(Date.parse(from+"T00:00:00Z")+i*DAY).toISOString().slice(0,10));
      label=from+" – "+to;
      if(!Array.isArray(data.failedDays)||!Array.isArray(data.emptyDays))throw Error("V4-haun tulostiedot puuttuvat.");
      const classified=[...data.days.map(d=>d?.date),...data.emptyDays,...data.failedDays.map(d=>d?.date)];
      if(classified.length!==length||new Set(classified).size!==length||classified.some(d=>!requestedDates.includes(d)))throw Error("V4-haun päivät eivät täsmää.");
      errors=data.failedDays.map(d=>({date:d.date,error:typeof d.error==="string"?d.error.slice(0,160):"Tuntematon virhe"}));empty=data.emptyDays.length;
    }else{
      if(data.format!==FORMAT||typeof data.month!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(data.month))throw Error("Valitse V4-yhteystyökalun lataama JSON.");
      label=data.month;errors=Array.isArray(data.failedDays)?data.failedDays.filter(d=>validDate(d?.date)).map(d=>({date:d.date,error:typeof d.error==="string"?d.error.slice(0,160):"Tuntematon virhe"})):[];empty=Array.isArray(data.emptyDays)?data.emptyDays.length:0;
    }
    const seen=new Set(),rows=[],stats={days:data.days.length,rawSteps:0,rawMet:0,rawClasses:0,classes:0,classMinutes:0,steps:0,met:0,metMinutes:0,intervals:[],metNonpositiveDays:0,metUnusableDays:0,goal:0,goalTargets:0};
    const intervals=new Set();
    for(const day of data.days){
      if(!validDate(day?.date)||(rolling?!requestedDates.includes(day.date):!day.date.startsWith(data.month+"-"))||day.date>today||seen.has(day.date))throw Error("V4-tiedostossa on virheellinen tai toistuva päivä.");
      seen.add(day.date);
      const deviceGroups=Array.isArray(day.devices)?day.devices:[];
      const series=deviceGroups.filter(Array.isArray).flat();
      const rawMet=series.filter(s=>Array.isArray(s?.met?.values)&&s.met.values.length);
      if(series.some(s=>Array.isArray(s?.steps?.values)&&s.steps.values.length))stats.rawSteps++;
      if(series.some(s=>Array.isArray(s?.classes)&&s.classes.length))stats.rawClasses++;
      if(rawMet.length){
        stats.rawMet++;
        for(const s of rawMet){const i=Number(s.met.interval);if(Number.isSafeInteger(i)&&i>0&&i<=DAY)intervals.add(i)}
        if(!rawMet.some(s=>s.met.values.some(v=>typeof v==="number"&&v>0)))stats.metNonpositiveDays++;
      }
      const summary=sanitize(summarizeDay(day));
      if(summary){
        if(summary.stepMinutes>0)stats.steps++;
        if(summary.classMinutes>0){stats.classes++;stats.classMinutes+=summary.classMinutes}
        if(summary.metMinutes>0){stats.met++;stats.metMinutes+=summary.metMinutes}
        if(summary.goalTarget>0)stats.goalTargets++;
        if(goal(summary)!==null)stats.goal++;
        if(rolling)for(const [coverage,stamp] of groups)if(summary[coverage]!==undefined)summary[stamp]=data.fetchedAt;
        rows.push({date:day.date,v4:summary});
      }
      if(rawMet.length&&!summary?.metMinutes)stats.metUnusableDays++;
    }
    stats.intervals=[...intervals].sort((a,b)=>a-b).slice(0,20);
    return {month:label,rows,stats,errors,empty,requestedDates,requested:Number.isInteger(data.expectedDays)&&data.expectedDays>=1&&data.expectedDays<=31?data.expectedDays:null};
  }
  function mergedSummary(old,incoming){
    const a=sanitize(old)||{},b=sanitize(incoming)||{},out={...a};
    for(const [coverage,stamp,fields] of groups){
      if(b[coverage]===undefined)continue;
      const dated=!!b[stamp], oldDated=!!a[stamp];
      // Never replace a more complete measurement with a shorter one.
      // A newer manual export can correct an equally covered measurement.
      const duration=fields.length>1;
      let use=a[coverage]===undefined;
      if(!use){
        if(duration){
          use=b[coverage]>a[coverage] || (b[coverage]===a[coverage]&&dated&&(!oldDated||b[stamp]>=a[stamp]));
          if(coverage==="goalMinutes"&&b[coverage]===a[coverage]&&!oldDated&&!dated)use=true;
        }else use=dated?(!oldDated||b[stamp]>=a[stamp]):!oldDated;
        if(dated&&oldDated&&b[stamp]<a[stamp])use=false;
      }
      if(use){
        for(const k of fields)out[k]=b[k];
        if(dated)out[stamp]=b[stamp];
        else if(!oldDated)delete out[stamp];
      }
    }
    return sanitize(out);
  }
  function merge(current,rows){
    const original=new Map(current.daily.map(x=>[x.date,x])),daily=new Map(original),seen=new Set();let filledSteps=0,metDays=0,added=0,changed=0,unchanged=0,refreshed=0;
    for(const row of rows){
      const old=daily.get(row.date),v4=mergedSummary(old?.v4,row.v4);if(!v4)continue;
      const next={...(old||{date:row.date,source:"import"}),v4};
      // V4-owned steps or legacy estimates matching the old V4 estimate can
      // be refreshed. Manual / checked or conflicting totals stay untouched.
      if(next.steps===undefined||next.steps===null){if(v4.steps!==undefined){next.steps=v4.steps;next.stepsMethod="v4-estimated";filledSteps++}}
      else if(v4.steps!==undefined&&(next.stepsMethod==="v4-estimated"||
        (next.stepsMethod==="samples-estimated"&&row.v4.stepFetchedAt&&old.v4?.steps===old.steps&&v4.stepFetchedAt===row.v4.stepFetchedAt))){
        next.steps=v4.steps;next.stepsMethod="v4-estimated";
      }
      seen.add(row.date);daily.set(row.date,next);
    }
    for(const date of seen){
      const old=original.get(date),next=daily.get(date);
      if(next.v4.metMinutes!==undefined)metDays++;
      if(!old)added++;
      else if(JSON.stringify(old)!==JSON.stringify(next)){
        const measured=r=>{const v4={...r.v4};for(const [,stamp] of groups)delete v4[stamp];return {...r,v4}};
        if(JSON.stringify(measured(old))!==JSON.stringify(measured(next)))changed++;
        else {unchanged++;refreshed++}
      }else unchanged++;
    }
    return {data:{...current,daily:[...daily.values()]},updated:added+changed+refreshed,added,changed,unchanged,refreshed,filledSteps,metDays};
  }
  const weight=v=>typeof v==="number"&&Number.isFinite(v)&&v>=20&&v<=400?v:null;
  function refWeight(settings){return weight((Array.isArray(settings)?settings:[]).find(x=>x.key==="v4-weight")?.kg)}
  const DEFAULT_FACTOR=0.8443;
  // Shared activity-goal calibration, separate from energy calibration.
  const GOAL_FACTOR=0.3323;
  const factor=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0.1&&v<=3?v:null;
  function refFactor(settings){return factor((Array.isArray(settings)?settings:[]).find(x=>x.key==="v4-calorie-factor")?.factor)??DEFAULT_FACTOR}
  function goal(v){if(v.goalPercent!==undefined)return v.goalPercent;return v.goalTarget>0&&v.goalMinutes>0?v.goalNet/v.goalTarget*100*GOAL_FACTOR:null}
  function derive(row,kg,k=DEFAULT_FACTOR){
    const v=sanitize(row.v4);if(!v)return row;
    const out={...row};
    const g=goal(v);if(g!==null)Object.assign(out,{v4Goal:g,v4GoalEstimated:v.goalPercent===undefined,v4GoalMinutes:v.goalMinutes??0});
    if(v.classMinutes>0)Object.assign(out,{v4ClassMinutes:v.classMinutes,v4ClassLightMin:v.classLightMin,v4ClassModerateMin:v.classModerateMin,v4ClassVigorousMin:v.classVigorousMin});
    if(v.metMinutes===undefined)return out;
    Object.assign(out,{v4Minutes:v.metMinutes,v4MetSum:v.metSum,v4MeanMet:v.metSum/v.metMinutes,v4ActiveMin:v.lightMin+v.moderateMin+v.vigorousMin,v4LightMin:v.lightMin,v4ModerateMin:v.moderateMin,v4VigorousMin:v.vigorousMin});
    // Energy proxy: 1 MET ≈ 1 kcal/kg/hour, observed minutes only.
    if(weight(kg)!==null)out.v4TotalKcal=v.metSum*kg/60*(factor(k)??DEFAULT_FACTOR);
    return out;
  }
  function coverage(daily){
    const months=new Map();
    for(const row of daily){
      const v=sanitize(row.v4);if(!v||!validDate(row.date))continue;
      const key=row.date.slice(0,7),m=months.get(key)||{key,steps:0,met:0,metMinutes:0,classes:0,classMinutes:0,goal:0,goalTargets:0};
      if(v.stepMinutes>0)m.steps++;
      if(v.metMinutes>0){m.met++;m.metMinutes+=v.metMinutes}
      if(v.classMinutes>0){m.classes++;m.classMinutes+=v.classMinutes}
      if(v.goalTarget>0)m.goalTargets++;if(goal(v)!==null)m.goal++;
      months.set(key,m);
    }
    return [...months.values()].sort((a,b)=>b.key.localeCompare(a.key));
  }
  const api={FORMAT,RANGE_FORMAT,parse,sanitize,merge,derive,refWeight,weight,refFactor,factor,DEFAULT_FACTOR,GOAL_FACTOR,mergedSummary,summarizeDay,coverage};
  if(typeof module!=="undefined")module.exports=api;else root.PolarV4=api;
})(typeof window!=="undefined"?window:globalThis);
