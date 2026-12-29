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
  const filenameDate=n=>{
    const m=base(n).match(/(?:^|[-_])(\d{4})[-_]?(\d{2})[-_]?(\d{2})(?=[-_.T]|$)/);
    return m?date(m[1]+"-"+m[2]+"-"+m[3]):null;
  };
  function isoMinutes(x){
    if(typeof x!=="string")return null;
    const m=/^P(?:(\d+(?:\.\d+)?)D)?T(?:(\d+(?:\.\d+)?)H)?(?:(\d+(?:\.\d+)?)M)?(?:(\d+(?:\.\d+)?)S)?$/.exec(x);
    if(!m||!m.slice(1).some(Boolean))return null;
    return num((+(m[1]||0))*1440+(+(m[2]||0))*60+(+(m[3]||0))+(+(m[4]||0))/60,5940);
  }
  const mins=x=>first(num(x?.durationMin,5940),isoMinutes(x?.duration),num(x?.durationMillis,356400000)===null?null:x.durationMillis/60000);
  // Polar's documented textual sport types; numeric ecosystem IDs are a
  // conservative local mapping for standard sports, not arbitrary profile IDs.
  const SPORT={
    RUNNING:"Juoksu",ROAD_RUNNING:"Maantiejuoksu",JOGGING:"Hölkkä",TRAIL_RUNNING:"Polkujuoksu",TREADMILL_RUNNING:"Juoksumatto",TRACK_AND_FIELD_RUNNING:"Ratajuoksu",CROSS_COUNTRY_RUNNING:"Maastojuoksu",ULTRARUNNING_RUNNING:"Ultrajuoksu",ULTRA_RUNNING:"Ultrajuoksu",
    WALKING:"Kävely",NORDIC_WALKING:"Sauvakävely",HIKING:"Vaellus",CYCLING:"Pyöräily",ROAD_CYCLING:"Maantiepyöräily",MOUNTAIN_BIKING:"Maastopyöräily",INDOOR_CYCLING:"Sisäpyöräily",SPINNING:"Spinning",E_BIKE:"Sähköpyöräily",
    SWIMMING:"Uinti",POOL_SWIMMING:"Allasuinti",OPEN_WATER_SWIMMING:"Avovesiuinti",AQUATICS:"Vesijumppa",WATER_RUNNING:"Vesijuoksu",
    STRENGTH_TRAINING:"Kuntosali",CIRCUIT_TRAINING:"Kiertoharjoittelu",FUNCTIONAL_TRAINING:"Toiminnallinen harjoittelu",CORE:"Keskivartaloharjoittelu",CROSSFIT:"CrossFit",HIIT:"HIIT",HIGH_INTENSITY_INTERVAL_TRAINING:"HIIT",CROSS_TRAINER:"Crosstrainer",ROWING:"Soutu",INDOOR_ROWING:"Sisäsoutu",SKIERG:"Hiihtolaite",STAIR_WORKOUT:"Porrastreeni",
    CROSS_COUNTRY_SKIING:"Maastohiihto",SKIING:"Maastohiihto",XC_SKIING_CLASSIC:"Perinteinen hiihto",CLASSIC_XC_SKIING:"Perinteinen hiihto",XC_SKIING_FREESTYLE:"Vapaa hiihto",FREESTYLE_XC_SKIING:"Vapaa hiihto",DOWNHILL_SKIING:"Laskettelu",BACKCOUNTRY_SKIING:"Tunturihiihto",SNOWSHOE_TREKKING:"Lumikenkäily",SKATING:"Luistelu",ICE_SKATING:"Luistelu",INLINE_SKATING:"Rullaluistelu",SNOWBOARDING:"Lumilautailu",
    YOGA:"Jooga",PILATES:"Pilates",STRETCHING:"Venyttely",MOBILITY_DYNAMIC:"Dynaaminen liikkuvuus",MOBILITY_STATIC:"Staattinen liikkuvuus",GYMNASTICS:"Voimistelu",GROUP_EXERCISE:"Ryhmäliikunta",AEROBICS:"Aerobic",DANCING:"Tanssi",BODY_AND_MIND:"Kehon ja mielen liikunta",BOOTCAMP:"Bootcamp",
    TENNIS:"Tennis",TABLE_TENNIS:"Pöytätennis",BADMINTON:"Sulkapallo",SQUASH:"Squash",GOLF:"Golf",DISC_GOLF:"Frisbeegolf",SOCCER:"Jalkapallo",FOOTBALL:"Jalkapallo",FUTSAL:"Futsal",FLOORBALL:"Salibandy",BASKETBALL:"Koripallo",VOLLEYBALL:"Lentopallo",BEACH_VOLLEYBALL:"Rantalentopallo",ICE_HOCKEY:"Jääkiekko",FINNISH_BASEBALL:"Pesäpallo",HANDBALL:"Käsipallo",
    ORIENTEERING:"Suunnistus",SKI_ORIENTEERING:"Hiihtosuunnistus",MOUNTAIN_BIKE_ORIENTEERING:"Pyöräsuunnistus",RIDING:"Ratsastus",KAYAKING:"Melonta",CANOEING:"Melonta",WATERSPORTS_KAYAKING:"Melonta",WATERSPORTS_CANOEING:"Melonta",SUP:"Suppailu",
    BOXING:"Nyrkkeily",JUDO:"Judo",KICKBOXING:"Potkunyrkkeily",CLIMBING:"Kiipeily",VERTICALSPORTS_WALLCLIMBING:"Sisäkiipeily",VERTICALSPORTS_OUTCLIMBING:"Ulkokiipeily",TRIATHLON:"Triathlon",DUATHLON:"Duathlon",MULTISPORT:"Monilaji",MULTI_SPORT:"Monilaji",
    LES_MILLS_BODYCOMBAT:"LES MILLS BODYCOMBAT",LES_MILLS_BODYATTACK:"LES MILLS BODYATTACK",LES_MILLS_BODYBALANCE:"LES MILLS BODYBALANCE",LES_MILLS_BODYJAM:"LES MILLS BODYJAM",LES_MILLS_BODYPUMP:"LES MILLS BODYPUMP",LES_MILLS_BODYSTEP:"LES MILLS BODYSTEP",LES_MILLS_BARRE:"LES MILLS BARRE",LES_MILLS_CORE:"LES MILLS CORE",LES_MILLS_CXWORX:"LES MILLS CXWORX",LES_MILLS_GRIT_CARDIO:"LES MILLS GRIT Cardio",LES_MILLS_GRIT_ATHLETIC:"LES MILLS GRIT Athletic",LES_MILLS_GRIT_STRENGTH:"LES MILLS GRIT Strength",LES_MILLS_GRIT_PLYO:"LES MILLS GRIT Plyo",LES_MILLS_RPM:"LES MILLS RPM",LES_MILLS_SHBAM:"LES MILLS SH’BAM",LES_MILLS_SPRINT:"LES MILLS SPRINT",LES_MILLS_THE_TRIP:"LES MILLS THE TRIP",LES_MILLS_TONE:"LES MILLS TONE",LES_MILLS_BODYVIVE:"LES MILLS BODYVIVE",OTHER_INDOOR:"Muu sisäliikunta",OTHER_OUTDOOR:"Muu ulkoliikunta"
  };
  // Common Flow ID values, cross-referenced with published Flow catalog.
  const SPORT_IDS={1:"RUNNING",2:"CYCLING",3:"WALKING",4:"JOGGING",5:"MOUNTAIN_BIKING",6:"SKIING",7:"DOWNHILL_SKIING",8:"ROWING",9:"NORDIC_WALKING",10:"SKATING",11:"HIKING",12:"TENNIS",13:"SQUASH",14:"BADMINTON",15:"STRENGTH_TRAINING",16:"OTHER_OUTDOOR",17:"TREADMILL_RUNNING",18:"INDOOR_CYCLING",19:"ROAD_RUNNING",20:"CIRCUIT_TRAINING",22:"SNOWBOARDING",23:"SWIMMING",24:"XC_SKIING_FREESTYLE",25:"XC_SKIING_CLASSIC",27:"TRAIL_RUNNING",28:"ICE_SKATING",29:"INLINE_SKATING",32:"GROUP_EXERCISE",33:"YOGA",34:"CROSSFIT",35:"GOLF",36:"TRACK_AND_FIELD_RUNNING",38:"ROAD_CYCLING",39:"SOCCER",41:"BASKETBALL",45:"VOLLEYBALL",46:"ICE_HOCKEY",47:"FOOTBALL",48:"HANDBALL",49:"BEACH_VOLLEYBALL",50:"FUTSAL",51:"FLOORBALL",52:"DANCING",54:"RIDING",55:"CROSS_TRAINER",57:"FUNCTIONAL_TRAINING",58:"BOOTCAMP",61:"AEROBICS",62:"AQUATICS",64:"BODY_AND_MIND",65:"PILATES",66:"STRETCHING",83:"OTHER_INDOOR",84:"ORIENTEERING",85:"SKI_ORIENTEERING",86:"MOUNTAIN_BIKE_ORIENTEERING",90:"DISC_GOLF",91:"TABLE_TENNIS",92:"ULTRA_RUNNING",94:"VERTICALSPORTS_WALLCLIMBING",95:"KAYAKING",96:"CANOEING",103:"POOL_SWIMMING",104:"FINNISH_BASEBALL",105:"OPEN_WATER_SWIMMING",109:"BOXING",110:"KICKBOXING",111:"MOBILITY_DYNAMIC",113:"BACKCOUNTRY_SKIING",114:"GYMNASTICS",115:"JUDO",116:"SNOWSHOE_TREKKING",117:"INDOOR_ROWING",118:"SPINNING",126:"CORE",127:"MOBILITY_STATIC",129:"LES_MILLS_BODYATTACK",130:"LES_MILLS_BODYCOMBAT"};
  const UNKNOWN_SPORT="Tuntematon laji";
  const SPORT_FINNISH=new Map(Object.values(SPORT).map(x=>[x.toLocaleLowerCase("fi"),x]));
  function sportKey(x){
    if(typeof x!=="string")return null;
    const k=x.trim().normalize("NFKC").toUpperCase().replace(/[- ]+/g,"_").replace(/^(?:SPORT_ID_|SPORT_TYPE_|SPORT_PROFILE_|SPORT_)/,"");
    return /^[A-Z0-9_]{1,80}$/.test(k)?k:null;
  }
  function sportName(v,depth=0){
    if(depth>3)return null;
    if(object(v)){
      for(const field of ["detailedSportInfo","sportName","name","sport","sportType","sportId","code","type","id","identifier"]){
        const n=sportName(v[field],depth+1);if(n)return n;
      }
      return null;
    }
    if(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0)v=String(v);
    if(typeof v!=="string")return null;
    const localized=SPORT_FINNISH.get(v.trim().toLocaleLowerCase("fi"));if(localized)return localized;
    const k=sportKey(v);if(!k)return null;
    const id=/^\d{1,8}$/.test(k)?String(Number(k)):null;
    const code=id!==null?Object.hasOwn(SPORT_IDS,id)?SPORT_IDS[id]:null:k;
    return code&&Object.hasOwn(SPORT,code)?SPORT[code]:null;
  }
  function numericSportId(v){
    if(object(v))return numericSportId(v.id);
    if(typeof v==="number"&&Number.isSafeInteger(v)&&v>=0)v=String(v);
    return typeof v==="string"&&/^\d{1,20}$/.test(v)?v:null;
  }
  function sanitizeSportIds(ids){
    if(!Array.isArray(ids)||ids.length>100||ids.some(x=>x!==null&&(typeof x!=="string"||!/^\d{1,20}$/.test(x))))return null;
    return ids.some(Boolean)?[...new Set(ids)]:null;
  }
  function sportIdFrom(row){
    if(!object(row))return null;
    for(const k of ["sport","sportId","sport_id","detailedSportInfo","sportType"]){
      const id=numericSportId(row[k]);if(id!==null)return id;
    }
    return null;
  }
  function sanitizeSportCatalog(value){
    if(!Array.isArray(value)||value.length>2000)return [];
    const result=new Map(),conflicts=new Set();
    for(const e of value){
      const id=typeof e?.id==="string"?numericSportId(e.id):null;
      const name=typeof e?.name==="string"&&e.name.length<=160&&!/[\u0000-\u001f\u007f<>]/.test(e.name)?e.name.trim():null;
      if(!id||!name||unknownSport(name)||conflicts.has(id))continue;
      if(result.has(id)&&result.get(id)!==name){result.delete(id);conflicts.add(id);continue}
      result.set(id,name);
    }
    return [...result].map(([id,name])=>({id,name})).sort((a,b)=>a.id.localeCompare(b.id));
  }
  function catalogSetting(settings){
    const row=(Array.isArray(settings)?settings:[]).find(x=>x?.key==="polar-sport-catalog");
    const entries=sanitizeSportCatalog(row?.entries),stamp=workoutStamp(row?.fetchedAt);
    return entries.length&&stamp?{key:"polar-sport-catalog",entries,fetchedAt:stamp}:null;
  }
  function mergeCatalog(a,b){
    if(!a)return b||null;if(!b)return a;
    const newer=b.fetchedAt>=a.fetchedAt,items=new Map(a.entries.map(x=>[x.id,x]));
    for(const e of b.entries)if(newer||!items.has(e.id))items.set(e.id,e);
    return {key:"polar-sport-catalog",entries:[...items.values()].sort((x,y)=>x.id.localeCompare(y.id)),fetchedAt:newer?b.fetchedAt:a.fetchedAt};
  }
  function sportLabel(ids,catalog){
    const names=new Map((catalog?.entries||[]).map(e=>[e.id,e.name]));
    const sports=[...new Set((ids||[]).map(id=>sportName(id)||(names.has(id)?sportName(names.get(id))||names.get(id):UNKNOWN_SPORT)))];
    return sports.length>1?"Monilaji ("+sports.join(" / ").slice(0,180)+")":sports[0]||UNKNOWN_SPORT;
  }
  function unresolvedSport(name){return unknownSport(name)||name.includes(UNKNOWN_SPORT);}
  function sanitizeManualSport(value){
    if(typeof value!=="string"||value.length>160||/[\u0000-\u001f\u007f<>]/.test(value))return null;
    const name=value.trim();if(unresolvedSport(name))return null;
    return sportName(name)||name;
  }
  function manualSportName(row){return row?.sportManual===true?sanitizeManualSport(row.sport):null;}
  function sportChoices(settings,workouts=[]){
    return [...new Set([...Object.values(SPORT),...(catalogSetting(settings)?.entries||[]).map(e=>e.name),...workouts.map(w=>w.sport)].map(sanitizeManualSport).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fi"));
  }
  function repairSport(row,catalog){
    if(manualSportName(row))return row;
    const ids=sanitizeSportIds(row.sportIds),legacyId=numericSportId(row.sport);
    const name=ids?sportLabel(ids,catalog):legacyId?sportLabel([legacyId],catalog):sportName(row.sport);
    if(!name||!improvesSport(row.sport,name))return row;
    return {...row,sport:name,...(!ids&&legacyId?{sportIds:[legacyId]}:{})};
  }
  function repairSports(data){
    const catalog=catalogSetting(data.settings);let changed=0;
    const workouts=data.workouts.map(w=>{const fixed=repairSport(w,catalog);if(fixed!==w)changed++;return fixed;});
    return {data:changed?{...data,workouts}:data,changed};
  }
  function setManualSport(data,id,name){
    const sport=sanitizeManualSport(name);if(!sport)throw new Error("Valitse tai kirjoita laji.");
    const old=data.workouts.find(w=>w.id===id);if(!old)throw new Error("Harjoitusta ei löytynyt.");
    if(manualSportName(old)===sport&&old.sport===sport)return data;
    return {...data,workouts:data.workouts.map(w=>w.id===id?{...w,sport,sportManual:true}:w)};
  }
  function sportFrom(row){
    if(!object(row))return null;
    for(const key of ["detailedSportInfo","detailed-sport-info","sport","sportName","sportType","sportId","sport_id","sportProfile"]){
      const label=sportName(row[key]);if(label)return label;
    }
    return null;
  }
  function unknownSport(x){return typeof x!=="string"||!x.trim()||/^Tuntematon laji(?:$| \()/.test(x)||/^\d+$/.test(x.trim())||/^(UNKNOWN|UNSPECIFIED|SPORT_UNSPECIFIED|SPORT UNKNOWN|SPORT UNKNOWN SPORT)$/i.test(x.trim());}
  function improvesSport(old,next){
    if(unknownSport(next))return false;
    if(unknownSport(old))return true;
    if(old===next)return false;
    // Replace legacy textual enum labels only if their explicit translation matches.
    const normalized=sportName(old);
    if(normalized===next)return true;
    if(old.startsWith("Monilaji (")&&old.includes(UNKNOWN_SPORT)&&next.startsWith("Monilaji (")&&!next.includes(UNKNOWN_SPORT)){
      // Preserve already-known constituent names; never guess other disciplines.
      const known=old.slice(10,-1).split(" / ").filter(x=>!unknownSport(x));
      return known.every(x=>next.slice(10,-1).split(" / ").includes(x));
    }
    return false;
  }
  // Persist only aggregate seconds by integer bpm, not samples or timestamps.
  function sanitizeHistogram(value){
    if(!Array.isArray(value)||!value.length||value.length>250)return null;
    const seen=new Set(),out=[];
    for(const pair of value){
      if(!Array.isArray(pair)||pair.length!==2||!Number.isInteger(pair[0])||pair[0]<20||pair[0]>250||seen.has(pair[0])||num(pair[1],356400)===null||pair[1]<=0)return null;
      seen.add(pair[0]);out.push([pair[0],pair[1]]);
    }
    if(out.reduce((n,r)=>n+r[1],0)>356400)return null;
    return out.sort((a,b)=>a[0]-b[0]);
  }
  function sanitizeZones(value){
    if(!Array.isArray(value)||!value.length||value.length>5)return null;
    const out=[],seen=new Set();
    for(const z of value){
      if(!object(z)||!Number.isInteger(z.index)||z.index<1||z.index>5||seen.has(z.index)||num(z.low,250)===null||num(z.high,250)===null||z.low<20||z.high<z.low||num(z.seconds,356400)===null)return null;
      seen.add(z.index);out.push({index:z.index,low:z.low,high:z.high,seconds:z.seconds});
    }
    out.sort((a,b)=>a.index-b.index);
    if(out.some((r,i)=>i>0&&out[i-1].high>r.low)||out.reduce((n,z)=>n+z.seconds,0)>356400)return null;
    return out;
  }
  function polarZones(o){
    if(!object(o))return null;
    const typed=Array.isArray(o.zones)?o.zones.find(z=>z?.type==="ZONE_TYPE_HEART_RATE"):null;
    const generic=o.heartRateZones??o.heartRate?.zones;
    const list=typed?.zones??(Array.isArray(generic)?generic:generic?.zone??generic?.zones);
    if(!Array.isArray(list)||!list.length||list.length>5)return null;
    const sorted=[...list].sort((a,b)=>(a?.lowerLimit??a?.["lower-limit"]??a?.lower??0)-(b?.lowerLimit??b?.["lower-limit"]??b?.lower??0));
    const zones=sorted.map((z,i)=>{
      const low=first(z?.lowerLimit,z?.["lower-limit"],z?.lower),high=first(z?.higherLimit,z?.upperLimit,z?.["upper-limit"],z?.upper);
      const time=first(z?.inZone,z?.["in-zone"],z?.duration);
      const iso=isoMinutes(time);
      const sec=first(iso===null?null:iso*60,num(z?.durationSeconds,356400),num(z?.inZoneSeconds,356400),
        num(z?.durationMillis,356400000)===null?null:z.durationMillis/1000,
        num(z?.inZoneMillis,356400000)===null?null:z.inZoneMillis/1000,
        typed&&num(time,356400000)!==null?time/1000:null);
      return {index:first(z?.index,z?.zoneIndex,sorted.length===5?i+1:null),low,high,seconds:sec};
    });
    return sanitizeZones(zones);
  }
  function heartHistogram(o,limitMin){
    if(!object(o))return null;
    const container=o.samples;
    const typed=Array.isArray(container?.samples)?container.samples.find(s=>s?.type==="HEART_RATE"):Array.isArray(container)?container.find(s=>s?.type==="HEART_RATE"||s?.["sample-type"]==="0"):null;
    const series=typed??container?.heartRate??container?.heartrate??o.heartRateSamples;
    const values=Array.isArray(series)?series:series?.values??series?.samples??(typeof series?.data==="string"?series.data.split(","):null);
    if(!Array.isArray(values)||!values.length||values.length>1000000)return null;
    const rate=first(...[series,container,o].filter(object).flatMap(x=>[
      num(x.intervalMillis,60000)===null?null:x.intervalMillis/1000,
      num(x.recordingIntervalMillis,60000)===null?null:x.recordingIntervalMillis/1000,
      num(x.sampleIntervalMillis,60000)===null?null:x.sampleIntervalMillis/1000,
      num(x.recordingRate,60),num(x["recording-rate"],60),num(x.intervalSeconds,60),num(x.recordingIntervalSeconds,60),num(x.sampleIntervalSeconds,60)]));
    const bpm=x=>{const v=object(x)?first(x.value,x.heartRate,x.bpm):x;const n=typeof v==="string"&&/^\d+$/.test(v)?Number(v):v;return Number.isInteger(n)&&n>=20&&n<=250?n:null};
    const timestamp=x=>{
      if(!object(x))return null;
      const v=first(x.timestamp,x.dateTime,x.time,x.startTime);
      if(typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)){const t=Date.parse(v);return Number.isFinite(t)?t/1000:null}
      if(typeof v==="string"){const t=isoMinutes(v);if(t!==null)return t*60}
      return first(num(x.offsetSeconds,356400),num(x.elapsedSeconds,356400),num(x.offsetMillis,356400000)===null?null:x.offsetMillis/1000);
    };
    const ts=values.map(timestamp),hasTime=ts.some(t=>t!==null);
    if(hasTime&&!ts.every(t=>t!==null))return null;
    if(hasTime&&ts.some((t,i)=>i>0&&t<=ts[i-1]))return null;
    if(!hasTime&&!(rate>0))return null;
    const available=limitMin===null||limitMin===undefined?356400:limitMin*60;
    // Do not accept a guessed sample rate or a run of samples much longer than the exercise.
    if(!hasTime&&values.length*rate>available+rate+2)return null;
    const buckets=new Map();
    for(let i=0;i<values.length;i++){
      const v=bpm(values[i]);if(v===null)continue;
      let sec=hasTime?(i+1<values.length?ts[i+1]-ts[i]:0):Math.min(rate,Math.max(0,available-i*rate));
      if(hasTime&&sec>(rate>0?Math.min(60,rate*2):30))continue;
      if(sec>0)buckets.set(v,(buckets.get(v)||0)+sec);
    }
    const result=sanitizeHistogram([...buckets]);
    return result&&result.reduce((a,b)=>a+b[1],0)<=available+2?result:null;
  }
  function mergeHistograms(parts){
    const map=new Map();
    for(const h of parts)if(h)for(const [v,t] of h)map.set(v,(map.get(v)||0)+t);
    return sanitizeHistogram([...map]);
  }
  async function workout(o,name){
    if(!object(o)||!Array.isArray(o.exercises)||!o.exercises.length||!o.exercises.every(object))return null;
    const day=date(o.startTime)||filenameDate(name);if(!day)return null;
    const dur=mins(o),single=o.exercises.length===1?o.exercises[0]:null;
    const duration=dur??(single?mins(single):null);
    const sessionSport=sportFrom(o);
    const sports=[...new Set(o.exercises.map(x=>sportFrom(x)||(single?sessionSport:null)||UNKNOWN_SPORT))];
    if(sports.every(unknownSport)&&sessionSport)sports.splice(0,sports.length,sessionSport);
    // One session is one workout, even when multiple disciplines are present.
    const rawId=first(typeof o.identifier?.id==="string"?o.identifier.id:null,typeof o.id==="string"||typeof o.id==="number"?String(o.id):null,base(name).toLowerCase());
    const digest=await root.crypto.subtle.digest("SHA-256",new TextEncoder().encode("polar-flow-session:"+rawId));
    const id="polar-"+Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("");
    const r={id,date:day,sport:sports.length===1?sports[0]:"Monilaji ("+sports.join(" / ").slice(0,180)+")",source:"import"};
    const sportIds=sanitizeSportIds(o.exercises.map(x=>sportIdFrom(x)||(single?sportIdFrom(o):null)));if(sportIds)r.sportIds=sportIds;
    if(duration!==null)r.durationMin=duration;
    // Explicit meter-labelled distance only; do not assume legacy distance units.
    const meters=first(num(o.distanceMeters,10000000),num(single?.distanceMeters,10000000));
    if(meters!==null)r.distanceKm=meters/1000;
    const avg=first(num(o.hrAvg,250),num(single?.hrAvg,250),num(o.heartRate?.average,250),num(single?.heartRate?.average,250));
    const max=first(num(o.hrMax,250),num(single?.hrMax,250),num(o.heartRate?.maximum,250),num(single?.heartRate?.maximum,250));
    if(avg!==null&&avg>0)r.avgHr=avg;if(max!==null&&max>0)r.maxHr=max;
    const zones=polarZones(o)??(single?polarZones(single):null);
    if(zones&&(duration===null||zones.reduce((n,z)=>n+z.seconds,0)<=duration*60+5))r.hrZones=zones;
    const histogram=heartHistogram(o,duration)??mergeHistograms(o.exercises.map(x=>heartHistogram(x,mins(x)??(single?duration:null))));
    if(histogram&&(duration===null||histogram.reduce((n,p)=>n+p[1],0)<=duration*60+2))r.hrHistogram=histogram;
    return r;
  }
  // Only documented/explicit field meanings and units are accepted.
  // Normalized key names cover camelCase, snake_case and hyphenated variants.
  const keyName=k=>k.toLowerCase().replace(/[-_ ]/g,"");
  const numberValue=(v,max)=>{
    if(typeof v==="string"&&/^\d{1,12}(?:\.\d{1,9})?$/.test(v))v=Number(v);
    return num(v,max);
  };
  const names={
    steps:new Set(["steps","stepcount","totalsteps","activesteps","dailysteps","dailystepcount","totalstepcount","numberofsteps","stepstotal","stepstotalcount","activestepcount"]),
    minutes:new Set(["activeminutes","activetimeminutes","activedurationminutes","dailyactiveminutes","totalactiveminutes","activetimemin","activedurationmin"]),
    seconds:new Set(["activetimeseconds","activedurationseconds","dailyactivetimeseconds","activetimesec","activedurationsec"]),
    milliseconds:new Set(["activetimemillis","activetimemilliseconds","activetimems","activedurationmillis","activedurationmilliseconds","activedurationms"]),
    duration:new Set(["activetime","activeduration","dailyactivetime","dailyactiveduration","totalactivetime"]),
    total:new Set(["totalcalories","totalkilocalories","totalkcal","totalenergykcal","totalenergykilocalories","totalcalorieskcal","totalenergyexpenditurekcal","dailytotalcalories"]),
    ambiguous:new Set(["calories","kilocalories","kcal","energy","energyexpenditure","energycalories","calorieburn"]),
    raw:new Set(["activityinfos","activityinfolist","activitysamples","metsamples","mets","stepsamples","activitiesperdevice","activityzones","activityclass","activityclasses","samples"])
  };
  const summaryWrappers=new Set(["summary","activitysummary","dailyactivitysummary","dailysummary","dayactivitysummary","activity","dailyactivity","activitydata","data","dailydata","day","activitytotals","dailytotals","dailyactivitytotals","activitymetrics","dailymetrics","metrics"]);
  function namedDate(o){
    if(!object(o))return null;
    const keys=new Set(["date","activitydate","dailydate","daydate","localdate","calendardate","day"]);
    for(const [k,v] of Object.entries(o))if(keys.has(keyName(k))&&typeof v==="string"){
      const compact=/^(\d{4})[-_]?(\d{2})[-_]?(\d{2})$/.exec(v);
      const d=date(v)||(compact?date(compact[1]+"-"+compact[2]+"-"+compact[3]):null);
      if(d)return d;
    }
    return null;
  }
  function scopes(o,day){
    const out=[],queue=[{node:o,depth:0}],seen=new Set();
    while(queue.length&&out.length<24){
      const {node,depth}=queue.shift();if(!object(node)||seen.has(node)||node.hasData===false)continue;seen.add(node);
      const explicit=namedDate(node);if(explicit&&day&&explicit!==day)continue;
      out.push(node);
      if(depth<3)for(const [k,v] of Object.entries(node))if(summaryWrappers.has(keyName(k))&&object(v)&&queue.length<24)queue.push({node:v,depth:depth+1});
    }
    return out;
  }
  function typedSteps(v){
    if(object(v)){
      const unit=typeof v.unit==="string"?v.unit.toLowerCase().trim():v.unit;
      if(unit!==undefined&&unit!==null&&!["step","steps","count","askel","askelta"].includes(unit))return null;
      v=v.value??v.count??v.total;
    }
    const n=numberValue(v,250000);
    return n!==null&&Number.isInteger(n)?n:null;
  }
  function typedDuration(v){
    const iso=isoMinutes(v);if(iso!==null)return iso<=1440?iso:null;
    if(!object(v))return null;
    const value=numberValue(v.value,86400000),unit=typeof v.unit==="string"?v.unit.toLowerCase():null;
    if(value===null)return null;
    const factor={minute:1,minutes:1,min:1,second:1/60,seconds:1/60,s:1/60,millisecond:1/60000,milliseconds:1/60000,ms:1/60000,hour:60,hours:60,h:60}[unit];
    return typeof factor==="number"?num(value*factor,1440):null;
  }
  function typedKcal(v){
    if(!object(v))return numberValue(v,30000);
    const unit=typeof v.unit==="string"?v.unit.toLowerCase():null;
    return ["kcal","kilocalorie","kilocalories"].includes(unit)?numberValue(v.value,30000):null;
  }
  function selectValues(values){const unique=[...new Set(values.filter(x=>x!==null))];return unique.length===1?unique[0]:null;}
  function activity(o,name,stats){
    if(!object(o)||o.hasData===false)return null;
    const nestedDates=[...new Set(scopes(o,null).map(namedDate).filter(Boolean))];
    if(!namedDate(o)&&nestedDates.length>1)return null;
    const initial=first(namedDate(o),nestedDates[0],filenameDate(name));
    // The documented V3 daily summary explicitly defines calories as total.
    const v3=typeof o.start_time==="string"&&typeof o.end_time==="string"&&typeof o.active_duration==="string"&&Object.hasOwn(o,"active_calories")&&Object.hasOwn(o,"calories")&&date(o.start_time)===date(o.end_time);
    const day=initial||(v3?date(o.start_time):null);if(!day)return null;
    if(v3&&date(o.start_time)!==day)return null;
    const list=scopes(o,day),values={steps:[],activeMinutes:[],totalCalories:[]},flags={raw:false,unlabelledCalories:false,unknownDurationUnit:false};
    for(const src of list){
      for(const [key,value] of Object.entries(src)){
        const k=keyName(key);
        if(names.steps.has(k))values.steps.push(typedSteps(value));
        else if(names.minutes.has(k))values.activeMinutes.push(numberValue(value,1440));
        else if(names.seconds.has(k)){const n=numberValue(value,86400);values.activeMinutes.push(n===null?null:n/60);}
        else if(names.milliseconds.has(k)){const n=numberValue(value,86400000);values.activeMinutes.push(n===null?null:n/60000);}
        else if(names.duration.has(k)){const n=typedDuration(value);values.activeMinutes.push(n);if(n===null&&value!==null&&value!==undefined)flags.unknownDurationUnit=true;}
        else if(names.total.has(k))values.totalCalories.push(typedKcal(value));
        else if(names.ambiguous.has(k)){
          if(v3&&src===o&&key==="calories")values.totalCalories.push(numberValue(value,30000));
          else if(value!==null&&value!==undefined)flags.unlabelledCalories=true;
        }else if(names.raw.has(k)&&value!==null&&value!==undefined)flags.raw=true;
      }
    }
    const r={date:day,source:"import"};
    for(const [k,v] of Object.entries(values)){
      const n=selectValues(v);
      if(n!==null)r[k]=n;
      else if(v.filter(x=>x!==null).length>1&&stats)stats.conflicts++;
    }
    if(stats){
      if(flags.raw)stats.rawActivityFiles++;
      if(flags.unlabelledCalories&&r.totalCalories===undefined)stats.ambiguousCaloriesFiles++;
      if(flags.unknownDurationUnit&&r.activeMinutes===undefined)stats.ambiguousDurationFiles++;
    }
    return Object.keys(r).length>2?r:null;
  }
  // Explicit daily-summary collections only. Never sum samples, device records,
  // or multiple conflicting totals. Collection entries must identify their day.
  function activityRows(o,name,stats){
    const collections=new Set(["days","dailyactivities","dailysummaries","dailyactivitysummaries","dailyrecords","dailyactivity","dailydata","activitysummary","data"]);
    const nodes=[];
    if(Array.isArray(o))o.forEach(x=>{if(object(x)&&namedDate(x))nodes.push(x)});
    else if(object(o)&&o.hasData!==false){
      nodes.push(o);
      const queue=[{node:o,depth:0}];
      while(queue.length){
        const {node,depth}=queue.shift();
        if(depth>=3)continue;
        for(const [k,v] of Object.entries(node)){
          if(collections.has(keyName(k))&&Array.isArray(v)){
            // Reject repeated dates in an array: it might contain partial samples.
            const valid=v.filter(x=>object(x)&&namedDate(x));
            const counts=new Map();
            for(const x of valid){const d=namedDate(x);counts.set(d,(counts.get(d)||0)+1)}
            for(const x of valid)if(counts.get(namedDate(x))===1)nodes.push(x);
          }else if(summaryWrappers.has(keyName(k))&&object(v))queue.push({node:v,depth:depth+1});
        }
      }
    }
    if(Array.isArray(o)){
      const counts=new Map();for(const x of nodes){const d=namedDate(x);counts.set(d,(counts.get(d)||0)+1)}
      for(let i=nodes.length-1;i>=0;i--)if(counts.get(namedDate(nodes[i]))>1)nodes.splice(i,1);
    }
    const rows=new Map(),conflicting=new Set();
    for(const node of nodes){
      const r=activity(node,node===o?name:"",stats);if(!r)continue;
      const old=rows.get(r.date);
      if(old&&old.steps!==undefined&&r.steps!==undefined&&old.steps!==r.steps)conflicting.add(r.date);
      rows.set(r.date,mergeDaily(old,r,stats||{conflicts:0}));
    }
    for(const d of conflicting){const r=rows.get(d);delete r.steps;if(Object.keys(r).length===2)rows.delete(d)}
    return {rows:[...rows.values()],dates:[...new Set([filenameDate(name),...nodes.flatMap(node=>scopes(node,null).map(namedDate))].filter(Boolean))]};
  }
  // Measure only the explicitly identified daily samples.steps[].value series.
  // Never assume whether values are increments or cumulative counts.
  function stepSeries(o,name){
    if(!object(o)||o.hasData===false||!object(o.samples)||!Array.isArray(o.samples.steps)||!o.samples.steps.length)return null;
    const day=namedDate(o),fd=filenameDate(name);
    if(!day||(fd&&fd!==day))return null;
    const series=o.samples.steps;if(series.length>100000)return null;
    let sum=0,last=null,monotonic=true;
    const signatures=new Set(),times=new Set();
    for(const entry of series){
      if(!object(entry)||typeof entry.value!=="number"||!Number.isInteger(entry.value)||entry.value<0||entry.value>250000)return null;
      const v=entry.value;sum+=v;if(!Number.isSafeInteger(sum))return null;
      if(last!==null&&v<last)monotonic=false;last=v;
      // Do not infer a total from duplicate samples with explicit equal timestamps.
      const time=first(entry.timestamp,entry.time,entry.startTime,entry.dateTime);
      if(typeof time==="string"||typeof time==="number"){
        const k=typeof time+":"+time;if(times.has(k))return null;times.add(k);
      }
      signatures.add(Object.keys(entry).sort().map(k=>k+":"+(entry[k]===null?"null":Array.isArray(entry[k])?"array":typeof entry[k])).join(","));
      if(signatures.size>12)return null;
    }
    const reference=object(o.summary)?typedSteps(o.summary.stepCount):null;
    return {date:day,shape:[...signatures].sort().join("|"),sum:sum<=250000?sum:null,cumulative:monotonic?last:null,reference};
  }
  function calibratedSamples(candidates,daily,stats){
    const groups=new Map(),months=new Map();
    const methods=["sum","cumulative"];
    function add(map,key,r){if(!map.has(key))map.set(key,[]);map.get(key).push(r)}
    for(const r of candidates.values()){
      if(!r||r.reference===null)continue;
      // Only trust explicit, non-conflicting summaries already parsed by the regular importer.
      const explicit=daily.get(r.date)?.steps;
      if(explicit!==r.reference)continue;
      add(groups,r.shape,r);add(months,r.shape+"|"+r.date.slice(0,7),r);
    }
    const matched=(refs)=>refs&&refs.filter(r=>r.reference>0).length>=3?methods.filter(k=>refs.every(r=>r[k]!==null&&r[k]===r.reference)):[];
    const globalMatches=new Map([...groups].map(([key,refs])=>[key,matched(refs)]));
    const monthMatches=new Map([...months].map(([key,refs])=>[key,matched(refs)]));
    stats.sampleReferences=[...groups.values()].flat().length;
    stats.sampleSumMatches=[...groups.values()].flat().filter(r=>r.sum===r.reference).length;
    stats.sampleCumulativeMatches=[...groups.values()].flat().filter(r=>r.cumulative===r.reference).length;
    stats.sampleDerived=0;stats.sampleUnresolved=0;
    for(const r of candidates.values()){
      if(!r||daily.get(r.date)?.steps!==undefined)continue;
      // Within a month, contradicting reference days block use of a global rule.
      const key=r.shape+"|"+r.date.slice(0,7),refs=months.get(key)||[];
      let allowed=monthMatches.get(key)||[];
      if(!allowed.length&&refs.filter(x=>x.reference>0).length<3){
        allowed=(globalMatches.get(r.shape)||[]).filter(k=>refs.every(x=>x[k]!==null&&x[k]===x.reference));
      }
      const values=allowed.map(k=>r[k]);
      if(!values.length||values.some(v=>v===null||v!==values[0])){stats.sampleUnresolved++;continue}
      const row={date:r.date,steps:values[0],source:"import",stepsMethod:"samples-validated"};
      daily.set(r.date,mergeDaily(daily.get(r.date),row,stats));stats.sampleDerived++;
    }
  }
  function mergeDaily(old,row,stats){
    if(!old)return row;const out={...old};
    for(const k of ["steps","activeMinutes","totalCalories"]){if(row[k]===undefined)continue;if(old[k]===undefined||old[k]===null){out[k]=row[k];if(k==="steps"&&["samples-validated","samples-month-checked","samples-estimated"].includes(row.stepsMethod))out.stepsMethod=row.stepsMethod;}else if(old[k]!==row[k])stats.conflicts++}
    return out;
  }
  function previewMerge(current,incoming){
    const stats={newDays:0,newWorkouts:0,existingDays:0,existingWorkouts:0,conflicts:0,sportUpdated:0,sportIdsUpdated:0,hrUpdated:0,unmatchedWorkouts:0,filled:{steps:0,activeMinutes:0,totalCalories:0}};
    const daily=new Map(current.daily.map(x=>[x.date,x])),workouts=new Map(current.workouts.map(x=>[x.id,x]));
    if(!incoming.repairSportsOnly)for(const row of incoming.daily){const old=daily.get(row.date);stats[old?"existingDays":"newDays"]++;const merged=mergeDaily(old,row,stats);for(const k of Object.keys(stats.filled))if(merged[k]!==undefined&&merged[k]!==null&&(old?.[k]===undefined||old?.[k]===null))stats.filled[k]++;daily.set(row.date,merged)}
    const catalog=catalogSetting(current.settings);
    for(let row of incoming.workouts){
      const old=workouts.get(row.id);row=repairSport(row,catalog);
      if(!old){if(incoming.repairSportsOnly){stats.unmatchedWorkouts++;continue;}stats.newWorkouts++;workouts.set(row.id,row);continue;}
      stats.existingWorkouts++;if(incoming.year&&!old.date?.startsWith(incoming.year+"-")){stats.conflicts++;continue}const out={...old};
      if(!manualSportName(old)&&old.date===row.date&&improvesSport(old.sport,row.sport)){out.sport=row.sport;stats.sportUpdated++;}
      else if(!manualSportName(old)&&!incoming.repairSportsOnly&&!unknownSport(row.sport)&&!unknownSport(old.sport)&&old.sport!==row.sport)stats.conflicts++;
      if(!incoming.repairSportsOnly)for(const k of ["durationMin","distanceKm","avgHr","maxHr"]){if(row[k]===undefined)continue;if(old[k]===undefined||old[k]===null)out[k]=row[k];else if(old[k]!==row[k])stats.conflicts++}
      if(old.date===row.date){
        if(!sanitizeSportIds(old.sportIds)&&sanitizeSportIds(row.sportIds)){out.sportIds=row.sportIds;stats.sportIdsUpdated++;}
        let updated=false;
        for(const k of ["hrZones","hrHistogram","avgHr","maxHr"]){
          if(row[k]!==undefined&&(old[k]===undefined||old[k]===null)){out[k]=row[k];updated=true}
        }
        if(updated)stats.hrUpdated++;
      }
      workouts.set(row.id,out);
    }
    const settings=current.settings.filter(x=>x.key!=="app").concat({key:"app",source:"import",lastUpdated:new Date().toISOString()});
    const repaired=repairSports({daily:[...daily.values()],workouts:[...workouts.values()],settings});stats.sportUpdated+=repaired.changed;return {data:repaired.data,stats};
  }
  async function scan(files,{progress=()=>{},alive=()=>true,repairSportsOnly=false,activityOnly=false,year=""}={}){
    const daily=new Map(),workouts=new Map(),activityDates=new Map(),sampleCandidates=new Map(),stats={total:0,processed:0,training:0,activity:0,target:0,fitness:0,other:0,unsupported:0,errors:0,duplicates:0,conflicts:0,missingDuration:0,recognizedSports:0,rawActivityFiles:0,ambiguousCaloriesFiles:0,ambiguousDurationFiles:0};
    function mark(day,status){
      if(!day)return;
      const old=activityDates.get(day)||{date:day,files:0,read:0,noSteps:0,errors:0};
      if(status==="file")old.files++;else old[status]++;
      activityDates.set(day,old);
    }
    const yieldUI=()=>new Promise(resolve=>setTimeout(resolve,0));
    const all=[];
    for(const f of files){check(alive(),"Tuonti keskeytetty.");if(/\.zip$/i.test(f.name)){const es=await entries(f);for(const e of es)all.push({f,e})}else all.push({f,e:{name:f.name,kind:classify(f.name),direct:true}});check(all.length<=MAX_ENTRIES,"Enintään 30 000 tiedostoa tuontia kohden.")}
    year=String(year||"");
    check(!year||(/^\d{4}$/.test(year)&&Number(year)>=1980&&Number(year)<=2100),"Virheellinen tarkistusvuosi.");
    const inYear=d=>!year||(typeof d==="string"&&d.startsWith(year+"-"));
    const relevant=e=>activityOnly?e.kind==="activity":repairSportsOnly?e.kind==="training":e.kind==="activity"||e.kind==="training";
    stats.archiveEntries=all.length;stats.skippedYear=0;stats.skippedOther=0;stats.year=year;
    const selected=year?all.filter(({e})=>{
      if(!relevant(e)){stats.skippedOther++;return false}
      const d=filenameDate(e.name);
      if(d&&!inYear(d)){stats.skippedYear++;return false}
      return true;
    }):all;
    stats.total=selected.length;progress({...stats});
    for(const {f,e} of selected){
      check(alive(),"Tuonti keskeytetty.");
      if((activityOnly&&e.kind!=="activity")||(e.kind!=="training"&&(repairSportsOnly||e.kind!=="activity"))){stats[e.kind]++}
      else{
        stats[e.kind]++;
        const fileDay=e.kind==="activity"?filenameDate(e.name):null;
        if(fileDay)mark(fileDay,"file");
        try{
          let data;
          if(e.direct){check(f.size<=MAX_ENTRY,"Tiedosto liian suuri.");data=JSON.parse((await f.text()).replace(/^\uFEFF/,""))}
          else data=await readEntry(f,e,alive);
          if(!alive())fail("Tuonti keskeytetty.");
          if(e.kind==="training"){
            const row=await workout(data,e.name);
            if(!row)stats.unsupported++;
            else if(!inYear(row.date)){}
            else if(workouts.has(row.id))stats.duplicates++;
            else{workouts.set(row.id,row);if(row.durationMin===undefined)stats.missingDuration++;if(!unknownSport(row.sport))stats.recognizedSports++}
          }else{
            const parsed=activityRows(data,e.name,stats);
            const candidate=stepSeries(data,e.name);
            if(candidate&&inYear(candidate.date)){
              const prev=sampleCandidates.get(candidate.date);
              if(!sampleCandidates.has(candidate.date))sampleCandidates.set(candidate.date,candidate);
              else if(!prev||prev.shape!==candidate.shape||prev.sum!==candidate.sum||prev.cumulative!==candidate.cumulative||prev.reference!==candidate.reference)sampleCandidates.set(candidate.date,null);
            }
            const dates=new Set([...parsed.dates,...parsed.rows.map(r=>r.date)].filter(inYear)),stepDates=new Set(parsed.rows.filter(r=>r.steps!==undefined&&inYear(r.date)).map(r=>r.date));
            for(const day of dates){if(day!==fileDay)mark(day,"file");mark(day,"read");if(!stepDates.has(day))mark(day,"noSteps")}
            if(!parsed.rows.length)stats.unsupported++;
            for(const row of parsed.rows.filter(r=>inYear(r.date))){const old=daily.get(row.date);if(old)stats.duplicates++;daily.set(row.date,mergeDaily(old,row,stats))}

          }
        }catch(_){if(!alive())fail("Tuonti keskeytetty.");stats.errors++;if(fileDay)mark(fileDay,"errors")}
      }
      stats.processed++;
      if(stats.processed%20===0||stats.processed===stats.total){progress({...stats});await yieldUI()}
    }
    check(alive(),"Tuonti keskeytetty.");
    if(!repairSportsOnly)calibratedSamples(sampleCandidates,daily,stats);
    const result={daily:activityOnly?[...daily.values()].filter(r=>r.steps!==undefined).map(r=>({date:r.date,steps:r.steps,source:"import",...(r.stepsMethod==="samples-validated"?{stepsMethod:r.stepsMethod}:{})})):[...daily.values()],workouts:[...workouts.values()],stats,year,repairSportsOnly,activityOnly,activityDates:[...activityDates.values()].sort((a,b)=>a.date.localeCompare(b.date))};
    // Unverified candidate sums are separate from saveable daily records.
    if(activityOnly)result.sumProposals=[...sampleCandidates.values()]
      .filter(r=>r&&r.reference===null&&r.sum!==null&&daily.get(r.date)?.steps===undefined)
      .map(r=>({date:r.date,steps:r.sum,source:"import",stepsMethod:"samples-estimated"}));
    stats.coverage=Object.fromEntries(["steps","activeMinutes","totalCalories"].map(k=>[k,result.daily.filter(r=>r[k]!==undefined).length]));
    return result;
  }
  // Read-only schema inspection. Record only path shapes and per-file counts.
  // Never output field values, file names, identifiers, times or raw samples.
  function inspectShape(value){
    const paths=new Set(),top=new Set(),seen=new Set();
    let visited=0,truncated=false;
    const safeKey=k=>{
      const n=keyName(k);
      if(!/^[a-z][a-z0-9_-]{0,47}$/i.test(k))return "*";
      if(/^(?:(?:(?:daily|total|active|actual|estimated|raw|measured|accumulated|cumulative|average|numberof|sumof|activity|device|walking|running|physical)?(?:steps?|askel(?:et|määrä)?)(?:count|number|total|average|data|samples?|values?|sum|perday|daily|accumulated|cumulative)?)|activity(?:infos?|infolist|samples?|data|summary|records?|totals?|metrics|zones|classes|date|type)?|daily(?:activity|data|summary|summaries|records|metrics|totals|date|steps)?|days?|date|localdate|calendardate|daydate|summary|summaries|data|samples?|device(?:s|data|activity)?|metrics|totals|records?|value|values|unit|count|total|hasdata|starttime|endtime|duration|distance|calories|activecalories)$/i.test(n))return k;
      if(/step|askel/i.test(k))return "stepUnknown";
      return "*";
    };
    const kind=v=>v===null?"null":Array.isArray(v)?"array":typeof v;
    const visit=(v,path,depth,stepParent=false)=>{
      if(++visited>20000||depth>12){truncated=true;return}
      if(!v||typeof v!=="object"||seen.has(v))return;
      seen.add(v);
      if(Array.isArray(v)){
        if(v.length>80)truncated=true;
        for(const x of v.slice(0,80))visit(x,path+"[]",depth+1,stepParent);
        return;
      }
      for(const [k,x] of Object.entries(v)){
        const key=safeKey(k),p=path+"."+key,isStep=key!=="*"&&/(step|askel)/i.test(key);
        if(depth===0&&key!=="*"&&top.size<40)top.add(key+":"+kind(x));
        if((isStep||stepParent&&key!=="*")&&paths.size<80)paths.add(p+" : "+kind(x));
        if(x&&typeof x==="object")visit(x,p,depth+1,isStep||stepParent);
        if(visited>20000)break;
      }
    };
    visit(value,"$",0);
    return {paths:[...paths].sort(),top:[...top].sort(),truncated};
  }
  async function diagnose(files,{month,storedDays=[],alive=()=>true,progress=()=>{}}={}){
    check(typeof month==="string"&&/^\d{4}-(0[1-9]|1[0-2])$/.test(month),"Valitse tarkistettava kuukausi.");
    const stored=new Set(storedDays.filter(d=>typeof d==="string"&&d.startsWith(month+"-")));
    const options=[],totals={archiveEntries:0,activityCandidates:0,otherMonth:0,undatedCandidates:0,read:0,errors:0,undatedRead:0,shapeTruncated:0};
    for(const f of files){
      check(alive(),"Tarkistus keskeytetty.");
      const es=/\.zip$/i.test(f.name)?await entries(f):[{name:f.name,kind:classify(f.name),direct:true}];
      totals.archiveEntries+=es.length;check(totals.archiveEntries<=MAX_ENTRIES,"Liian monta tiedostoa.");
      for(const e of es){
        if(e.kind!=="activity"&&!(e.kind==="other"&&/^(?:activity|daily[-_]?activity|steps?)[-_.0-9a-z]*\.json$/i.test(base(e.name))))continue;
        totals.activityCandidates++;
        const d=filenameDate(e.name);
        if(d&&!d.startsWith(month+"-")){totals.otherMonth++;continue}
        if(!d)totals.undatedCandidates++;
        options.push({f,e,d});
      }
    }
    const names=new Set(),readDates=new Set(),parsedDates=new Set(),errorDates=new Set(),shapeGroups={missing:new Map(),stored:new Map(),undated:new Map()},rootGroups={missing:new Map(),stored:new Map(),undated:new Map()};
    function add(map,keys){for(const k of keys)if(map.has(k)||map.size<160)map.set(k,(map.get(k)||0)+1)}
    let i=0;
    for(const {f,e,d} of options){
      check(alive(),"Tarkistus keskeytetty.");
      if(d)names.add(d);
      try{
        let obj;
        if(e.direct){check(f.size<=MAX_ENTRY,"Tiedosto liian suuri.");obj=JSON.parse((await f.text()).replace(/^\uFEFF/,""))}
        else obj=await readEntry(f,e,alive);
        check(alive(),"Tarkistus keskeytetty.");
        totals.read++;
        const parsed=activityRows(obj,e.name,{conflicts:0,rawActivityFiles:0,ambiguousCaloriesFiles:0,ambiguousDurationFiles:0});
        const ds=[...new Set([...parsed.dates,...parsed.rows.map(r=>r.date)])].filter(x=>x.startsWith(month+"-"));
        for(const day of ds)readDates.add(day);
        for(const r of parsed.rows)if(r.date.startsWith(month+"-")&&r.steps!==undefined)parsedDates.add(r.date);
        if(!ds.length&&!d)totals.undatedRead++;
        const shape=inspectShape(obj);
        if(shape.truncated)totals.shapeTruncated++;
        const groups=ds.length?new Set(ds.map(day=>stored.has(day)?"stored":"missing")):new Set(["undated"]);
        for(const g of groups){add(shapeGroups[g],shape.paths);add(rootGroups[g],shape.top)}
      }catch(_){check(alive(),"Tarkistus keskeytetty.");totals.errors++;if(d)errorDates.add(d)}
      if(++i%10===0||i===options.length){progress({processed:i,total:options.length});await new Promise(r=>setTimeout(r,0))}
    }
    check(alive(),"Tarkistus keskeytetty.");
    const [y,m]=month.split("-").map(Number),last=new Date(Date.UTC(y,m,0)).getUTCDate();
    const missing=Array.from({length:last},(_,i)=>month+"-"+String(i+1).padStart(2,"0")).filter(d=>!stored.has(d));
    const rank=map=>[...map.entries()].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,18);
    return {month,dayCount:last,stored:stored.size,totals,filenameDays:names.size,readDays:readDates.size,parsedDays:parsedDates.size,
      missingRead:missing.filter(d=>readDates.has(d)).length,missingParsed:missing.filter(d=>parsedDates.has(d)).length,
      missingError:missing.filter(d=>errorDates.has(d)&&!readDates.has(d)).length,missingUnknown:missing.filter(d=>!readDates.has(d)&&!errorDates.has(d)).length,
      shapes:Object.fromEntries(Object.entries(shapeGroups).map(([k,v])=>[k,rank(v)])),roots:Object.fromEntries(Object.entries(rootGroups).map(([k,v])=>[k,rank(v)]))};
  }
  // V4 dumps carry a minimized session summary with the same hashed ID as
  // historical Flow imports. Newer fetches update present fields; no deletion
  // or heuristic matching by date/sport. Unknown fields never reach the vault.
  const workoutStamp=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:null;
  function parseV4Training(data,requestedDates){
    if(data.format!=="polar-activity-v4-range-2")return null;
    const w=data.workoutData,stamp=workoutStamp(data.fetchedAt);
    if(!w||!stamp||!["ok","partial","failed"].includes(w.summaryStatus)||!Array.isArray(w.sessions)||w.sessions.length>1000||!Array.isArray(w.failedDays)||!Array.isArray(w.skippedDays)||!Number.isSafeInteger(w.invalid)||w.invalid<0||w.invalid>10000)throw Error("V4-harjoitusaineiston rakenne ei kelpaa.");
    const dates=new Set(requestedDates),seen=new Set(),rows=[];
    const entries=w.sportCatalog?.status==="ok"?sanitizeSportCatalog(w.sportCatalog.entries):[];
    const catalog=entries.length?{key:"polar-sport-catalog",entries,fetchedAt:stamp}:null;
    for(const s of w.sessions){
      if(!s||typeof s.id!=="string"||!/^polar-[a-f0-9]{64}$/.test(s.id)||!dates.has(s.date)||seen.has(s.id)||!Array.isArray(s.sportIds)||s.sportIds.length>100||s.sportIds.some(x=>x!==null&&(typeof x!=="string"||!/^\d{1,20}$/.test(x))))throw Error("V4-harjoitustunniste tai päivämäärä on virheellinen tai toistuva.");
      seen.add(s.id);
      const ids=sanitizeSportIds(s.sportIds);
      const out={id:s.id,date:s.date,source:"import",sport:sportLabel(ids,catalog),v4WorkoutFetchedAt:stamp};if(ids)out.sportIds=ids;
      for(const [k,max] of [["durationMin",5940],["distanceKm",10000],["avgHr",250],["maxHr",250]])if(num(s[k],max)!==null&&(!k.endsWith("Hr")||s[k]>=20))out[k]=s[k];
      const zones=sanitizeZones(s.hrZones);
      if(zones&&(out.durationMin===undefined||zones.reduce((n,z)=>n+z.seconds,0)<=out.durationMin*60+5))out.hrZones=zones;
      rows.push(out);
    }
    if(w.failedDays.length>31||w.skippedDays.length>31||w.failedDays.some(x=>!dates.has(x?.date))||w.skippedDays.some(x=>!dates.has(x)))throw Error("V4-harjoitusten hakujakso ei täsmää.");
    return {rows,catalog,catalogStatus:w.sportCatalog?.status==="ok"&&catalog?"ok":w.sportCatalog?"failed":null,catalogError:typeof w.sportCatalog?.error==="string"?w.sportCatalog.error.slice(0,160):"",status:w.summaryStatus,error:typeof w.summaryError==="string"?w.summaryError.slice(0,160):"",failedDays:w.failedDays.map(x=>({date:x.date,error:typeof x.error==="string"?x.error.slice(0,160):"Tuntematon virhe"})),skippedDays:w.skippedDays,invalid:w.invalid};
  }
  function mergeV4Training(current,rows,catalogs=[]){
    const oldCatalog=catalogSetting(current.settings),catalog=catalogs.reduce(mergeCatalog,oldCatalog);
    const catalogChanged=JSON.stringify(catalog)!==JSON.stringify(oldCatalog);
    const original=new Map(current.workouts.map(w=>[w.id,w])),workouts=new Map(original),seen=new Set();
    for(let row of rows){
      row=repairSport(row,catalog);
      const old=workouts.get(row.id),stamp=workoutStamp(row.v4WorkoutFetchedAt);
      if(!stamp)continue;
      if(!old){workouts.set(row.id,row);seen.add(row.id);continue;}
      const oldStamp=workoutStamp(old.v4WorkoutFetchedAt),newer=!oldStamp||stamp>oldStamp;
      if(oldStamp&&stamp<=oldStamp&&old.date!==row.date){seen.add(row.id);continue;}
      const next={...old};
      if(newer)next.date=row.date;
      const ids=sanitizeSportIds(row.sportIds);if(ids&&(newer||!sanitizeSportIds(old.sportIds)))next.sportIds=ids;
      if(!manualSportName(old)&&!unknownSport(row.sport)&&(improvesSport(old.sport,row.sport)||(newer&&!row.sport.includes(UNKNOWN_SPORT))))next.sport=row.sport;
      for(const k of ["durationMin","distanceKm","avgHr","maxHr","hrZones"]){
        if(row[k]!==undefined&&(newer||next[k]===undefined||next[k]===null))next[k]=row[k];
      }
      if(newer)next.v4WorkoutFetchedAt=stamp;
      workouts.set(row.id,next);seen.add(row.id);
    }
    let repaired=0;for(const [id,row] of workouts){const fixed=repairSport(row,catalog);if(fixed!==row){workouts.set(id,fixed);if(!seen.has(id))repaired++;}}
    let added=0,changed=0,unchanged=0,refreshed=0;
    for(const id of seen){
      const a=original.get(id),b=workouts.get(id);
      if(!a)added++;
      else if(JSON.stringify(a)===JSON.stringify(b))unchanged++;
      else{
        const {v4WorkoutFetchedAt:x,...aa}=a,{v4WorkoutFetchedAt:y,...bb}=b;
        if(JSON.stringify(aa)===JSON.stringify(bb)){unchanged++;refreshed++}else changed++;
      }
    }
    const settings=catalogChanged?current.settings.filter(x=>x.key!=="polar-sport-catalog").concat(catalog):current.settings;
    return {data:{...current,workouts:[...workouts.values()],settings},added,changed,unchanged,refreshed,repaired,catalogChanged,updated:added+changed+refreshed+repaired+Number(catalogChanged)};
  }
  const api={unresolvedSport,sanitizeManualSport,manualSportName,sportChoices,repairSports,setManualSport,sanitizeSportIds,catalogSetting,mergeCatalog,repairSport,parseV4Training,mergeV4Training,workoutStamp,scan,diagnose,sanitizeHistogram,sanitizeZones,heartHistogram,polarZones,stepSeries,calibratedSamples,inspectShape,workout,activity,activityRows,filenameDate,sportName,improvesSport,entries,readEntry,previewMerge,isoMinutes,classify,crc32};
  if(typeof module!=="undefined")module.exports=api;else root.PolarHistoryImport=api;
})(typeof window!=="undefined"?window:globalThis);
