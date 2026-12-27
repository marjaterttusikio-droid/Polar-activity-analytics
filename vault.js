/* Password-protected local vault. No network dependencies. */
(function(root){
  "use strict";
  const FORMAT="polar-activity-encrypted-vault",VERSION=1,ITERATIONS=600000;
  const MAX_PLAINTEXT=48*1024*1024,MAX_FILE=65*1024*1024;
  const enc=new TextEncoder(),dec=new TextDecoder("utf-8",{fatal:true});
  const c=()=>{if(!root.crypto?.subtle||!root.crypto.getRandomValues)throw new Error("Selaimen turvallinen salaus ei ole käytettävissä. Käytä HTTPS-sovellusta.");return root.crypto};
  function bytesTo64(value){const a=new Uint8Array(value);let s="";for(let i=0;i<a.length;i+=0x4000)s+=String.fromCharCode(...a.subarray(i,i+0x4000));return root.btoa(s)}
  function from64(value,max){
    if(typeof value!=="string"||value.length>Math.ceil(max/3)*4||value.length%4!==0||!/^[A-Za-z0-9+/]*={0,2}$/.test(value))throw new Error("Salattu tiedosto ei kelpaa.");
    const raw=root.atob(value);if(raw.length>max)throw new Error("Salattu tiedosto on liian suuri.");
    return Uint8Array.from(raw,x=>x.charCodeAt(0));
  }
  function random(n){return c().getRandomValues(new Uint8Array(n))}
  function checkPassword(p,create=false){if(typeof p!=="string"||p.length>512||!p.length||(create&&(p.length<14||!p.trim())))throw new Error(create?"Valitse vähintään 14 merkin salasana, mieluiten usean sanan salalause.":"Anna varmuuskopion tai sovelluksen salasana.")}
  function validData(data){
    if(!data||typeof data!=="object"||!Array.isArray(data.daily)||!Array.isArray(data.workouts)||!Array.isArray(data.settings))throw new Error("Tietokannan sisältö ei kelpaa.");
    for(const rows of [data.daily,data.workouts,data.settings])if(rows.some(r=>!r||typeof r!=="object"||Array.isArray(r)))throw new Error("Tietokanta sisältää virheellisiä rivejä.");
    return data;
  }
  function header(record){
    return JSON.stringify([FORMAT,VERSION,record.iterations,record.salt,record.revision]);
  }
  function validateRecord(record){
    if(!record||record.format!==FORMAT||record.version!==VERSION||record.iterations!==ITERATIONS||!Number.isSafeInteger(record.revision)||record.revision<1)throw new Error("Salatun tiedoston versio tai muoto ei kelpaa.");
    const salt=from64(record.salt,16),iv=from64(record.iv,12),ciphertext=from64(record.ciphertext,MAX_PLAINTEXT+16);
    if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw new Error("Salatun tiedoston rakenne on virheellinen.");
    return {salt,iv,ciphertext};
  }
  async function derive(password,salt){
    checkPassword(password);const p=enc.encode(password);let material;
    try{material=await c().subtle.importKey("raw",p,"PBKDF2",false,["deriveKey"])}
    finally{p.fill(0)}
    return c().subtle.deriveKey({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
  }
  async function seal(data,key,recordHeader,revision){
    validData(data);
    if(!Number.isSafeInteger(revision)||revision<1)throw new Error("Tietokannan versio ei kelpaa.");
    const record={id:"main",format:FORMAT,version:VERSION,iterations:ITERATIONS,salt:recordHeader.salt,revision,iv:bytesTo64(random(12))};
    const plain=enc.encode(JSON.stringify(data));
    if(plain.length>MAX_PLAINTEXT){plain.fill(0);throw new Error("Tietokanta ylittää 48 MiB:n salausrajan. Vanhat tiedot säilyvät.")}
    try{
      const ciphertext=await c().subtle.encrypt({name:"AES-GCM",iv:from64(record.iv,12),additionalData:enc.encode(header(record)),tagLength:128},key,plain);
      return {...record,ciphertext:bytesTo64(ciphertext)};
    }finally{plain.fill(0)}
  }
  async function create(data,password){
    checkPassword(password,true);const salt=random(16),key=await derive(password,salt);
    const record=await seal(data,key,{salt:bytesTo64(salt)},1);
    return {record,key,data};
  }
  async function unlock(record,password){
    const {salt,iv,ciphertext}=validateRecord(record),key=await derive(password,salt);
    let plain;
    try{plain=new Uint8Array(await c().subtle.decrypt({name:"AES-GCM",iv,additionalData:enc.encode(header(record)),tagLength:128},key,ciphertext))}
    catch(_){throw new Error("Salasana on väärä tai salattu tiedosto on vioittunut.")}
    try{return {record,key,data:validData(JSON.parse(dec.decode(plain)))}}finally{plain.fill(0)}
  }
  function sameRecord(a,b){return a==null&&b==null||!!a&&!!b&&a.revision===b.revision&&a.salt===b.salt&&a.iv===b.iv&&a.ciphertext===b.ciphertext}

  // Keep the existing database name. The version upgrade only creates a new
  // store; legacy data is cleared later in the same transaction that stores
  // the successfully encrypted replacement.
  const LEGACY=["daily","workouts","settings"];
  function openDatabase(onBlocked){
    return new Promise((resolve,reject)=>{
      const req=root.indexedDB.open("polar-activity-analytics",2);
      req.onupgradeneeded=()=>{
        const db=req.result;
        for(const [name,path] of [["daily","date"],["workouts","id"],["settings","key"],["vault","id"]])if(!db.objectStoreNames.contains(name))db.createObjectStore(name,{keyPath:path});
      };
      req.onblocked=()=>onBlocked?.();
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error||new Error("Tietokantaa ei voitu avata."));
    });
  }
  function readVault(db){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("vault","readonly"),req=tx.objectStore("vault").get("main");let result;
      req.onsuccess=()=>{result=req.result??null};
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(tx.error||new Error("Tietokannan luku epäonnistui."));
    });
  }
  function readLegacy(db){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(LEGACY,"readonly"),result={};
      for(const name of LEGACY){const req=tx.objectStore(name).getAll();req.onsuccess=()=>{result[name]=req.result}}
      tx.oncomplete=()=>{try{resolve(validData(result))}catch(err){reject(err)}};tx.onabort=()=>reject(tx.error||new Error("Vanhojen tietojen luku epäonnistui."));
    });
  }
  function commit(db,expected,record,clearLegacy=false){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(clearLegacy?["vault",...LEGACY]:["vault"],"readwrite");
      const store=tx.objectStore("vault"),req=store.get("main");
      let conflict=false,writeError=null;
      req.onsuccess=()=>{
        if(!sameRecord(req.result??null,expected)){conflict=true;tx.abort();return}
        try{
          if(record===null)store.delete("main");else store.put(record);
          if(clearLegacy)for(const name of LEGACY)tx.objectStore(name).clear();
        }catch(err){writeError=err;tx.abort()}
      };
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(new Error(conflict?"Tietokanta muuttui toisessa välilehdessä. Lukitse ja avaa sovellus uudelleen.":(writeError?.message||tx.error?.message||"Tietokannan tallennus epäonnistui. Vanhat tiedot säilyvät.")));
    });
  }
  const api={FORMAT,VERSION,ITERATIONS,MAX_FILE,create,unlock,seal,validateRecord,validData,sameRecord,openDatabase,readVault,readLegacy,commit};
  if(typeof module!=="undefined")module.exports=api;else root.PolarVault=api;
})(typeof window!=="undefined"?window:globalThis);
