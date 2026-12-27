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

const R=window.PolarReports;
let localDaily=[],localWorkouts=[],reportPeriod="month",reportSelection={};
let reportReady=false,historyPeriod="year",historyReady=false;
const $=id=>document.getElementById(id);
const valid=R.number;
const display=(n,unit="")=>n===null||n===undefined?"—":Number(n).toLocaleString("fi-FI",{maximumFractionDigits:1})+(unit?" "+unit:"");
const duration=n=>n===null||n===undefined?"—":Math.floor(Math.round(n)/60)+" h "+(Math.round(n)%60)+" min";
function legacyDemoDaily(d){return sample.daily.some(x=>x.date===d.date&&x.steps===d.steps&&x.activeMinutes===d.activeMinutes&&x.calories===d.calories)}
function legacyDemoWorkout(w){return sample.workouts.some(x=>x.id===w.id)}
function isDemo(row,kind){return row.source==="sample"||row.source==="demo"||(!row.source&&(kind==="daily"?legacyDemoDaily(row):legacyDemoWorkout(row)))}
const sampleDaily=sample.daily.map(d=>({...d,source:"sample",activeCalories:d.calories}));
const demoReports=(()=>{
  // Synthetic history for exploring comparison charts; never saved as personal records.
  const end=R.localToday(),year=Number(end.slice(0,4)),daily=[],workouts=[];
  for(const d of R.days((year-4)+"-01-01",end)){
    const i=Number(d.slice(8)),m=Number(d.slice(5,7)),y=Number(d.slice(0,4));
    const steps=5200+(i*1379+m*311+y*173)%6800;
    const activeMinutes=42+(i*19+m*7)%105,activeCalories=190+(i*43+m*13)%580;
    daily.push({date:d,steps,activeMinutes,activeCalories,totalCalories:1720+activeCalories,source:"sample"});
    if(i%Math.max(2,5-(y-(year-4)))===0){workouts.push({id:"synthetic-"+d,date:d,sport:["Kävely","Juoksu","Pyöräily","Kuntosali"][(i+m)%4],durationMin:25+(i*7+m)%65,source:"sample"})}
  }
  for(const d of sampleDaily){const pos=daily.findIndex(x=>x.date===d.date);if(pos>=0)daily[pos]={...daily[pos],...d};}
  const known=new Set(sample.workouts.map(w=>w.date));
  return {daily,workouts:[...workouts.filter(w=>!known.has(w.date)),...sample.workouts.filter(w=>w.date<=end)]};
})();
async function seedIfEmpty(){
  const rows=await getAll("daily"), ws=await getAll("workouts");
  const settings=await getAll("settings");
  if(!rows.length&&!ws.length&&!settings.length)await put("settings",{key:"app",source:"sample",lastUpdated:null});
}
async function render(){
  const daily=(await getAll("daily")).filter(x=>R.validDate(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const workouts=(await getAll("workouts")).filter(x=>R.validDate(x.date)).sort((a,b)=>b.date.localeCompare(a.date));
  localDaily=daily.filter(x=>!isDemo(x,"daily"));
  localWorkouts=workouts.filter(x=>!isDemo(x,"workouts"));
  const settings=(await getAll("settings")).find(x=>x.key==="app")||{};
  const isSample=!localDaily.length&&!localWorkouts.length;
  const shownD=isSample?sampleDaily:localDaily, shownW=isSample?sample.workouts:localWorkouts;
  const latest=shownD.at(-1),latestDate=latest?.date||shownW[0]?.date;
  $("homeDate").textContent=latestDate?"TALLENNETTU PÄIVÄ "+latestDate.split("-").reverse().join("."):"EI TIETOJA";
  $("stepsValue").textContent=display(valid(latest?.steps));
  const steps=valid(latest?.steps), minutes=valid(latest?.activeMinutes);
  $("stepsGoal").textContent=steps===null?"Ei mittausta":Math.min(100,Math.round(steps/10000*100))+" % tavoitteesta";
  $("stepsProgress").style.width=(steps===null?0:Math.min(100,steps/10000*100))+"%";
  $("minutesValue").textContent=display(minutes,"min");
  $("caloriesValue").textContent=display(valid(latest?.activeCalories),"kcal");
  $("workoutValue").textContent=latestDate?shownW.filter(w=>w.date===latestDate).length:"—";
  $("syncTitle").textContent=isSample?"Esimerkkitiedot käytössä":"Omat tuodut tiedot";
  $("sourceChip").textContent=isSample?"Esimerkkidata":"Tuodut tiedot";
  $("syncText").textContent=settings.lastUpdated?"Viimeisin tuonti: "+new Date(settings.lastUpdated).toLocaleString("fi-FI")+" · Ei suoraa Polar-yhteyttä":"Polar-yhteyttä ei ole vielä liitetty.";
  $("dbStatus").textContent="Paikallinen tietokanta käytössä";
  $("todayLabel").textContent=new Date().toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  renderWeekly(shownD.slice(-7));renderHours(isSample);renderWorkouts(shownW);
  const known=shownD.map(d=>valid(d.steps)).filter(n=>n!==null);
  $("insightText").textContent=(known.length?"Tallennettujen päivien askelkeskiarvo on "+display(known.reduce((a,b)=>a+b,0)/known.length)+" askelta. ":"Ei askelmittauksia. ")+(isSample?"Esimerkkitiedot eivät ole Polar-mittauksiasi.":"Tuodun datan alkuperää ei ole vahvistettu Polarista.");
  if(!reportReady){reportReady=true}
  $("reportSource").value=isSample?"demo":"local";
  setupReportDates();renderReport();
  if(!historyReady){historyReady=true;$("historySource").value=isSample?"demo":"local"}
  else if(isSample)$("historySource").value="demo";
  else $("historySource").value="local";
  renderHistory();
}
function renderWeekly(rows){
  const max=Math.max(10000,...rows.map(x=>valid(x.steps)??0));
  document.getElementById("weeklyChart").innerHTML=rows.map(d=>`<div class="bar-col"><div class="bar" style="height:${(valid(d.steps)===null?0:valid(d.steps)/max*100)}%"></div><small>${new Date(d.date+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"short"})}</small></div>`).join("");
}
function renderHours(isSample){
  $("hoursNote").textContent=isSample?"Havainnollistava esimerkki":"Tuntikohtaista mittausdataa ei ole vielä tuettu.";
  $("idleValue").textContent=isSample?"7 h 40 min":"—";$("idleNote").textContent=isSample?"Esimerkkidata":"Ei mittausta";
  $("boutsValue").textContent=isSample?"12":"—";$("boutsNote").textContent=isSample?"Esimerkkidata":"Ei mittausta";
  if(!isSample){$("hourChart").innerHTML="";return}

  const values=[12,8,18,8,14,24,40,58,32,22,47,70,44,29,53,75,60,35,22,18,9,5,3,1];
  document.getElementById("hourChart").innerHTML=values.map((v,i)=>`<div class="hour-bar ${v>45?"active":""}" style="height:${v}%"><span>${i%3===0?i:""}</span></div>`).join("");
}
function renderWorkouts(rows){
  const icons={"Kävely":"🚶","Juoksu":"🏃","Pyöräily":"🚴","Uinti":"🏊"};
  document.getElementById("workoutList").innerHTML=rows.length?rows.map(w=>`<article class="workout-item"><div class="sport-icon">${Object.hasOwn(icons,w.sport)?icons[w.sport]:"🏅"}</div><div><strong>${escapeHtml(w.sport||"Tuntematon laji")}</strong><small>${dateLabel(w.date)} · ${display(valid(w.durationMin),"min")}</small></div><div class="workout-meta"><b>${valid(w.distanceKm)!==null?display(w.distanceKm,"km"):""}</b><small>${valid(w.avgHr)!==null?`Keskisyke ${display(w.avgHr)}`:""}</small></div></article>`).join(""):'<article class="card"><p class="muted">Harjoituksia ei vielä ole. Tuo tiedot tai lisää Polar-yhteys myöhemmin.</p></article>';
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function switchTab(name){
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===name));
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
document.getElementById("syncBtn").addEventListener("click",()=>toast("Polar-yhteys ei ole vielä käytössä. Voit tuoda JSON-varmuuskopion."));
document.getElementById("exportBtn").addEventListener("click",async()=>{
  const payload={format:"polar-activity-analytics-backup",version:2,exportedAt:new Date().toISOString(),daily:(await getAll("daily")).map(d=>({...d,source:isDemo(d,"daily")?"sample":d.source||"import"})),workouts:(await getAll("workouts")).map(w=>({...w,source:isDemo(w,"workouts")?"sample":w.source||"import"}))};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
  const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="polar-activity-backup.json";a.click();URL.revokeObjectURL(a.href);toast("Varmuuskopio ladattu.");
});
document.getElementById("importFile").addEventListener("change",async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    const data=JSON.parse(await file.text());
    if(!Array.isArray(data.daily)||!Array.isArray(data.workouts))throw new Error("Tiedostomuoto ei kelpaa.");
    const importedDaily=data.daily.filter(d=>d&&R.validDate(d.date)).map(d=>({...d,source:isDemo(d,"daily")?"sample":"import"}));
    const importedWorkouts=data.workouts.filter(w=>w&&R.validDate(w.date)&&((typeof w.id==="string"&&w.id.trim())||(typeof w.id==="number"&&Number.isFinite(w.id)))).map(w=>({...w,source:isDemo(w,"workouts")?"sample":"import"}));
    if(importedDaily.length+importedWorkouts.length!==data.daily.length+data.workouts.length)throw new Error("Tiedostossa on virheellisiä päivämääriä tai harjoitustunnisteita.");
    if(!confirm("Tuodaanko tiedot? Samalla päivämäärällä tai harjoitustunnuksella olevat omat tiedot korvataan tuoduilla tiedoilla. Esimerkkirivejä ei tuoda.")){e.target.value="";return;}
    await new Promise((resolve,reject)=>{
      const t=db.transaction(["daily","workouts","settings"],"readwrite");
      for(const d of importedDaily)if(d.source!=="sample")t.objectStore("daily").put(d);
      for(const w of importedWorkouts)if(w.source!=="sample")t.objectStore("workouts").put(w);
      t.objectStore("settings").put({key:"app",source:"import",lastUpdated:new Date().toISOString()});
      t.oncomplete=resolve;t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);
    });
    await render();toast("Tiedot tuotu tähän puhelimeen.");
  }catch(err){toast("Tuonti epäonnistui: "+err.message)}
  e.target.value="";
});
document.getElementById("clearBtn").addEventListener("click",async()=>{
  if(!confirm("Poistetaanko kaikki tämän sovelluksen paikalliset tiedot tältä selaimelta?"))return;
  await clearStore("daily");await clearStore("workouts");await clearStore("settings");await seedIfEmpty();await render();toast("Paikalliset tiedot tyhjennetty. Näytetään esimerkkitiedot.");
});
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;document.getElementById("installBtn").hidden=false});
document.getElementById("installBtn").addEventListener("click",async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();deferredPrompt=null;document.getElementById("installBtn").hidden=true});
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}
(async()=>{try{db=await openDB();await seedIfEmpty();await render();if(navigator.storage?.persist){const granted=await navigator.storage.persist();if(!granted)console.info("Persistent storage not granted by browser.");}}catch(e){document.getElementById("dbStatus").textContent="Tietokannan avaus epäonnistui";toast("Paikallinen tietokanta ei käynnistynyt tässä selaimessa.")}})();

function sourceData(){return $("reportSource").value==="demo"?demoReports:{daily:localDaily,workouts:localWorkouts}}
function periodLabel(key){
  return key.length===4?key:new Date(key+"-01T12:00:00").toLocaleDateString("fi-FI",{month:"long",year:"numeric"});
}
function selectionState(){
  const key=$("reportSource").value+"-"+reportPeriod;
  return reportSelection[key]??(reportSelection[key]={selected:null,comparison:null,auto:true,mode:"matched"});
}
function setupReportDates(){
  const {daily,workouts}=sourceData(), today=R.localToday(), current=R.keyFor(reportPeriod,today);
  const dates=[...daily,...workouts].map(r=>r.date).filter(d=>R.validDate(d)&&d<=today).sort();
  const first=R.previousKey(reportPeriod,R.keyFor(reportPeriod,dates[0]||today)), keys=[];
  if(reportPeriod==="month"){
    const [y,m]=first.split("-").map(Number);
    for(let d=new Date(Date.UTC(y,m-1,1));d.toISOString().slice(0,7)<=current;d.setUTCMonth(d.getUTCMonth()+1))keys.push(d.toISOString().slice(0,7));
  }else for(let y=Number(first);y<=Number(current);y++)keys.push(String(y));
  if(!keys.includes(current))keys.push(current);
  const state=selectionState(),selected=keys.includes(state.selected)?state.selected:current;
  const previous=R.previousKey(reportPeriod,selected);
  // Include one additional prior period for comparison even if it has no records.
  const sorted=[...new Set([...keys,previous,R.previousKey(reportPeriod,keys[0])])].sort().reverse();
  const comparison=state.auto||!sorted.includes(state.comparison)?previous:state.comparison;
  const options=sorted.map(k=>'<option value="'+k+'">'+escapeHtml(periodLabel(k))+'</option>').join("");
  $("reportDate").innerHTML=keys.slice().reverse().map(k=>'<option value="'+k+'">'+escapeHtml(periodLabel(k))+'</option>').join("");
  $("compareDate").innerHTML=options;
  $("reportDate").value=selected;$("compareDate").value=comparison;
  $("compareAuto").checked=state.auto;
  $("compareMode").value=state.mode;
  state.selected=selected;state.comparison=comparison;
}
document.querySelectorAll(".report-period").forEach(b=>b.addEventListener("click",()=>{
  reportPeriod=b.dataset.period;
  document.querySelectorAll(".report-period").forEach(x=>{x.classList.toggle("active",x===b);x.setAttribute("aria-pressed",String(x===b))});
  setupReportDates();renderReport();
}));
$("reportDate").addEventListener("change",()=>{selectionState().selected=$("reportDate").value;setupReportDates();renderReport()});
$("compareDate").addEventListener("change",()=>{
  const state=selectionState();state.comparison=$("compareDate").value;state.auto=false;$("compareAuto").checked=false;renderReport();
});
$("compareAuto").addEventListener("change",()=>{selectionState().auto=$("compareAuto").checked;setupReportDates();renderReport()});
$("compareMode").addEventListener("change",()=>{selectionState().mode=$("compareMode").value;renderReport()});
$("reportSource").addEventListener("change",()=>{setupReportDates();renderReport()});
function niceDate(d){return d.split("-").reverse().join(".")}
function metricValue(f,n,avg=false){return f.unit==="min"&&!avg?duration(n):display(n,f.unit)}
function coverage(f,m){
  if(f.avg)return m.n+"/"+m.expected+" mittauspäivää";
  if(f.key==="count")return "Kirjatut suoritukset; kattavuus tuntematon";
  return m.n+"/"+m.expected+" harjoituksesta kesto tiedossa";
}
function delta(f,a,b,avg=false){
  const c=R.change(a,b);if(!c)return "—";
  const sign=c.absolute>0?"+":c.absolute<0?"−":"";
  const absolute=sign+metricValue(f,Math.abs(c.absolute),avg);
  return absolute+(c.percent===null?" · % ei laskettavissa":" · "+(c.percent>0?"+":"")+display(c.percent,"%"));
}
const comparisonColors=["#168d75","#4779b8"];
function comparisonLegend(names){
  return '<div class="comparison-legend">'+names.map((name,i)=>'<span><i class="compare-dot '+(i===0?"selected-dot":"comparison-dot")+'"></i>'+escapeHtml(name)+'</span>').join("")+'</div>';
}
function chart(f,bucketsA,bucketsB,avg,names){
  const toSeries=buckets=>buckets.map(b=>({label:b.label,detail:b.detail,value:avg?b[f.key].avg:b[f.key].total,cover:coverage(f,b[f.key])}));
  const series=[toSeries(bucketsA),toSeries(bucketsB)],length=Math.max(...series.map(s=>s.length));
  const legend=comparisonLegend(names);
  const known=series.flat().filter(p=>p.value!==null);if(!known.length)return legend+'<p class="muted chart-empty">Ei mittaustietoja kummaltakaan ajalta.</p>';
  const max=Math.max(1,...known.map(p=>p.value)),W=440,H=210,left=66,right=12,top=16,bottom=37,pw=W-left-right,ph=H-top-bottom;
  const dx=pw/Math.max(1,length),x=i=>left+dx*(i+.5),y=v=>top+ph*(1-v/max);
  const grid=[0,.25,.5,.75,1].map(t=>'<line x1="'+left+'" y1="'+y(max*t)+'" x2="'+(W-right)+'" y2="'+y(max*t)+'" stroke="#e4eaf0"/><text x="'+(left-6)+'" y="'+(y(max*t)+4)+'" text-anchor="end">'+escapeHtml(display(max*t))+'</text>').join("");
  let shapes="";
  series.forEach((items,k)=>{
    let last=null;const color=comparisonColors[k];
    items.forEach((v,i)=>{
      const xx=x(i);if(v.value===null){last=null;return;}
      if(f.chart==="bar"){
        const bx=xx+(k===0?-dx*.37:dx*.03),bw=dx*.34;
        if(v.value===0)shapes+='<circle cx="'+(bx+bw/2)+'" cy="'+y(0)+'" r="2" fill="'+color+'"/>';
        else shapes+='<rect x="'+bx+'" y="'+y(v.value)+'" width="'+bw+'" height="'+Math.max(1,ph*(v.value/max))+'" rx="1" fill="'+color+'"/>';
      }else{
        if(last!==null)shapes+='<line x1="'+last.x+'" y1="'+last.y+'" x2="'+xx+'" y2="'+y(v.value)+'" stroke="'+color+'" stroke-width="2.5"'+(k===1?' stroke-dasharray="5 3"':'')+'/>';
        shapes+='<circle cx="'+xx+'" cy="'+y(v.value)+'" r="2.8" fill="'+color+'"/>';last={x:xx,y:y(v.value)};
      }
    });
  });
  const labels=Array.from({length},(_,i)=>{
    const show=length<=12?(length<10||i%2===0||i===length-1):(i===0||i===length-1||(i+1)%5===0);
    return show?'<text x="'+x(i)+'" y="'+(H-13)+'" text-anchor="middle">'+escapeHtml(series[0][i]?.label||series[1][i]?.label||"")+'</text>':"";
  }).join("");
  const cell=v=>v?'<td>'+display(v.value)+'<small>'+escapeHtml(v.detail)+' · '+escapeHtml(v.cover)+'</small></td>':'<td>—<small>Ei kuulu jaksoon</small></td>';
  const rows=Array.from({length},(_,i)=>'<tr><th>'+escapeHtml(series[0][i]?.label||series[1][i]?.label||"")+'</th>'+cell(series[0][i])+cell(series[1][i])+'</tr>').join("");
  return legend+'<svg class="report-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(f.label+' '+f.unit+' – '+names.join(" ja "))+'">'+grid+shapes+labels+'</svg><details><summary>Näytä kuvaajan arvot</summary><div class="report-table"><table><thead><tr><th>Ajankohta</th><th>'+escapeHtml(names[0])+' ('+f.unit+')</th><th>'+escapeHtml(names[1])+' ('+f.unit+')</th></tr></thead><tbody>'+rows+'</tbody></table></div></details>';
}
function renderReport(){
  const key=$("reportDate").value,compareKey=$("compareDate").value;if(!key||!compareKey)return;
  const {daily,workouts}=sourceData(),ranges=R.compareRanges(reportPeriod,key,compareKey,R.localToday(),$("compareMode").value);
  const r=ranges.selected,q=ranges.comparison;
  const a=R.summarize(daily,workouts,r.start,r.end),b=R.summarize(daily,workouts,q.start,q.end);
  const names=[periodLabel(key),periodLabel(compareKey)],headA=escapeHtml(names[0]),headB=escapeHtml(names[1]);
  const demo=$("reportSource").value==="demo";
  $("reportNotice").textContent=(demo?"ESIMERKKIDATA – kuvitteelliset luvut, eivät Polar-mittauksia. ":"Omat tuodut tiedot – alkuperää ei ole vahvistettu Polarista. ")+(ranges.aligned?"Keskeneräinen jakso: molempien jaksojen rajaus samaan kalenterikohtaan. Nykyinen päivä voi vielä täydentyä.":ranges.ongoing?"Keskeneräinen jakso: kaikki käytettävissä olevat päivät; jaksot voivat olla eri pituiset. Nykyinen päivä voi vielä täydentyä.":"Vertailu valittujen kokonaisten kalenterijaksojen välillä.")+(key===compareKey?" Valittu ja vertailtava ajanjakso ovat samat.":"");
  const bucketsA=R.buckets(reportPeriod,r,daily,workouts),bucketsB=R.buckets(reportPeriod,q,daily,workouts),month=reportPeriod==="month";
  let html='<article class="card report-overview"><div class="comparison-periods"><div><span class="compare-dot selected-dot"></span><strong>'+headA+'</strong><small>Valittu · '+niceDate(r.start)+' – '+niceDate(r.end)+'</small><small>Päivätietoja '+a.recorded+'/'+a.dates.length+' päivältä</small></div><div><span class="compare-dot comparison-dot"></span><strong>'+headB+'</strong><small>Vertailu · '+niceDate(q.start)+' – '+niceDate(q.end)+'</small><small>Päivätietoja '+b.recorded+'/'+b.dates.length+' päivältä</small></div></div><p class="muted">Puuttuvat tiedot eivät ole nollia. Päiväkeskiarvo lasketaan vain päivistä, joilta kyseinen mittari on tallennettu.</p></article>';
  html+='<h3 class="report-summary-heading">Yhteenveto: '+headA+'</h3><div class="report-grid">'+R.fields.map(f=>{const m=a.metrics[f.key];return '<article class="metric-card report-metric"><span>'+f.label+'</span><strong>'+metricValue(f,m.total)+'</strong><small>'+(f.avg?'Päiväkeskiarvo: '+metricValue(f,m.avg,true)+'<br>':'')+escapeHtml(coverage(f,m))+'</small></article>'}).join("")+'</div>';
  html+='<article class="card"><h3>Ajanjaksojen vertailu</h3><p class="muted">'+headA+' verrattuna ajanjaksoon '+headB+'. Kokonaismäärien muutosta näytetään päivämittareissa vain, kun molemmat jaksot sisältävät kaikki mittauspäivät. Kirjattujen harjoitusten vertailu ei takaa täydellistä harjoitushistoriaa.</p><div class="report-table comparison-table"><table><thead><tr><th>Mittari</th><th class="selected-heading">'+headA+'<small>Valittu</small></th><th class="comparison-heading">'+headB+'<small>Vertailu</small></th><th>Muutos</th></tr></thead><tbody>';
  for(const f of R.fields){
    const c=a.metrics[f.key],p=b.metrics[f.key];
    const totalsComparable=f.avg?c.n===c.expected&&p.n===p.expected:f.key==="durationMin"?c.n===c.expected&&p.n===p.expected:true;
    html+='<tr><th>'+f.label+' yhteensä</th><td>'+metricValue(f,c.total)+'</td><td>'+metricValue(f,p.total)+'</td><td>'+(totalsComparable?delta(f,c.total,p.total):"— (vajaa)")+'</td></tr>';
    if(f.avg)html+='<tr><th>'+f.label+' / päivä</th><td>'+metricValue(f,c.avg,true)+'<small>'+c.n+'/'+c.expected+' pv</small></td><td>'+metricValue(f,p.avg,true)+'<small>'+p.n+'/'+p.expected+' pv</small></td><td>'+delta(f,c.avg,p.avg,true)+'</td></tr>';
  }
  html+='</tbody></table></div><p class="fineprint">Muutos = valittu miinus vertailu. Prosenttimuutos lasketaan vertailujakson arvosta. Eri pituisissa jaksoissa kokonaismäärät eivät ole suoraan suhteutettuja päivien määrään; käytä myös päiväkeskiarvoja. Jos kattavuus poikkeaa, tulkitse keskiarvojen muutosta varoen.</p></article>';
  html+='<article class="card"><h3>Harjoitukset lajeittain</h3><p class="muted">Kirjattujen harjoitusten määrä ja kokonaiskesto. Tuntematon kesto jätetään pois summasta.</p>';
  const sports=new Set([...a.sports,...b.sports].map(x=>x.name));
  if(!sports.size)html+='<p class="muted">Ei kirjattuja harjoituksia kummallakaan jaksolla.</p>';
  else{
    html+='<div class="report-table"><table><thead><tr><th>Laji</th><th class="selected-heading">'+headA+'<small>Määrä / kesto</small></th><th class="comparison-heading">'+headB+'<small>Määrä / kesto</small></th><th>Muutos</th></tr></thead><tbody>';
    const sportPairs=[...sports].map(name=>({name,x:a.sports.find(s=>s.name===name),y:b.sports.find(s=>s.name===name)}));
    const countField=R.fields.find(f=>f.key==="count"),durationField=R.fields.find(f=>f.key==="durationMin");
    for(const {name,x,y} of sportPairs){
      const cell=s=>s?display(s.count,"kpl")+"<small>"+duration(s.duration)+(s.known<s.count?" · vajaa":"")+"</small>":"—";
      const cd=delta(countField,x?.count??null,y?.count??null),dd=x&&y&&x.known===x.count&&y.known===y.count?delta(durationField,x.duration,y.duration):"—";
      html+='<tr><th>'+escapeHtml(name)+'</th><td>'+cell(x)+'</td><td>'+cell(y)+'</td><td>'+cd+'<small>'+dd+'</small></td></tr>';
    }
    html+='</tbody></table></div>';
    for(const [prop,title,formatter] of [["count","Harjoituskerrat",v=>display(v,"kpl")],["duration","Harjoitteluaika",duration]]){
      const max=Math.max(1,...sportPairs.flatMap(({x,y})=>[x?.[prop]??0,y?.[prop]??0]));
      html+='<h4 class="sport-subheading">'+title+'</h4>'+comparisonLegend(names)+'<div class="sport-bars">'+sportPairs.map(({name,x,y})=>'<div class="sport-pair"><strong>'+escapeHtml(name)+'</strong>'+[x,y].map((s,i)=>'<div class="sport-pair-row"><div class="sport-track"><i style="width:'+((s?.[prop]??0)/max*100)+'%;background:'+comparisonColors[i]+'"></i></div><span>'+formatter(s?.[prop]??null)+(prop==="duration"&&s&&s.known<s.count?" (vajaa)":"")+'</span></div>').join("")+'</div>').join("")+'</div>';
    }
  }
  html+='</article>';
  for(const f of R.fields){
    const avg=!month&&f.avg;
    html+='<article class="card"><h3>'+f.label+' '+(month?"päivittäin":"kuukausittain")+'</h3><p class="muted">'+(avg?"Kuukauden päiväkeskiarvo":"Kokonaismäärä ajankohdassa")+' · '+f.unit+' · Aukko = ei tietoa tai ei kuulu jaksoon</p>'+chart(f,bucketsA,bucketsB,avg,names)+'</article>';
    if(avg)html+='<article class="card"><h3>'+f.label+' – kuukausittaiset kokonaismäärät</h3><p class="muted">'+f.unit+' · Vain tallennetut arvot</p>'+chart(f,bucketsA,bucketsB,false,names)+'</article>';
  }
  if(!demo&&daily.some(d=>valid(d.calories)!==null&&valid(d.totalCalories)===null&&valid(d.activeCalories)===null))html+='<p class="muted">Vanhan varmuuskopion calories-kentän merkitys ei ole varma. Sitä ei lasketa kumpaankaan kalorimittariin ilman erillistä luokitusta.</p>';
  $("reportContent").innerHTML=html;
}

/* 2.2 – long-term history. No network calls; calculations use existing local rows. */
document.querySelectorAll(".history-period").forEach(button=>button.addEventListener("click",()=>{
  historyPeriod=button.dataset.history;
  document.querySelectorAll(".history-period").forEach(b=>{b.classList.toggle("active",b===button);b.setAttribute("aria-pressed",String(b===button))});
  renderHistory();
}));
["historySource","historyMeasure","historyWide"].forEach(id=>$(id).addEventListener("change",renderHistory));
function historyLabel(key){return key.length===4?key:key.slice(5)+"/"+key.slice(0,4)}
function historyValue(f,m,avg){
  const n=avg?m.avg:m.total;
  return n===null||n===undefined?null:f.unit==="min"&&!avg?n/60:n;
}
function historyUnit(f,avg){return f.unit==="min"&&!avg?"h":f.unit}
function historyIncomplete(f,p){
  const m=p.metrics[f.key];
  return p.ongoing||(f.avg?m.n<m.expected:f.key==="durationMin"&&m.n<m.expected);
}
function historyMetricNote(f,p){
  const m=p.metrics[f.key];
  if(!p.hasRows)return "Ei tallennettuja tietoja";
  if(f.avg)return m.n+"/"+m.expected+" mittauspäivää"+(p.ongoing?" · Keskeneräinen":"");
  if(f.key==="count")return "Kirjatut suoritukset · kattavuus tuntematon"+(p.ongoing?" · Keskeneräinen":"");
  return m.n+"/"+m.expected+" harjoituksesta kesto tiedossa"+(p.ongoing?" · Keskeneräinen":"");
}
function historyChart(f,periods,avg,wide){
  const unit=historyUnit(f,avg),values=periods.map(p=>historyValue(f,p.metrics[f.key],avg));
  const known=values.filter(v=>v!==null);
  if(!known.length)return '<p class="muted chart-empty">Ei mittaustietoja.</p>';
  const maxValue=Math.max(1,...known);
  // Round the vertical scale upward to a readable number.
  const scale=Math.pow(10,Math.floor(Math.log10(maxValue))),max=Math.ceil(maxValue/scale*2)/2*scale;
  const W=wide?Math.max(440,periods.length*42+76):440,H=218,L=73,RR=14,T=16,B=43,pw=W-L-RR,ph=H-T-B;
  const dx=pw/Math.max(1,periods.length),x=i=>L+dx*(i+.5),y=v=>T+ph*(1-v/max);
  const grid=[0,.25,.5,.75,1].map(t=>'<line x1="'+L+'" y1="'+y(max*t)+'" x2="'+(W-RR)+'" y2="'+y(max*t)+'" stroke="#e4eaf0"/><text x="'+(L-6)+'" y="'+(y(max*t)+4)+'" text-anchor="end">'+escapeHtml(display(max*t))+'</text>').join("");
  const primary=f.key==="count"||f.key==="durationMin"?"#168d75":f.key.includes("Calories")?"#4779b8":"#168d75";
  const amber="#ac6b16";let shapes="",last=null;
  periods.forEach((p,i)=>{
    const v=values[i],xx=x(i),incomplete=historyIncomplete(f,p),color=incomplete?amber:primary;
    if(v===null){last=null;return;}
    const caption=escapeHtml(periodLabel(p.key)+": "+display(v,unit)+" · "+historyMetricNote(f,p));
    if(f.chart==="bar"){
      if(v===0)shapes+='<circle cx="'+xx+'" cy="'+y(0)+'" r="2.5" fill="'+color+'"><title>'+caption+'</title></circle>';
      else shapes+='<rect x="'+(xx-dx*.32)+'" y="'+y(v)+'" width="'+Math.max(.7,dx*.64)+'" height="'+Math.max(1,ph*v/max)+'" rx="1" fill="'+color+'"><title>'+caption+'</title></rect>';
    }else{
      if(last!==null)shapes+='<line x1="'+last.x+'" y1="'+last.y+'" x2="'+xx+'" y2="'+y(v)+'" stroke="'+(incomplete||last.incomplete?amber:primary)+'" stroke-width="2.2"'+(incomplete||last.incomplete?' stroke-dasharray="4 3"':'')+'/>';
      const radius=periods.length>70&&!wide?1.5:2.6;
      shapes+='<circle cx="'+xx+'" cy="'+y(v)+'" r="'+radius+'" fill="'+color+'"><title>'+caption+'</title></circle>';last={x:xx,y:y(v),incomplete};
    }
  });
  const monthly=historyPeriod==="month",target=wide?Math.max(2,Math.floor(pw/(monthly?70:55))):monthly?5:6;
  const step=Math.max(1,Math.ceil(periods.length/target));
  const labels=periods.map((p,i)=>{
    const show=i===0||i===periods.length-1||(i%step===0&&i<periods.length-step/2);
    return show?'<text x="'+x(i)+'" y="'+(H-15)+'" text-anchor="'+(i===0?"start":i===periods.length-1?"end":"middle")+'">'+historyLabel(p.key)+'</text>':"";
  }).join("");
  const legend='<div class="comparison-legend"><span><i class="compare-dot" style="background:'+primary+'"></i>Tallennettu arvo</span><span><i class="compare-dot history-partial-dot"></i>Vajaa tai kesken</span></div>';
  const table='<details><summary>Näytä kuvaajan kaikki arvot</summary><div class="report-table"><table><thead><tr><th>Ajanjakso</th><th>Arvo ('+unit+')</th><th>Tietojen kattavuus</th></tr></thead><tbody>'+periods.map((p,i)=>'<tr><th>'+escapeHtml(periodLabel(p.key))+(p.ongoing?'<small>Keskeneräinen</small>':'')+'</th><td>'+display(values[i])+'</td><td>'+escapeHtml(historyMetricNote(f,p))+'</td></tr>').join("")+'</tbody></table></div></details>';
  return legend+'<div class="history-chart-scroll"><svg class="report-chart history-chart" '+(wide?'style="width:'+W+'px;max-width:none"':'')+' viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(f.label+' '+unit+' – kaikki '+(monthly?"kuukaudet":"vuodet"))+'">'+grid+shapes+labels+'</svg></div>'+table;
}
function renderHistory(){
  const demo=$("historySource").value==="demo",avg=$("historyMeasure").value==="avg",wide=$("historyWide").checked;
  const {daily,workouts}=demo?demoReports:{daily:localDaily,workouts:localWorkouts};
  const h=R.historySeries(historyPeriod,daily,workouts),monthly=historyPeriod==="month";
  $("historyNotice").textContent=demo?"ESIMERKKIDATA – kuvitteelliset luvut, eivät Polar-mittauksia.":"Omat tuodut tiedot – alkuperää ei ole vahvistettu Polarista.";
  if(!h.periods.length){$("historyContent").innerHTML='<article class="card"><h3>Ei vielä omia tietoja</h3><p class="muted">Tuo tietoja Omat tiedot -välilehdeltä tai valitse esimerkkidata nähdäksesi kehitysnäkymän.</p></article>';return}
  const periods=h.periods,summary=h.overall,missing=periods.filter(p=>!p.hasRows).length;
  const fields=["count","durationMin","steps","activeMinutes","totalCalories","activeCalories"].map(key=>R.fields.find(f=>f.key===key));
  let html='<article class="card history-overview"><h3>Koko tallennettu historia</h3><p class="history-dates">'+niceDate(h.first)+' – '+niceDate(h.last)+'</p><p class="muted">'+periods.length+' '+(monthly?"kuukautta":"vuotta")+' · Päivätietoja '+summary.recorded+' päivältä'+(missing?' · '+missing+' tyhjää '+(monthly?"kuukautta":"vuotta"):'')+'. Tyhjä jakso ei tarkoita nollaa. Keskeneräinen ajanjakso sisältää tiedot tähän päivään asti.</p></article>';
  html+='<div class="report-grid">'+fields.map(f=>{
    const m=summary.metrics[f.key];
    return '<article class="metric-card report-metric"><span>'+f.label+' yhteensä</span><strong>'+metricValue(f,m.total)+'</strong><small>'+(f.avg?'Päiväkeskiarvo: '+metricValue(f,m.avg,true)+'<br>'+m.n+' mittauspäivää':escapeHtml(coverage(f,m)))+'</small></article>';
  }).join("")+'</div>';
  html+='<p class="muted history-chart-intro">Kaaviot ovat aikajärjestyksessä vanhimmasta uusimpaan. Harjoitusten määrä ja kesto kuvaavat vain kirjattuja suorituksia; nolla tarkoittaa nollaa kirjattua, ei varmasti nollaa liikuntaa. Vajaat päivämittaukset ja keskeneräiset jaksot on merkitty oranssilla. Käytä päiväkeskiarvoja eripituisten jaksojen rinnakkaiseen tulkintaan.</p>';
  for(const f of fields){
    const showAvg=avg&&f.avg;
    const label=f.label+(showAvg?" / päivä":"")+(monthly?" – kuukausittain":" – vuosittain");
    const help=showAvg?"Keskiarvo vain mitatuilta päiviltä":f.key==="count"?"Kirjatut harjoitukset":f.key==="durationMin"?"Tallennettujen kestojen summa":"Tallennettujen arvojen summa";
    html+='<article class="card"><h3>'+escapeHtml(label)+'</h3><p class="muted">'+help+' · '+historyUnit(f,showAvg)+' · Aukko = ei tietoa</p>'+historyChart(f,periods,showAvg,wide)+'</article>';
  }
  html+='<article class="card"><h3>Kaikki '+(monthly?"kuukaudet":"vuodet")+' taulukkona</h3><p class="muted">Kokonaismäärät tai päiväkeskiarvot valintasi mukaan. Vieritä taulukkoa sivusuunnassa.</p><div class="report-table history-table"><table><thead><tr><th>Ajanjakso</th>'+fields.map(f=>'<th>'+escapeHtml(f.label)+'<small>'+(avg&&f.avg?"Päiväkeskiarvo":"Yhteensä")+'</small></th>').join("")+'</tr></thead><tbody>'+periods.map(p=>'<tr><th>'+escapeHtml(periodLabel(p.key))+(p.ongoing?'<small>Keskeneräinen</small>':'')+'</th>'+fields.map(f=>{const showAvg=avg&&f.avg,m=p.metrics[f.key];return '<td>'+metricValue(f,showAvg?m.avg:m.total,showAvg)+'<small>'+escapeHtml(historyMetricNote(f,p))+'</small></td>'}).join("")+'</tr>').join("")+'</tbody></table></div></article>';
  if(!demo&&daily.some(d=>valid(d.calories)!==null&&valid(d.totalCalories)===null&&valid(d.activeCalories)===null))html+='<p class="muted">Vanhan varmuuskopion calories-kentän merkitys ei ole varma. Sitä ei lasketa kumpaankaan kalorimittariin ilman erillistä luokitusta.</p>';
  $("historyContent").innerHTML=html;
}
