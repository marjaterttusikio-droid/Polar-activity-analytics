/* Local Polar Flow archive importer. Only allowlisted summaries are retained.
   No network, external libraries, raw routes, profiles, or sample storage. */
(function(root){
  "use strict";
  const MAX_ENTRY=40*1024*1024,MAX_CENTRAL=32*1024*1024,MAX_ENTRIES=30000;
  const decoder=new TextDecoder("utf-8",{fatal:true});
  const u16=(v,p)=>v.getUint16(p,true),u32=(v,p)=>v.getUint32(p,true);
  const bytes=async(blob,start,end)=>new Uint8Array(await blob.slice(start,end).arrayBuffer());
  const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
  const base=n=>n.split(/[/\\]/).pop();
  const classify=n=>/^training-session[-_].*\.json$/i.test(base(n))?"training":/^activity[-_].*\.json$/i.test(base(n))?"activity":/^training-target/i.test(base(n))?"target":/^fitness-test/i.test(base(n))?"fitness":"other";
  const fail=m=>{throw new Error(m)};
  const check=(v,m)=>{if(!v)fail(m)};
  const CRC=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0});
  function crc32(a){let c=0xffffffff;for(const b of a)c=CRC[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0}
  async function entries(blob){
    check(blob.size>=22&&blob.size<=0xffffffff,"ZIP-tiedoston koko tai muoto ei ole tuettu (ZIP64 ei ole tuettu).");
    const start=Math.max(0,blob.size-65557),tail=await bytes(blob,start,blob.size),v=view(tail);
    let at=-1;
    for(let i=tail.length-22;i>=0;i--)if(u32(v,i)===0x06054b50&&i+22+u16(v,i+20)===tail.length){at=i;break}
    check(at>=0,"ZIP-tiedoston hakemistoa ei löytynyt.");
    const count=u16(v,at+10),len=u32(v,at+12),offset=u32(v,at+16);
    check(u16(v,at+4)===0&&u16(v,at+6)===0&&u16(v,at+8)===count&&count<=MAX_ENTRIES&&len<=MAX_CENTRAL&&offset+len<=start+at,"ZIP64, osiin jaettu tai liian suuri ZIP ei ole tuettu.");
    const cd=await bytes(blob,offset,offset+len),d=view(cd),out=[];let p=0;
    for(let i=0;i<count;i++){
      check(p+46<=len&&u32(d,p)===0x02014b50,"ZIP-hakemisto on vioittunut.");
      const nl=u16(d,p+28),xl=u16(d,p+30),cl=u16(d,p+32),end=p+46+nl+xl+cl;
      check(end<=len&&u16(d,p+34)===0,"ZIP-hakemisto on vioittunut.");
      let name;try{name=decoder.decode(cd.subarray(p+46,p+46+nl))}catch(_){name=""}
      if(name&&!name.endsWith("/"))out.push({name,kind:classify(name),flags:u16(d,p+8),method:u16(d,p+10),crc:u32(d,p+16),compressed:u32(d,p+20),size:u32(d,p+24),offset:u32(d,p+42),boundary:offset});
      p=end;
    }
    check(p===len,"ZIP-hakemiston loppu ei täsmää.");
    return out;
  }
  async function readEntry(blob,e,alive){
    check(e.size<=MAX_ENTRY&&e.compressed<=MAX_ENTRY,"Tiedosto ylittää 40 MiB:n rajan.");
    check(!(e.flags&1)&&[0,8].includes(e.method),"Salasanasuojattu tai tuntematon pakkaustapa.");
    check(e.offset+30<=e.boundary,"Virheellinen ZIP-tiedosto.");
    const h=view(await bytes(blob,e.offset,e.offset+30));
    check(u32(h,0)===0x04034b50&&u16(h,8)===e.method&&!(u16(h,6)&1),"Virheellinen ZIP-tiedoston otsake.");
    const first=e.offset+30+u16(h,26)+u16(h,28);
    check(first+e.compressed<=e.boundary,"Virheellinen ZIP-tiedoston koko.");
    let a;
    if(e.method===0){check(e.compressed===e.size,"Virheellinen ZIP-koko.");a=await bytes(blob,first,first+e.compressed)}
    else{
      check(typeof root.DecompressionStream==="function","Selaimen ZIP-purku ei ole käytettävissä. Päivitä Chrome.");
      const r=blob.slice(first,first+e.compressed).stream().pipeThrough(new root.DecompressionStream("deflate-raw")).getReader();
      a=new Uint8Array(e.size);let pos=0;
      try{while(true){if(!alive())fail("Tuonti keskeytetty.");const {done,value}=await r.read();if(done)break;check(pos+value.length<=e.size,"ZIP-purku ylitti ilmoitetun koon.");a.set(value,pos);pos+=value.length}check(pos===e.size,"ZIP-tiedosto on vioittunut.")}
      finally{try{await r.cancel()}catch(_){}}
    }
    check(crc32(a)===e.crc,"ZIP-tiedoston tarkistussumma ei täsmää.");
    return JSON.parse(decoder.decode(a).replace(/^\uFEFF/,""));
  }
  const object=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const num=(x,max)=>typeof x==="number"&&Number.isFinite(x)&&x>=0&&x<=max?x:null;
  const first=(...xs)=>xs.find(x=>x!==null&&x!==undefined)??null;
  function date(x){if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}(?:$|T| )/.test(x))return null;const t=x.slice(0,10),d=new Date(t+"T00:00:00Z");return !isNaN(d)&&d.toISOString().slice(0,10)===t&&t>="1980-01-01"&&t<="2100-12-31"?t:null}
  const filenameDate=n=>date(base(n).match(/(?:^|[-_])(\d{4}-\d{2}-\d{2})(?:[-_.]|$)/)?.[1]);
  function isoMinutes(x){
    if(typeof x!=="string")return null;
    const m=/^P(?:(\d+(?:\.\d+)?)D)?T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(x);
    if(!m||!m.slice(1).some(Boolean))return null;
    return num((+(m[1]||0))*1440+(+(m[2]||0))*60+(+(m[3]||0))+(+(m[4]||0))/60,5940);
  }
  const mins=x=>first(num(x?.durationMin,5940),isoMinutes(x?.duration),num(x?.durationMillis,356400000)===null?null:x.durationMillis/60000);
  const SPORT={RUNNING:"Juoksu",ROAD_RUNNING:"Juoksu",TRAIL_RUNNING:"Polkujuoksu",TREADMILL_RUNNING:"Juoksumatto",WALKING:"Kävely",NORDIC_WALKING:"Sauvakävely",HIKING:"Vaellus",CYCLING:"Pyöräily",ROAD_CYCLING:"Maantiepyöräily",MOUNTAIN_BIKING:"Maastopyöräily",INDOOR_CYCLING:"Sisäpyöräily",SWIMMING:"Uinti",POOL_SWIMMING:"Allasuinti",OPEN_WATER_SWIMMING:"Avovesiuinti",STRENGTH_TRAINING:"Kuntosali",CROSS_COUNTRY_SKIING:"Maastohiihto",SKATING:"Luistelu",YOGA:"Jooga",OTHER_INDOOR:"Muu sisäliikunta",OTHER_OUTDOOR:"Muu ulkoliikunta"};
  function sport(x){const s=typeof x==="string"?x:object(x)?x.name:null;return typeof s==="string"&&/^[A-Z0-9_]{1,80}$/.test(s)?(SPORT[s]||s.replace(/_/g," ")):"Tuntematon laji"}
  async function workout(o,name){
    if(!object(o)||!Array.isArray(o.exercises)||!o.exercises.length||!o.exercises.every(object))return null;
    const day=date(o.startTime)||filenameDate(name);if(!day)return null;
    const dur=mins(o),single=o.exercises.length===1?o.exercises[0]:null;
    const duration=dur??(single?mins(single):null);
    const sports=[...new Set(o.exercises.map(x=>sport(x.sport)))];
    // One session is one workout, even when multiple disciplines are present.
    const rawId=first(typeof o.identifier?.id==="string"?o.identifier.id:null,typeof o.id==="string"||typeof o.id==="number"?String(o.id):null,base(name).toLowerCase());
    const digest=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode("polar-flow-session:"+rawId));
    const id="polar-"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
    const r={id,date:day,sport:sports.length===1?sports[0]:"Monilaji ("+sports.join(" / ").slice(0,180)+")",source:"import"};
    if(duration!==null)r.durationMin=duration;
    // Explicit meter-labelled distance only; do not assume legacy distance units.
    const meters=first(num(o.distanceMeters,10000000),num(single?.distanceMeters,10000000));
    if(meters!==null)r.distanceKm=meters/1000;
    const avg=first(num(o.hrAvg,250),num(single?.hrAvg,250),num(o.heartRate?.average,250),num(single?.heartRate?.average,250));
    const max=first(num(o.hrMax,250),num(single?.hrMax,250),num(o.heartRate?.maximum,250),num(single?.heartRate?.maximum,250));
    if(avg!==null&&avg>0)r.avgHr=avg;if(max!==null&&max>0)r.maxHr=max;
    return r;
  }
  function activity(o,name){
    if(!object(o))return null;
    const day=first(date(o.date),date(o.activityDate),filenameDate(name));if(!day)return null;
    if(o.hasData===false)return null;
    // Only obvious daily summary fields: never convert raw MET, GPS, or
    // unlabelled calories into Polar's algorithm-derived results.
    const s=object(o.summary)?o.summary:object(o.activitySummary)?o.activitySummary:o;
    const sources=[s,o];
    const get=(keys,max)=>first(...sources.flatMap(x=>keys.map(k=>num(x[k],max))));
    const r={date:day,source:"import"};
    const steps=get(["steps","stepCount","totalSteps","activeSteps","active-steps"],250000);
    const active=first(get(["activeMinutes","activeTimeMinutes"],1440),...sources.map(x=>{const n=num(x.activeTimeSeconds,86400);return n===null?null:n/60}),...sources.map(x=>{const n=isoMinutes(x.activeTime);return n!==null&&n<=1440?n:null}));
    const total=get(["totalCalories","totalKiloCalories","totalKcal"],30000),cal=get(["activeCalories","activeKiloCalories","activeKcal","active-calories"],30000);
    if(steps!==null)r.steps=steps;if(active!==null)r.activeMinutes=active;
    if(total!==null)r.totalCalories=total;if(cal!==null&&(total===null||cal<=total))r.activeCalories=cal;
    return Object.keys(r).length>2?r:null;
  }
  function mergeDaily(old,row,stats){
    if(!old)return row;const out={...old};
    for(const k of ["steps","activeMinutes","totalCalories","activeCalories"]){if(row[k]===undefined)continue;if(old[k]===undefined||old[k]===null)out[k]=row[k];else if(old[k]!==row[k])stats.conflicts++}
    return out;
  }
  function previewMerge(current,incoming){
    const stats={newDays:0,newWorkouts:0,existingDays:0,existingWorkouts:0,conflicts:0};
    const daily=new Map(current.daily.map(x=>[x.date,x])),workouts=new Map(current.workouts.map(x=>[x.id,x]));
    for(const row of incoming.daily){const old=daily.get(row.date);stats[old?"existingDays":"newDays"]++;daily.set(row.date,mergeDaily(old,row,stats))}
    for(const row of incoming.workouts){const old=workouts.get(row.id);stats[old?"existingWorkouts":"newWorkouts"]++;if(!old)workouts.set(row.id,row);else{const out={...old};for(const k of ["sport","durationMin","distanceKm","avgHr","maxHr"]){if(row[k]===undefined)continue;if(old[k]===undefined||old[k]===null)out[k]=row[k];else if(old[k]!==row[k])stats.conflicts++}workouts.set(row.id,out)}}
    const settings=current.settings.filter(x=>x.key!=="app").concat({key:"app",source:"import",lastUpdated:new Date().toISOString()});
    return {data:{daily:[...daily.values()],workouts:[...workouts.values()],settings},stats};
  }
  async function scan(files,{progress=()=>{},alive=()=>true}={}){
    const daily=new Map(),workouts=new Map(),stats={total:0,processed:0,training:0,activity:0,target:0,fitness:0,other:0,unsupported:0,errors:0,duplicates:0,conflicts:0,missingDuration:0};
    const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
    const all=[];
    for(const f of files){check(alive(),"Tuonti keskeytetty.");if(/\.zip$/i.test(f.name)){const es=await entries(f);for(const e of es)all.push({f,e})}else all.push({f,e:{name:f.name,kind:classify(f.name),direct:true}});check(all.length<=MAX_ENTRIES,"Enintään 30 000 tiedostoa tuontia kohden.")}
    stats.total=all.length;progress({...stats});
    for(const {f,e} of all){
      check(alive(),"Tuonti keskeytetty.");
      if(e.kind!=="training"&&e.kind!=="activity"){stats[e.kind]++}
      else{
        stats[e.kind]++;
        try{
          let data;
          if(e.direct){check(f.size<=MAX_ENTRY,"Tiedosto liian suuri.");data=JSON.parse((await f.text()).replace(/^\uFEFF/,""))}
          else data=await readEntry(f,e,alive);
          if(!alive())fail("Tuonti keskeytetty.");
          if(e.kind==="training"){
            const row=await workout(data,e.name);
            if(!row)stats.unsupported++;
            else if(workouts.has(row.id))stats.duplicates++;
            else{workouts.set(row.id,row);if(row.durationMin===undefined)stats.missingDuration++}
          }else{
            const row=activity(data,e.name);
            if(!row)stats.unsupported++;
            else{const old=daily.get(row.date);if(old)stats.duplicates++;daily.set(row.date,mergeDaily(old,row,stats))}
          }
        }catch(_){if(!alive())fail("Tuonti keskeytetty.");stats.errors++}
      }
      stats.processed++;
      if(stats.processed%20===0||stats.processed===stats.total){progress({...stats});await yieldUI()}
    }
    check(alive(),"Tuonti keskeytetty.");
    const result={daily:[...daily.values()],workouts:[...workouts.values()],stats};
    stats.coverage=Object.fromEntries(["steps","activeMinutes","totalCalories","activeCalories"].map(k=>[k,result.daily.filter(r=>r[k]!==undefined).length]));
    return result;
  }
  const api={scan,workout,activity,entries,readEntry,previewMerge,isoMinutes,classify,crc32};
  if(typeof module!=="undefined")module.exports=api;else root.PolarHistoryImport=api;
})(typeof window!=="undefined"?window:globalThis);
