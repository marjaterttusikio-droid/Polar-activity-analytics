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
  const LABELS={energyKcal:"Energia",proteinG:"Proteiinit",carbohydrateG:"Hiilihydraatit",fatG:"Rasvat",fiberG:"Ravintokuitu",saturatedFatG:"Tyydyttynyt rasva",sugarG:"Sokerit",sodiumMg:"Natrium",cholesterolMg:"Kolesteroli",potassiumMg:"Kalium"};
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
  const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
  const fail=msg=>{throw new Error(msg)};
  function date(v){return typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&v>="1980-01-01"&&v<="2100-12-31"&&Number.isFinite(Date.parse(v))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v}
  function stamp(v){if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?Z$/.test(v)||!date(v.slice(0,10))||!Number.isFinite(Date.parse(v)))return null;return new Date(v).toISOString()}
  function bounds(from,to){if(!date(from)||!date(to))fail("Virheellinen ajanjakso.");const n=(Date.parse(to)-Date.parse(from))/86400000+1;if(![7,14,30].includes(n))fail("Sallittu ajanjakso on 7, 14 tai 30 päivää.");return Array.from({length:n},(_,i)=>new Date(Date.parse(from)+i*86400000).toISOString().slice(0,10));}
  const MEALS={breakfast:"Aamiainen",lunch:"Lounas",dinner:"Päivällinen",snack:"Välipalat/Muut"};
  function repairLabel(v){
    // Some reports encode Finnish text as UTF-8 interpreted as Latin-1.
    if(/[ÃÂ]/.test(v)&&[...v].every(c=>c.charCodeAt(0)<=255)){
      try{return dec.decode(Uint8Array.from(v,c=>c.charCodeAt(0)))}catch(_){}
    }
    return v;
  }
  const cleanLabel=v=>typeof v==="string"?v.replace(/[\x00-\x1f\x7f]/g," ").trim().slice(0,512):"";
  function mealKey(v){
    const t=repairLabel(v).toLowerCase().replace(/\s+/g,"");
    const names={aamiainen:"breakfast",breakfast:"breakfast",lounas:"lunch",lunch:"lunch",päivällinen:"dinner",illallinen:"dinner",dinner:"dinner","välipalat/muut":"snack",välipalat:"snack","snacks/other":"snack","snacks/others":"snack",snacks:"snack"};return Object.hasOwn(names,t)?names[t]:null;
  }
  function cleanValues(v){
    const out={};
    if(obj(v))for(const k of Object.keys(v).sort())if(Object.hasOwn(FIELDS,k)&&typeof v[k]==="number"&&Number.isFinite(v[k])&&v[k]>=0&&v[k]<=1e10)out[k]=v[k];
    return out;
  }
  function amount(label){
    // If the same portion explicitly includes mass and volume, prefer mass.
    // Do not count the same energy twice in the separate density summaries.
    const t=label.trim();
    const m=/(?:^|,\s*)(\d+(?:[.,]\d+)?)\s*(kg|g)\s*,\s*\d+(?:[.,]\d+)?\s*(?:ml|l)$/i.exec(t)
      ||/(?:^|,\s*)(\d+(?:[.,]\d+)?)\s*(kg|g|ml|l)$/i.exec(t);
    if(!m)return null;
    const n=Number(m[1].replace(",",".")),unit=m[2].toLowerCase();
    const value=n*(unit==="kg"||unit==="l"?1000:1);
    return Number.isFinite(value)&&value>0&&value<=1e7?{value,unit:unit==="g"||unit==="kg"?"g":"ml"}:null;
  }
  // Edible portion reference weights: Health Canada CNF 1704 (banana),
  // FatSecret generic boiled egg servings (37, 44, 50 g). Only exact
  // generic food names and explicit small/medium/large portions qualify.
  function estimatedAmount(name,label){
    const food=String(name).trim().toLowerCase(),t=String(label).trim().toLowerCase();
    const banana=/^(banaani|banaanit|banana|bananas)$/.test(food);
    const egg=/^(keitetty kananmuna|keitetyt kananmunat|boiled egg|boiled eggs|hard-boiled egg|hard-boiled eggs|hard boiled egg|hard boiled eggs)$/.test(food);
    if(!banana&&!egg)return null;
    const m=/^(\d+(?:[.,]\d+)?)\s+(pieni|pientä|pienikokoinen|pienikokoista|keskikokoinen|keskikokoista|suuri|suurta|iso|isoa|suurikokoinen|suurikokoista|isokokoinen|isokokoista|small|medium|large)(?:\s+(?:kpl|banaani|banaania|banana|bananas|kananmuna|kananmunaa|egg|eggs))?(?:\s*\((?:pituus\s+)?\d+(?:[.,]\d+)?\s*cm\s*[-–—]\s*\d+(?:[.,]\d+)?\s*cm(?:\s+long)?\))?$/.exec(t);
    if(!m||egg&&t.includes("("))return null;
    const size=/^(pieni|pientä|pienikokoinen|pienikokoista|small)$/.test(m[2])?0:/^(keskikokoinen|keskikokoista|medium)$/.test(m[2])?1:2;
    const pieces=Number(m[1].replace(",",".")),value=pieces*(banana?[101,118,136]:[37,44,50])[size];
    return Number.isFinite(value)&&value>0&&value<=1e7?{value,unit:"g",estimated:true,pieces}:null;
  }
  function cleanDiary(raw){
    if(!Array.isArray(raw)||raw.length>4)return undefined;
    const result=[],seen=new Set();
    for(const m of raw){
      if(!obj(m)||!Object.hasOwn(MEALS,m.key)||seen.has(m.key)||!Array.isArray(m.foods)||m.foods.length>2000)return undefined;
      seen.add(m.key);
      const foods=[];
      for(const f of m.foods){
        const name=cleanLabel(f?.name),portion=cleanLabel(f?.portion),nutrients=cleanValues(f?.nutrients);
        if(!name||!Object.keys(nutrients).length)return undefined;
        foods.push({name,portion,nutrients});
      }
      result.push({key:m.key,nutrients:cleanValues(m.nutrients),foods});
    }
    return result.some(m=>m.foods.length)?result:undefined;
  }
  function proteinRatio(energy,protein){
    if(!Number.isFinite(energy)||energy<=0||!Number.isFinite(protein)||protein<0||protein*4>energy)return null;
    return protein/energy*100;
  }
  function density(entries,unit){
    let energy=0,quantity=0,n=0;
    for(const f of entries){
      const a=amount(f.portion),e=f.nutrients.energyKcal;
      if(a?.unit!==unit||!Number.isFinite(e)||e<0)continue;
      energy+=e;quantity+=a.value;n++;
    }
    return {value:quantity>0?energy/quantity*100:null,quantity:quantity||null,n,total:entries.length};
  }
  function sanitizeDay(row,fetchedAt){
    if(!obj(row)||!date(row.date)||!Number.isSafeInteger(row.records)||row.records<0||row.records>100000||!obj(row.nutrients)||!stamp(fetchedAt))fail("Virheellinen ravitsemuspäivä.");
    const nutrients={};
    for(const k of Object.keys(row.nutrients)){
      if(!Object.hasOwn(FIELDS,k))fail("Tuntematon ravintoaine.");
      const v=row.nutrients[k];
      if(!obj(v)||typeof v.sum!=="number"||!Number.isFinite(v.sum)||v.sum<0||v.sum>1e10||!Number.isSafeInteger(v.count)||v.count<1||v.count>row.records)fail("Virheellinen ravintoainearvo.");
      nutrients[k]={sum:v.sum,count:v.count};
    }
    const out={key:"nutrition-"+row.date,date:row.date,source:SOURCE,fetchedAt:stamp(fetchedAt),records:row.records,nutrients};
    if(row.method==="fatsecret-csv"){
      if(row.records!==1)fail("CSV-päivän yhteenveto on virheellinen.");
      out.method="fatsecret-csv"; // Accept legacy metadata, but never use it as day status.
      if(row.partial===true)out.partial=true;
      const diary=cleanDiary(row.diary);if(diary)out.diary=diary;
    }
    return out;
  }
  function parse(payload){
    if(!obj(payload)||payload.format!==PAYLOAD||payload.source!==SOURCE||payload.timeZone!=="Europe/Helsinki"||!stamp(payload.fetchedAt)||!Array.isArray(payload.days))fail("Ravitsemustiedoston muoto ei kelpaa.");
    const dates=bounds(payload.from,payload.to);
    const fetchedDay=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Helsinki",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(payload.fetchedAt));
    if(payload.to>=fetchedDay||Date.parse(payload.fetchedAt)>Date.now()+86400000)fail("Hakuaika tai ajanjakso on virheellinen.");
    if(payload.days.length!==dates.length)fail("Päiväaineisto on vajaa. Mitään ei tallennettu.");
    const seen=new Set(),rows=[];
    for(const v of payload.days){const row=sanitizeDay({...v,method:undefined,partial:undefined},payload.fetchedAt);if(!dates.includes(row.date)||seen.has(row.date))fail("Päivämäärä puuttuu tai toistuu.");seen.add(row.date);rows.push(row);}
    return {from:payload.from,to:payload.to,rows:rows.sort((a,b)=>a.date.localeCompare(b.date))};
  }
  // FatSecret Detailed Report CSV. Day totals authoritative; meal/food details separate.
  const CSV_FIELDS=Object.freeze({
    "cal(kcal)":"energyKcal","rasva(g)":"fatG","tneet(g)":"saturatedFatG","hh(g)":"carbohydrateG","kuitu(g)":"fiberG",
    "sok.(g)":"sugarG","prot(g)":"proteinG","nat.(mg)":"sodiumMg","kol.(mg)":"cholesterolMg","kalium(mg)":"potassiumMg",
    "cals(kcal)":"energyKcal","fat(g)":"fatG","sat(g)":"saturatedFatG","carbs(g)":"carbohydrateG","fiber(g)":"fiberG",
    "sugar(g)":"sugarG","prot.(g)":"proteinG","sod(mg)":"sodiumMg","chol(mg)":"cholesterolMg","potas(mg)":"potassiumMg"
  });
  const FI_MONTHS=["tammikuuta","helmikuuta","maaliskuuta","huhtikuuta","toukokuuta","kesäkuuta","heinäkuuta","elokuuta","syyskuuta","lokakuuta","marraskuuta","joulukuuta"];
  const FI_DAYS=["sunnuntai","maanantai","tiistai","keskiviikko","torstai","perjantai","lauantai"];
  const EN_MONTHS=["january","february","march","april","may","june","july","august","september","october","november","december"];
  const EN_DAYS=["sunday","monday","tuesday","wednesday","thursday","friday","saturday"];
  function decodeCell(s){
    return String(s).replace(/^\uFEFF|^ï»¿/,"").replace(/&#(x[0-9a-f]+|[0-9]+);/gi,(_,code)=>{
      const n=code[0].toLowerCase()==="x"?parseInt(code.slice(1),16):Number(code);
      return Number.isInteger(n)&&n>=32&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):"";
    }).trim();
  }
  function csvRows(text){
    if(typeof text!=="string"||text.length>MAX_FILE||text.includes("\0"))fail("CSV-tiedosto ei kelpaa tai on liian suuri.");
    text=text.replace(/^\uFEFF|^ï»¿/,"");
    const rows=[];let row=[],cell="",quoted=false,closed=false;
    const value=()=>{row.push(cell);cell="";closed=false;if(row.length>100)fail("CSV-tiedostossa on liian monta saraketta.");};
    const line=()=>{value();rows.push(row);row=[];if(rows.length>100000)fail("CSV-tiedostossa on liian monta riviä.");};
    for(let i=0;i<text.length;i++){
      const ch=text[i];
      if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=ch;continue;}
      if(ch===","){value();continue;}
      if(ch==="\r"||ch==="\n"){if(ch==="\r"&&text[i+1]==="\n")i++;line();continue;}
      if(closed)fail("CSV-tiedostossa on virheellinen lainausmerkki.");
      if(ch==='"'){if(cell.length)fail("CSV-tiedoston sarake ei kelpaa.");quoted=true;}else cell+=ch;
    }
    if(quoted)fail("CSV-tiedoston viimeinen lainausmerkki puuttuu.");
    if(row.length||cell.length||closed)line();
    return rows;
  }
  function csvDate(label){
    const l=decodeCell(label).toLowerCase();
    const m=/^([a-zäöå]+),\s+([a-zäöå]+)\s+(\d{1,2}),\s+(\d{4})$/.exec(l);
    if(!m)return null;
    const fi=FI_DAYS.includes(m[1]),en=EN_DAYS.includes(m[1]);
    if(!fi&&!en)return null;
    const months=fi?FI_MONTHS:EN_MONTHS,weekdays=fi?FI_DAYS:EN_DAYS,month=months.indexOf(m[2])+1;
    const d=m[4]+"-"+String(month).padStart(2,"0")+"-"+m[3].padStart(2,"0");
    if(!date(d)||weekdays[new Date(d+"T00:00:00Z").getUTCDay()]!==m[1])fail("CSV-raportissa on virheellinen päivämäärä.");
    return d;
  }
  function csvNumber(cell){
    const s=decodeCell(cell);
    if(!s||s==="-"||s==="—")return null;
    if(!/^\d+(?:[.,]\d+)?$/.test(s))fail("Päiväyhteenvedossa on virheellinen ravintoaineluku.");
    const v=Number(s.replace(",","."));
    if(!Number.isFinite(v)||v>1e10)fail("Päiväyhteenvedon ravintoaineluku ei kelpaa.");
    return v;
  }
  function parseCSV(text,today,now=new Date().toISOString()){
    if(!date(today)||!stamp(now))fail("Virheellinen tuontipäivä.");
    const input=csvRows(text);
    if(!input.some(r=>/^#\s*Food Diary Report\s*-\s*Detailed Report$/i.test(decodeCell(r[0]))))fail("Valitse FatSecretin yksityiskohtainen Food Diary Report -CSV.");
    let details=false,header=null,seen=new Map(),empty=0,dayItem=null,meals=[],meal=null,lastFood=null;
    function finishDay(){
      if(dayItem){
        const diary=cleanDiary(meals);
        if(diary){
          if(dayItem.diary&&JSON.stringify(dayItem.diary)!==JSON.stringify(diary))fail("CSV-raportissa on ristiriitaisia ruokapäiväkirjoja samalle päivälle.");
          dayItem.diary=diary;
        }
      }
      dayItem=null;meals=[];meal=null;lastFood=null;
    }
    function rowValues(row){
      if(row.length!==header.length)return null;
      const out={};
      try{for(let j=1;j<header.length;j++){if(!header[j])continue;const v=csvNumber(row[j]);if(v!==null)out[header[j]]=v;}}catch(_){return null}
      return out;
    }
    for(const row of input){
      const label=decodeCell(row[0]||"");
      if(/^#\s*Report Details$/i.test(label)){finishDay();details=true;header=null;continue;}
      if(!details)continue;
      if(/^#\s*(?:Period Summary|Summary|Report Summary)$/i.test(label)){finishDay();details=false;header=null;continue;}
      if(/^(päivämäärä|date)$/i.test(label)){
        finishDay();
        header=row.map((c,i)=>{const k=decodeCell(c).toLowerCase().replace(/\s+/g,"");return i!==0&&Object.hasOwn(CSV_FIELDS,k)?CSV_FIELDS[k]:null;});
        const cols=header.filter(Boolean);
        if(new Set(cols).size!==cols.length||!cols.includes("energyKcal")||cols.length<4)fail("FatSecretin ravitsemussarakkeita ei tunnistettu.");
        continue;
      }
      if(!header)continue;
      const d=csvDate(label);
      if(!d){
        if(/^(?:sunnuntai|maanantai|tiistai|keskiviikko|torstai|perjantai|lauantai|sunday|monday|tuesday|wednesday|thursday|friday|saturday),/i.test(label))fail("Päivämäärän muotoa ei tunnistettu.");
        if(!dayItem||!label)continue;
        if(/^(?:yhteensä|total|totals|grand total)$/i.test(repairLabel(label))||label.startsWith("#")){finishDay();continue;}
        const key=mealKey(label),values=rowValues(row);
        if(key){
          lastFood=null;
          if(meals.some(m=>m.key===key))fail("CSV-raportissa on toistuvia aterioita samalle päivälle.");
          meal={key,nutrients:values||{},foods:[]};meals.push(meal);
        }else if(meal&&values&&Object.keys(values).length){
          lastFood={name:cleanLabel(repairLabel(label)),portion:"",nutrients:values};
          meal.foods.push(lastFood);
        }else if(meal&&lastFood&&((values&&Object.keys(values).length===0)||row.length===1)){
          // FatSecret exports portions either as a lone CSV cell or as a
          // padded row with empty nutrient columns. Preserve the actual text.
          lastFood.portion=cleanLabel(repairLabel(label));lastFood=null;
        }else lastFood=null;
        continue;
      }
      finishDay();
      if(d>today)fail("CSV-tiedosto sisältää tulevan päivämäärän.");
      if(row.length!==header.length)fail("FatSecretin päiväyhteenvedon sarakemäärä ei täsmää.");
      const nutrients={};
      for(let j=1;j<header.length;j++){if(!header[j])continue;const v=csvNumber(row[j]);if(v!==null)nutrients[header[j]]={sum:v,count:1};}
      const item=Object.values(nutrients).some(v=>v.sum>0)?sanitizeDay({date:d,records:1,nutrients,method:"fatsecret-csv"},now):null;
      // Exact repeated daily summaries are harmless; differing ones are ambiguous.
      if(seen.has(d)){const prev=seen.get(d);if((prev===null)!==(item===null)||(item&&comparable(prev)!==comparable(item)))fail("CSV-raportissa on ristiriitaisia yhteenvetoja samalle päivälle.");dayItem=prev;continue;}
      seen.set(d,item);dayItem=item;if(!item)empty++;
    }
    finishDay();
    if(!seen.size)fail("CSV-raportista ei löytynyt päiväyhteenvetoja. Valitse yksityiskohtainen raportti.");
    const dates=[...seen.keys()].sort(),rows=[...seen.values()].filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
    return {from:dates[0],to:dates.at(-1),rows,empty,dayCount:dates.length,method:"fatsecret-csv"};
  }
  function records(settings){
    const map=new Map();
    for(const r of Array.isArray(settings)?settings:[]){
      if(r?.key!=="nutrition-"+r?.date||r.source!==SOURCE)continue;
      try{const row=sanitizeDay(r,r.fetchedAt),old=map.get(row.key);if(row.records>0&&(!old||row.fetchedAt>old.fetchedAt))map.set(row.key,row);}catch(_){}
    }
    return [...map.values()].sort((a,b)=>a.date.localeCompare(b.date));
  }
  function comparable(row){return JSON.stringify([row.method||"health-connect",row.records,Object.keys(row.nutrients).sort().map(k=>[k,row.nutrients[k].sum,row.nutrients[k].count])]);}
  function merge(data,rows){
    const map=new Map(records(data.settings).map(r=>[r.key,r]));
    const stats={added:0,changed:0,unchanged:0,empty:0,older:0,conflicts:0,refreshed:0};
    for(const r of rows){
      const old=map.get(r.key);
      // A successful empty read may reflect a delayed source sync. Preserve old data.
      if(!r.records){stats.empty++;continue;}
      if(old&&r.fetchedAt<old.fetchedAt){stats.older++;continue;}
      if(old&&r.fetchedAt===old.fetchedAt&&(comparable(r)!==comparable(old)||(r.diary&&old.diary&&JSON.stringify(r.diary)!==JSON.stringify(old.diary)))){stats.conflicts++;continue;}
      if(!old)stats.added++;
      else if(comparable(r)!==comparable(old)||(r.diary&&JSON.stringify(r.diary)!==JSON.stringify(old.diary)))stats.changed++;
      else {stats.unchanged++;if(r.fetchedAt===old.fetchedAt||r.method==="fatsecret-csv")continue;stats.refreshed++;}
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
  const api={FORMAT,VERSION,ITERATIONS,SOURCE,PAYLOAD,MAX_FILE,FIELDS,LABELS,MEALS,amount,estimatedAmount,proteinRatio,density,parse,parseCSV,records,merge,passwordOk,decrypt};
  if(typeof module!=="undefined")module.exports=api;else root.PolarNutrition=api;
})(typeof window!=="undefined"?window:globalThis);
