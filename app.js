const DB_NAME = "polar-activity-analytics";
const DB_VERSION = 1;
let db;
let deferredPrompt;

const sample = {
  settings: { source: "sample", lastUpdated: null },
  daily: [
    {date:"2026-12-21",steps:7200,activeMinutes:82,calories:360},
    {date:"2026-12-22",steps:9450,activeMinutes:115,calories:480},
    {date:"2026-12-23",steps:6100,activeMinutes:61,calories:290},
    {date:"2026-12-24",steps:8300,activeMinutes:94,calories:410},
    {date:"2026-12-25",steps:11200,activeMinutes:132,calories:560},
    {date:"2026-12-26",steps:7800,activeMinutes:88,calories:390},
    {date:"2026-12-27",steps:8420,activeMinutes:96,calories:412}
  ],
  workouts: [
    {id:"demo-1",date:"2026-12-27",sport:"Kävely",durationMin:42,distanceKm:3.8,avgHr:108,maxHr:126},
    {id:"demo-2",date:"2026-12-25",sport:"Juoksu",durationMin:36,distanceKm:5.2,avgHr:148,maxHr:171},
    {id:"demo-3",date:"2026-12-23",sport:"Pyöräily",durationMin:55,distanceKm:16.4,avgHr:132,maxHr:158}
  ]
};

function openDB() {
  return new Promise((resolve,reject)=>{
    const req=indexedDB.open(DB_NAME,DB_VERSION);
    req.onupgradeneeded=()=>{
      const d=req.result;
      if(!d.objectStoreNames.contains("daily")) d.createObjectStore("daily",{keyPath:"date"});
      if(!d.objectStoreNames.contains("workouts")) d.createObjectStore("workouts",{keyPath:"id"});
      if(!d.objectStoreNames.contains("settings")) d.createObjectStore("settings",{keyPath:"key"});
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
function tx(store,mode="readonly"){return db.transaction(store,mode).objectStore(store)}
function getAll(store){return new Promise((resolve,reject)=>{const r=tx(store).getAll();r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function put(store,value){return new Promise((resolve,reject)=>{const r=tx(store,"readwrite").put(value);r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error)})}
function clearStore(store){return new Promise((resolve,reject)=>{const r=tx(store,"readwrite").clear();r.onsuccess=()=>resolve();r.onerror=()=>reject(r.error)})}
function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function fmt(n){return Number(n||0).toLocaleString("fi-FI")}
function dateLabel(date){return new Date(date+"T12:00:00").toLocaleDateString("fi-FI",{day:"numeric",month:"numeric"})}

async function seedIfEmpty(){
  const rows=await getAll("daily");
  if(rows.length===0){
    for(const d of sample.daily) await put("daily",d);
    for(const w of sample.workouts) await put("workouts",w);
    await put("settings",{key:"app",...sample.settings});
  }
}
async function render(){
  const daily=(await getAll("daily")).sort((a,b)=>a.date.localeCompare(b.date));
  const workouts=(await getAll("workouts")).sort((a,b)=>b.date.localeCompare(a.date));
  const today=daily[daily.length-1]||{steps:0,activeMinutes:0,calories:0};
  document.getElementById("stepsValue").textContent=fmt(today.steps);
  document.getElementById("stepsGoal").textContent=Math.min(100,Math.round((today.steps||0)/10000*100))+" % tavoitteesta";
  document.getElementById("stepsProgress").style.width=Math.min(100,(today.steps||0)/10000*100)+"%";
  document.getElementById("minutesValue").textContent=fmt(today.activeMinutes)+" min";
  document.getElementById("caloriesValue").textContent=fmt(today.calories)+" kcal";
  document.getElementById("workoutValue").textContent=workouts.filter(w=>w.date===today.date).length;
  const settings=await new Promise(resolve=>{const r=tx("settings").get("app");r.onsuccess=()=>resolve(r.result||{});r.onerror=()=>resolve({})});
  const isSample=settings.source!=="polar";
  document.getElementById("syncTitle").textContent=isSample?"Esimerkkitiedot käytössä":"Tiedot tuotu sovellukseen";
  document.getElementById("syncText").textContent=settings.lastUpdated?"Viimeisin päivitys: "+new Date(settings.lastUpdated).toLocaleString("fi-FI"):"Polar-yhteyttä ei ole vielä liitetty.";
  document.getElementById("dbStatus").textContent="Paikallinen tietokanta käytössä";
  document.getElementById("todayLabel").textContent=new Date().toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  renderWeekly(daily.slice(-7));renderHours();renderWorkouts(workouts);
  document.getElementById("insightText").textContent=`Tallennettujen päivien askelkeskiarvo on ${fmt(Math.round(daily.reduce((s,d)=>s+(d.steps||0),0)/Math.max(daily.length,1)))} askelta. Näytettävät esimerkkitiedot eivät ole Polar-mittauksiasi.`;
}
function renderWeekly(rows){
  const max=Math.max(10000,...rows.map(x=>x.steps||0));
  document.getElementById("weeklyChart").innerHTML=rows.map(d=>`<div class="bar-col"><div class="bar" style="height:${Math.max(4,(d.steps/max)*100)}%"></div><small>${new Date(d.date+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"short"})}</small></div>`).join("");
}
function renderHours(){
  const values=[12,8,18,8,14,24,40,58,32,22,47,70,44,29,53,75,60,35,22,18,9,5,3,1];
  document.getElementById("hourChart").innerHTML=values.map((v,i)=>`<div class="hour-bar ${v>45?"active":""}" style="height:${v}%"><span>${i%3===0?i:""}</span></div>`).join("");
}
function renderWorkouts(rows){
  const icons={"Kävely":"🚶","Juoksu":"🏃","Pyöräily":"🚴","Uinti":"🏊"};
  document.getElementById("workoutList").innerHTML=rows.length?rows.map(w=>`<article class="workout-item"><div class="sport-icon">${icons[w.sport]||"🏅"}</div><div><strong>${escapeHtml(w.sport)}</strong><small>${dateLabel(w.date)} · ${w.durationMin} min</small></div><div class="workout-meta"><b>${w.distanceKm?Number(w.distanceKm).toLocaleString("fi-FI")+" km":""}</b><small>${w.avgHr?`Keskisyke ${w.avgHr}`:""}</small></div></article>`).join(""):'<article class="card"><p class="muted">Harjoituksia ei vielä ole. Tuo tiedot tai lisää Polar-yhteys myöhemmin.</p></article>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function switchTab(name){
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===name));
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
document.getElementById("syncBtn").addEventListener("click",()=>toast("Polar-yhteys lisätään seuraavassa kehitysvaiheessa. Esimerkkidata on käytössä."));
document.getElementById("exportBtn").addEventListener("click",async()=>{
  const payload={format:"polar-activity-analytics-backup",version:1,exportedAt:new Date().toISOString(),daily:await getAll("daily"),workouts:await getAll("workouts")};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="polar-activity-backup.json";a.click();URL.revokeObjectURL(a.href);toast("Varmuuskopio ladattu.");
});
document.getElementById("importFile").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(!Array.isArray(data.daily)||!Array.isArray(data.workouts))throw new Error("Tiedostomuoto ei kelpaa.");
    for(const d of data.daily){if(d.date&&Number.isFinite(Number(d.steps)))await put("daily",d)}
    for(const w of data.workouts){if(w.id&&w.date)await put("workouts",w)}
    await put("settings",{key:"app",source:"import",lastUpdated:new Date().toISOString()});
    await render();toast("Tiedot tuotu tähän puhelimeen.");
  }catch(err){toast("Tuonti epäonnistui: "+err.message)}
  e.target.value="";
});
document.getElementById("clearBtn").addEventListener("click",async()=>{
  if(!confirm("Poistetaanko kaikki tämän sovelluksen paikalliset tiedot tältä selaimelta?"))return;
  await clearStore("daily");await clearStore("workouts");await clearStore("settings");await seedIfEmpty();await render();toast("Paikalliset tiedot tyhjennetty ja esimerkkidata palautettu.");
});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;document.getElementById("installBtn").hidden=false});
document.getElementById("installBtn").addEventListener("click",async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();deferredPrompt=null;document.getElementById("installBtn").hidden=true});
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
(async()=>{try{db=await openDB();await seedIfEmpty();await render();if(navigator.storage?.persist){const granted=await navigator.storage.persist();if(!granted)console.info("Persistent storage not granted by browser.");}}catch(e){document.getElementById("dbStatus").textContent="Tietokannan avaus epäonnistui";toast("Paikallinen tietokanta ei käynnistynyt tässä selaimessa.")}})();
