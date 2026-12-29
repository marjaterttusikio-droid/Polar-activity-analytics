/* Local encrypted transfer and FatSecret daily diagnostic snapshots. */
(function(root){
  "use strict";
  const FORMAT="polar-encrypted-transfer",VERSION=1,ITERATIONS=600000,SOURCE="com.fatsecret.android",PAYLOAD="polar-fatsecret-nutrition-1",MAX_FILE=1024*1024;
  const FIELDS=Object.freeze({
    energyKcal:"kcal",proteinG:"g",carbohydrateG:"g",fatG:"g",fiberG:"g",saturatedFatG:"g",sugarG:"g",sodiumMg:"mg",
    energyFromFatKcal:"kcal",monounsaturatedFatG:"g",polyunsaturatedFatG:"g",unsaturatedFatG:"g",transFatG:"g",
    cholesterolMg:"mg",caffeineMg:"mg",calciumMg:"mg",ironMg:"mg",magnesiumMg:"mg",potassiumMg:"mg",zincMg:"mg",phosphorusMg:"mg",chlorideMg:"mg",copperMg:"mg",manganeseMg:"mg",seleniumUg:"µg",chromiumUg:"µg",iodineUg:"µg",molybdenumUg:"µg",
    vitaminAUg:"µg",vitaminCMg:"mg",vitaminDUg:"µg",vitaminEMg:"mg",vitaminKUg:"µg",thiaminMg:"mg",riboflavinMg:"mg",niacinMg:"mg",pantothenicAcidMg:"mg",vitaminB6Mg:"mg",vitaminB12Ug:"µg",biotinUg:"µg",folateUg:"µg",folicAcidUg:"µg"
  });
  const LABELS={energyKcal:"Energia",proteinG:"Proteiinit",carbohydrateG:"Hiilihydraatit",fatG:"Rasvat",fiberG:"Ravintokuitu",saturatedFatG:"Tyydyttynyt rasva",sugarG:"Sokerit",sodiumMg:"Natrium"};
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const fail=msg=>{throw new Error(msg)};
  function date(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>="1980-01-01"&&v<="2100-12-31"&&Number.isFinite(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v}
  function stamp(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(v)||!date(v.slice(0,10))||!Number.isFinite(Date.parse(v)))return null;return new Date(v).toISOString()}
  function bounds(from,to){if(!date(from)||!date(to))fail("Virheellinen ajanjakso.");const n=(Date.parse(to)-Date.parse(from))/86400000+1;if(![7,14,30].includes(n))fail("Sallittu ajanjakso on 7, 14 tai 30 päivää.");return Array.from({length:n},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10));}
  function sanitizeDay(row,fetchedAt){
    if(!obj(row)||!date(row.date)||!Number.isSafeInteger(row.records)||row.records<0||row.records>100000||!obj(row.nutrients)||!stamp(fetchedAt))fail("Virheellinen ravitsemuspäivä.");
    const nutrients={};
    for(const k of Object.keys(row.nutrients)){
      if(!Object.hasOwn(FIELDS,k))fail("Tuntematon ravintoaine.");
      const v=row.nutrients[k];
      if(!obj(v)||typeof v.sum!=="number"||!Number.isFinite(v.sum)||v.sum<0||v.sum>1e10||!Number.isSafeInteger(v.count)||v.count<1||v.count>row.records)fail("Virheellinen ravintoainearvo.");
      nutrients[k]={sum:v.sum,count:v.count};
    }
    return {key:"nutrition-"+row.date,date:row.date,source:SOURCE,fetchedAt:stamp(fetchedAt),records:row.records,nutrients};
  }
  function parse(payload){
    if(!obj(payload)||payload.format!==PAYLOAD||payload.source!==SOURCE||payload.timeZone!=="Europe/Helsinki"||!stamp(payload.fetchedAt)||!Array.isArray(payload.days))fail("Ravitsemustiedoston muoto ei kelpaa.");
    const dates=bounds(payload.from,payload.to);
    const fetchedDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(payload.fetchedAt));
    if(payload.to>=fetchedDay||Date.parse(payload.fetchedAt)>Date.now()+86400000)fail("Hakuaika tai ajanjakso on virheellinen.");
    if(payload.days.length!==dates.length)fail("Päiväaineisto on vajaa. Mitään ei tallennettu.");
    const seen=new Set(),rows=[];
    for(const v of payload.days){const row=sanitizeDay(v,payload.fetchedAt);if(!dates.includes(row.date)||seen.has(row.date))fail("Päivämäärä puuttuu tai toistuu.");seen.add(row.date);rows.push(row);}
    return {from:payload.from,to:payload.to,rows:rows.sort((a,b)=>a.date.localeCompare(b.date))};
  }
  function records(settings){
    const map=new Map();
    for(const r of Array.isArray(settings)?settings:[]){
      if(r?.key!=="nutrition-"+r?.date||r.source!==SOURCE)continue;
      try{const row=sanitizeDay(r,r.fetchedAt),old=map.get(row.key);if(row.records>0&&(!old||row.fetchedAt>old.fetchedAt))map.set(row.key,row);}catch(_){}
    }
    return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function comparable(row){return JSON.stringify([row.records,Object.keys(row.nutrients).sort().map(k=>[k,row.nutrients[k].sum,row.nutrients[k].count])]);}
  function merge(data,rows){
    const map=new Map(records(data.settings).map(r=>[r.key,r]));
    const stats={added:0,changed:0,unchanged:0,empty:0,older:0,conflicts:0,refreshed:0};
    for(const r of rows){
      const old=map.get(r.key);
      // A successful empty read may reflect a delayed source sync. Preserve old data.
      if(!r.records){stats.empty++;continue;}
      if(old&&r.fetchedAt<old.fetchedAt){stats.older++;continue;}
      if(old&&r.fetchedAt===old.fetchedAt&&comparable(r)!==comparable(old)){stats.conflicts++;continue;}
      if(!old)stats.added++;
      else if(comparable(r)!==comparable(old))stats.changed++;
      else {stats.unchanged++;if(r.fetchedAt===old.fetchedAt)continue;stats.refreshed++;}
      map.set(r.key,r);
    }
    const updated=stats.added+stats.changed+stats.refreshed;
    return {data:updated?{...data,settings:data.settings.filter(x=>!String(x?.key||"").startsWith("nutrition-")).concat([...map.values()])}:data,stats,updated};
  }
  function from64(s,max){if(typeof s!=="string"||s.length>Math.ceil(max/3)*4||s.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(s))fail("Salattu tiedosto ei kelpaa.");const b=root.atob(s);if(b.length>max)fail("Salattu tiedosto on liian suuri.");return Uint8Array.from(b,c=>c.charCodeAt(0));}
  function passwordOk(p){return typeof p==="string"&&/^[\x20-\x7e]{20,128}$/.test(p)&&p.trim().length>=20}
  async function decrypt(envelope,password,kind="nutrition"){
    if(!passwordOk(password))fail("Anna siirtosalasana (20–128 ASCII-merkkiä).");
    if(!obj(envelope)||envelope.format!==FORMAT||envelope.version!==VERSION||envelope.kind!==kind||envelope.iterations!==ITERATIONS||!["nutrition","v4"].includes(kind))fail("Salatun siirtotiedoston muoto ei kelpaa.");
    const limit=kind==="v4"?20*1024*1024:MAX_FILE;
    const salt=from64(envelope.salt,16),iv=from64(envelope.iv,12),ciphertext=from64(envelope.ciphertext,limit);
    if(salt.length!==16||iv.length!==12||ciphertext.length<16)fail("Salatun tiedoston rakenne on virheellinen.");
    const c=root.crypto.subtle,p=enc.encode(password);let material;
    try{material=await c.importKey("raw",p,"PBKDF2",false,["deriveKey"]);}finally{p.fill(0)}
    const key=await c.deriveKey({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["decrypt"]);
    let plain;
    try{plain=new Uint8Array(await c.decrypt({name:"AES-GCM",iv,additionalData:enc.encode(FORMAT+":1:"+kind+":"+ITERATIONS),tagLength:128},key,ciphertext));}
    catch(_){fail("Siirtosalasana on väärä tai tiedosto on muuttunut.");}
    try{return JSON.parse(dec.decode(plain));}catch(_){fail("Salattu sisältö ei ole kelvollista JSONia.");}finally{plain.fill(0)}
  }
  const api={FORMAT,VERSION,ITERATIONS,SOURCE,PAYLOAD,MAX_FILE,FIELDS,LABELS,parse,records,merge,passwordOk,decrypt};
  if(typeof module!=="undefined")module.exports=api;else root.PolarNutrition=api;
})(typeof window!=="undefined"?window:globalThis);
