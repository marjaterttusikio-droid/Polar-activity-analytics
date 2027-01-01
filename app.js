let db;
let deferredPrompt;

// Legacy demo signatures: used only to exclude records from old backups.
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

function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function dateLabel(date){return new Date(date+"T12:00:00").toLocaleDateString("fi-FI",{day:"numeric",month:"numeric"})}

const R=window.PolarReports,V4=window.PolarV4,B=R.Body,N=window.PolarNutrition;
let localBody=[],bodyRange="14",bodyYear=null,bodyRefs=true,bodySelectedDate=null;
let localDaily=[],localWorkouts=[],localCorrections=[],localHrLimits=null,localV4Weight=null,localV4Factor=V4.DEFAULT_FACTOR,reportPeriod="month",reportSelection={};
let historyPeriod="year";
let consumerView="dashboard",technicalMode=false,newSelections={month:null,year:null},trendSelection="12";
let homeDay=null,navigationEpoch=0;
let dashDay=null,nutritionTrendRange="14";
let nutritionSelected=null,nutritionRefs=true;
let workoutSport="",workoutYear="",workoutMonth="",workoutSelected=null,workoutEditId=null;
const $=id=>document.getElementById(id);
const valid=R.number;
const display=(n,unit="")=>n===null||n===undefined?"—":Number(n).toLocaleString("fi-FI",{maximumFractionDigits:1})+(unit?" "+unit:"");
const duration=n=>n===null||n===undefined?"—":Math.floor(Math.round(n)/60)+" h "+(Math.round(n)%60)+" min";
function legacyDemoDaily(d){return sample.daily.some(x=>x.date===d.date&&x.steps===d.steps&&x.activeMinutes===d.activeMinutes&&x.calories===d.calories)}
function legacyDemoWorkout(w){return sample.workouts.some(x=>x.id===w.id)}
function isDemo(row,kind){return row.source==="sample"||row.source==="demo"||(!row.source&&(kind==="daily"?legacyDemoDaily(row):legacyDemoWorkout(row)))}
function render(){
  if(!session?.data)return;
  const daily=session.data.daily.filter(x=>R.validDate(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const workouts=session.data.workouts.filter(x=>R.validDate(x.date)).sort((a,b)=>b.date.localeCompare(a.date));
  localV4Weight=V4.refWeight(session.data.settings);
  localV4Factor=V4.refFactor(session.data.settings);$("v4Factor").value=localV4Factor;
  localDaily=daily.filter(x=>!isDemo(x,"daily")).map(x=>V4.derive(x,localV4Weight,localV4Factor));
  $("v4Weight").value=localV4Weight??"";$("v4WeightClear").hidden=localV4Weight===null;
  localWorkouts=workouts.filter(x=>!isDemo(x,"workouts"));
  localCorrections=R.monthlyCorrections(session.data.settings);
  localBody=B.records(session.data.settings);
  localHrLimits=R.hrLimits(session.data.settings);renderHrSettings();
  renderHomeDay();
  $("dbStatus").textContent="Salattu paikallinen tietokanta käytössä";
  renderWorkouts(localWorkouts);
  setupReportDates();renderReport();
  renderHistory();
  renderCoverage();renderV4Coverage();renderNutritionCoverage();renderFlowMonth();renderDashboard();renderGoalForm();refreshConsumer();
}
// Calendar navigation uses civil dates; DST and month/year boundaries do not skip days.
function shiftDay(day,offset){
  const d=new Date(day+"T00:00:00Z");
  d.setUTCDate(d.getUTCDate()+offset);
  return d.toISOString().slice(0,10);
}
function homeBounds(){
  const today=R.localToday();
  const dates=[...localDaily,...localWorkouts].map(r=>r.date).filter(d=>R.validDate(d)&&d<=today);
  return {today,first:dates.reduce((a,b)=>a<b?a:b,today),hasData:dates.length>0};
}
function renderHomeDay(){
  const {today,first}=homeBounds();
  const day=homeDay&&homeDay>=first&&homeDay<=today?homeDay:today;
  homeDay=day===today?null:day;
  const daily=localDaily.find(r=>r.date===day);
  const ws=localWorkouts.filter(w=>w.date===day);
  const steps=valid(daily?.steps),hasRecord=!!daily||ws.length>0;
  $("homeDate").textContent=(day===today?"Tänään · ":"")+new Date(day+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"numeric",year:"numeric"});
  $("dayPicker").min=first;$("dayPicker").max=today;$("dayPicker").value=day;
  $("dayPrev").disabled=day<=first;$("dayNext").disabled=day>=today;
  $("dayToday").disabled=day===today;
  $("dayStatus").textContent=!hasRecord?"Ei tallennettuja tietoja tälle päivälle.":day===today?"Tämän päivän tiedot voivat vielä täydentyä.":"";
  $("stepsValue").textContent=display(steps);
  $("stepsNote").textContent=steps===null?"Ei mittausta":["samples-estimated","v4-estimated"].includes(daily?.stepsMethod)?"Arvio mittaussarjasta":daily?.stepsMethod==="samples-month-checked"?"Laskettu mittaussarjasta; kuukausisumma tarkistettu":daily?.stepsMethod==="samples-validated"?"Laskettu mittaussarjasta":"";
  if(daily?.v4?.stepMinutes>0)$("stepsNote").textContent+=($("stepsNote").textContent?" · ":"")+"V4-sarja: "+display(daily.v4.steps)+" askelta, "+duration(daily.v4.stepMinutes)+" mitattu";
  $("workoutValue").textContent=hasRecord?String(ws.length):"—";
  const ds=ws.map(w=>valid(w.durationMin)).filter(v=>v!==null);
  $("dayWorkoutNote").textContent=ws.length?ds.length?"Kesto: "+duration(ds.reduce((a,b)=>a+b,0))+(ds.length<ws.length?" (vajaa)":""):"Kesto ei tiedossa":hasRecord?"Ei kirjattuja harjoituksia":"Ei tietoa";
  const start=shiftDay(day,-6);
  const byDay=new Map(localDaily.filter(r=>r.date>=start&&r.date<=day).map(r=>[r.date,r]));
  const week=R.days(start,day).map(date=>({date,steps:valid(byDay.get(date)?.steps),estimated:R.estimatedStep(byDay.get(date))}));
  $("weekRange").textContent=dateLabel(start)+" – "+dateLabel(day)+" · 7 PÄIVÄÄ"+(week.some(r=>r.estimated)?" · oranssi = arvio":"");
  renderWeekly(week);
  const wsum=R.summarize(localDaily,localWorkouts,start,day);
  const wm=wsum.metrics;
  renderV4Home(day,start);
  $("weekSummaryHeading").textContent=day===today?"Viimeiset 7 päivää":"7 päivän yhteenveto";
  $("weekSummaryRange").textContent=niceDate(start)+" – "+niceDate(day);
  $("weekStepsValue").textContent=display(wm.steps.total);
  $("weekStepsNote").textContent=wm.steps.n+"/7 päivää"+(wm.steps.estimated?" · "+wm.steps.estimated+" arviota":"");
  $("weekWorkoutValue").textContent=display(wm.count.total,"kpl");
  $("weekWorkoutNote").textContent=wm.durationMin.total===null?"Kesto ei tiedossa":"Kesto: "+duration(wm.durationMin.total)+(wm.durationMin.n<wm.durationMin.expected?" (vajaa)":"");

  const known=week.map(r=>r.steps).filter(n=>n!==null);
  $("insightText").textContent=known.length?"Askelkeskiarvo "+display(known.reduce((a,b)=>a+b,0)/known.length)+" askelta tallennetuilta päiviltä ("+known.length+"/7)."+(week.some(r=>r.estimated)?" Sisältää arvioita.":""):"Ei askelmittauksia valitun päivän seitsemän päivän jaksolla.";
}
function v4Note(m,classZone=false){
  if(!m||m.n===0)return "Ei mittausta";
  const pct=R.v4CoveragePercent(m)??0;
  return m.n+"/"+m.expected+" pv · "+duration(m.measured)+" · "+pct.toLocaleString("fi-FI",{maximumFractionDigits:2})+" %"+(classZone?(m.n<m.expected?" · päiviä puuttuu":""):!R.v4Comparable(m)?" · vajaa":"");
}
function goalNote(m){return m.n+"/"+m.expected+" pv"+(m.estimated?" · "+m.estimated+" MET-arviota":"")+(m.partial?" · "+m.partial+" vajaata mittauspäivää":"");}
function renderV4Home(day,start){
  for(const [id,title,a,b] of [["v4Day","Päivän aktiivisuus",day,day],["v4Week","7 päivän aktiivisuus",start,day]]){
    const target=$(id),m=R.summarize(localDaily,[],a,b).metrics;
    const available=R.visibleV4Fields([m]);
    target.hidden=!available.length;target.innerHTML="";
    if(!available.length)continue;
    const fields=available.map(f=>'<div class="metric-card"><span>'+escapeHtml(f.label)+'</span><strong>'+metricValue(f,f.averageOnly?m[f.key].avg:m[f.key].total,false)+'</strong>'+(f.goal?'<small>'+escapeHtml(goalNote(m[f.key]))+'</small>':'')+'</div>').join("");
    target.innerHTML='<h3>'+title+'</h3><div class="metric-grid">'+fields+'</div><p class="fineprint">'+escapeHtml(v4Note(m.v4ActiveMin))+' · MET-laskelma, ei Polarin valmis yhteenveto.</p>'+(m.v4Goal.n?'<p class="fineprint">Aktiivisuustavoitteen MET-arvio on kalibroitu kertoimella '+V4.GOAL_FACTOR.toLocaleString("fi-FI",{maximumFractionDigits:4})+'; ei Polarin virallinen prosentti.</p>':'')+(m.v4ClassLightMin.n?'<p class="fineprint">Polar-luokkien kattavuus: '+escapeHtml(v4Note(m.v4ClassLightMin,true))+'</p>':'');
  }
}
function chooseHomeDay(day){
  if(!deadlineCheck())return;
  const {today,first}=homeBounds();
  if(!R.validDate(day)){renderHomeDay();return}
  homeDay=day<first?first:day>today?today:day;
  renderHomeDay();
}
function browseHomeDay(offset){
  if(!deadlineCheck())return;
  chooseHomeDay(shiftDay(homeDay||R.localToday(),offset));
}
$("dayPrev").addEventListener("click",()=>browseHomeDay(-1));
$("dayNext").addEventListener("click",()=>browseHomeDay(1));
$("dayToday").addEventListener("click",()=>chooseHomeDay(R.localToday()));
$("dayPicker").addEventListener("change",()=>chooseHomeDay($("dayPicker").value));
// Shared chronology: right arrow or left swipe = newer (+1).
// Gestures started on controls or horizontally scrollable content are ignored.
function bindChronologicalNavigation(id,allowed,move){
  const area=$(id);let gesture=null;
  area.addEventListener("keydown",e=>{
    if(e.target!==area||!allowed()||!deadlineCheck())return;
    if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();move(e.key==="ArrowLeft"?-1:1);}
  });
  area.addEventListener("touchstart",e=>{
    gesture=null;
    if(!allowed()||!deadlineCheck()||e.touches.length!==1||e.target?.closest?.("button,input,select,textarea,a,label,summary,[contenteditable],.coverage-scroll,.consumer-chart-scroll"))return;
    const t=e.touches[0];gesture={id:t.identifier,x:t.clientX,y:t.clientY,epoch:navigationEpoch};
  },{passive:true});
  area.addEventListener("touchmove",e=>{if(e.touches.length!==1)gesture=null;},{passive:true});
  area.addEventListener("touchcancel",()=>{gesture=null;},{passive:true});
  area.addEventListener("touchend",e=>{
    const g=gesture;gesture=null;
    if(!g||g.epoch!==navigationEpoch||e.touches.length||!allowed()||!deadlineCheck())return;
    const t=Array.from(e.changedTouches).find(x=>x.identifier===g.id);if(!t)return;
    const dx=t.clientX-g.x,dy=t.clientY-g.y;
    if(Math.abs(dx)>=65&&Math.abs(dx)>Math.abs(dy)*1.5)move(dx>0?-1:1);
  },{passive:true});
}
bindChronologicalNavigation("daySwipeArea",()=>true,browseHomeDay);
function renderWeekly(rows){
  const max=Math.max(10000,...rows.map(x=>valid(x.steps)??0));
  const rough=max/4,power=10**Math.floor(Math.log10(rough));
  const tick=[1,2,2.5,5,10].find(n=>n*power>=rough)*power,topValue=tick*4;
  const W=360,H=190,L=61,T=12,Rt=6,B=33,plotW=W-L-Rt,plotH=H-T-B;
  const y=v=>T+plotH*(1-v/topValue),dx=plotW/Math.max(1,rows.length);
  const label=v=>escapeHtml(Number(v).toLocaleString("fi-FI"));
  const grid=Array.from({length:5},(_,i)=>'<line x1="'+L+'" x2="'+(W-Rt)+'" y1="'+y(i*tick)+'" y2="'+y(i*tick)+'" stroke="#dbe4e9"/><text x="'+(L-5)+'" y="'+(y(i*tick)+4)+'" text-anchor="end">'+label(i*tick)+'</text>').join("");
  const bars=rows.map((d,i)=>{
    const v=valid(d.steps),x=L+dx*(i+.5),title=escapeHtml(dateLabel(d.date)+": "+(v===null?"Ei tietoa":display(v,"askelta")+(d.estimated?" (arvio)":""))),color=d.estimated?"#ac6b16":"#168d75";
    const marker=v===null?'<text x="'+x+'" y="'+(y(0)-5)+'" text-anchor="middle" class="step-missing">—</text>':v===0?'<circle cx="'+x+'" cy="'+y(0)+'" r="2.5" fill="'+color+'"/>':'<rect x="'+(x-dx*.29)+'" y="'+y(v)+'" width="'+(dx*.58)+'" height="'+(y(0)-y(v))+'" rx="2" fill="'+color+'"/>';
    return '<g><title>'+title+'</title>'+marker+'<text x="'+x+'" y="'+(H-13)+'" text-anchor="middle">'+escapeHtml(dateLabel(d.date))+'</text></g>';
  }).join("");
  $("weeklyChart").setAttribute("aria-label","Askelmäärän asteikko 0–"+topValue+". "+rows.map(d=>dateLabel(d.date)+": "+(d.steps===null?"ei tietoa":display(d.steps,"askelta")+(d.estimated?" (arvio)":""))).join(", "));
  $("weeklyChart").innerHTML='<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true">'+grid+bars+'</svg>';
}
// ISO week: Monday through Sunday, with the ISO week-year from Thursday.
function weekInfo(day){
  const d=new Date(day+"T00:00:00Z");
  const start=shiftDay(day,-((d.getUTCDay()+6)%7)),end=shiftDay(start,6);
  const thursday=shiftDay(start,3),year=Number(thursday.slice(0,4));
  const week=Math.floor((Date.parse(thursday)-Date.parse(year+"-01-01"))/604800000)+1;
  return {start,end,week,year};
}
function formatZoneTime(seconds){
  if(seconds===null||seconds===undefined)return "—";
  const n=Math.round(seconds);return n>=3600?Math.floor(n/3600)+" h "+Math.floor(n%3600/60)+" min "+(n%60)+" s":Math.floor(n/60)+" min "+(n%60)+" s";
}
function workoutHeartHtml(w,showSummary=true){
  const hist=P.sanitizeHistogram(w.hrHistogram),native=P.sanitizeZones(w.hrZones);
  const manual=hist&&localHrLimits?R.heartZones(hist,localHrLimits):null;
  const zones=manual?.zones??native;
  let html='<div class="workout-detail-body">'+(showSummary?'<p><strong>Keskisyke: </strong>'+display(valid(w.avgHr),"bpm")+'<br><strong>Maksimisyke: </strong>'+display(valid(w.maxHr),"bpm")+'</p>':'');
  if(!zones)return html+'<p class="muted">'+(hist?"Aseta omat sykerajat harjoitushistoriassa, niin alueajat näkyvät.":"Sykealueiden kestoja ei löytynyt. Täydennä harjoitusten syketiedot Omat tiedot -sivulla.")+'</p></div>';
  const total=manual?manual.total:zones.reduce((n,z)=>n+z.seconds,0),den=manual?total:(valid(w.durationMin)!==null&&w.durationMin>0?w.durationMin*60:total);
  const colors=["#7899ad","#589b7a","#b69a37","#d17d39","#b84e59"];
  html+='<h4>Sykealueet</h4><p class="muted">'+(manual?"Omat rajat · laskettu sykemittauksista":"Polarin alkuperäiset harjoitusalueet")+'</p>';
  for(const z of zones){
    const percent=den>0?Math.min(100,z.seconds/den*100):0;
    html+='<div class="hr-zone-row"><strong>Alue '+z.index+' · '+display(z.low)+'–'+display(z.high)+' bpm</strong><span>'+formatZoneTime(z.seconds)+' ('+display(percent,"%")+')</span><div class="hr-zone-bar"><span style="width:'+percent+'%;background:'+colors[z.index-1]+'"></span></div></div>';
  }
  if(manual){
    if(manual.below>0)html+='<p class="muted">Alueen 1 alapuolella: '+formatZoneTime(manual.below)+'</p>';
    if(manual.above>0)html+='<p class="muted">Alueen 5 yläpuolella: '+formatZoneTime(manual.above)+'</p>';
    html+='<p class="muted">Sykemittauksia yhteensä: '+formatZoneTime(total)+(valid(w.durationMin)!==null?' / '+duration(w.durationMin):'')+'. Prosentit perustuvat käytettävissä olevaan sykeaikaan.</p>';
  }else{
    html+='<p class="muted">Alueilla yhteensä: '+formatZoneTime(total)+'. '+(localHrLimits?"Omia rajoja ei voi soveltaa ilman sykemittaussarjaa. ":"")+(valid(w.durationMin)!==null?"Prosentit harjoituksen kestosta.":"Prosentit alueille kirjatusta ajasta.")+'</p>';
  }
  return html+'</div>';
}
function renderHrSettings(reset=true){
  if(reset)for(let i=0;i<6;i++)$("hrLimit"+i).value=localHrLimits?String(localHrLimits[i]):"";
  const limits=Array.from({length:6},(_,i)=>Number($("hrLimit"+i).value));
  $("hrSave").disabled=mutationBusy||!R.validHrLimits(limits);
  $("hrReset").hidden=!localHrLimits;
  $("hrLimitsStatus").textContent=localHrLimits?"Omat rajat käytössä.":"Polarin alkuperäiset rajat, jos saatavilla.";
}
async function saveHrLimits(reset=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,limits=Array.from({length:6},(_,i)=>Number($("hrLimit"+i).value));
  if(!reset&&!R.validHrLimits(limits))return;
  mutationBusy=true;
  $("hrSave").disabled=true;$("hrReset").disabled=true;
  try{
    const settings=current.data.settings.filter(s=>s.key!=="hr-zones");
    if(!reset)settings.push({key:"hr-zones",limits});
    if(await saveData({...current.data,settings},current)){if(polarPreview)clearPolarImport(true);toast(reset?"Käytetään Polar-rajoja.":"Sykerajat tallennettu.")}
  }catch(err){if(session===current)toast("Tallennus epäonnistui: "+(err?.message||"Tuntematon virhe."))}
  finally{mutationBusy=false;if(session===current){$("hrReset").disabled=false;renderHrSettings()}}
}
for(let i=0;i<6;i++)$("hrLimit"+i).addEventListener("input",()=>{if(deadlineCheck())renderHrSettings(false)});
$("hrSave").addEventListener("click",()=>saveHrLimits());
$("hrReset").addEventListener("click",()=>saveHrLimits(true));
function renderWorkouts(rows){
  if(!rows.length){$("workoutList").innerHTML='<article class="card"><p class="muted">Ei tallennettuja harjoituksia. Voit tuoda tiedot Omat tiedot -osiosta.</p></article>';return}
  const groups=new Map();
  for(const w of [...rows].filter(w=>R.validDate(w.date)).sort((a,b)=>b.date.localeCompare(a.date))){
    const info=weekInfo(w.date);
    if(!groups.has(info.start))groups.set(info.start,{...info,rows:[]});
    groups.get(info.start).rows.push(w);
  }
  $("workoutList").innerHTML=[...groups.values()].map((g,i)=>{
    const known=g.rows.map(w=>valid(w.durationMin)).filter(v=>v!==null);
    const total=known.length?duration(known.reduce((a,b)=>a+b,0))+(known.length<g.rows.length?" (vajaa)":""):"Kesto ei tiedossa";
    const list=g.rows.map(w=>`<details class="workout-detail"><summary><div><strong>${escapeHtml(w.sport||"Tuntematon laji")}</strong><small>${dateLabel(w.date)} · ${display(valid(w.durationMin),"min")}</small></div><div class="workout-meta"><b>${valid(w.distanceKm)!==null?display(w.distanceKm,"km"):""}</b><small>${valid(w.avgHr)!==null?"Keskisyke "+display(w.avgHr):""}</small></div></summary>${workoutHeartHtml(w)}</details>`).join("");
    return '<details class="workout-week"'+(i===0?' open':'')+'><summary><span><strong>Viikko '+g.week+' / '+g.year+'</strong><small>'+niceDate(g.start)+' – '+niceDate(g.end)+'</small></span><span class="week-total">'+g.rows.length+' kpl<small>'+total+'</small></span></summary><div class="week-workouts">'+list+'</div></details>';
  }).join("");
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function switchTab(name){
  if(session&&consumerView==="body"&&name!=="body"&&!allowBodyDateChange())return;
  const enteringBody=name==="body"&&consumerView!=="body";
  if(name==="workout-browser"&&consumerView!=="workout-browser")resetWorkoutBrowser();
  navigationEpoch++;
  if(name==="nutrition"&&consumerView!=="nutrition")nutritionSelected=null;
  if(name==="dev"){technicalMode=true;name="home"}
  else if(["dashboard","summary-month","summary-year","trends","body","workout-browser","nutrition"].includes(name))technicalMode=false;
  else if(name!=="data")technicalMode=true;
  consumerView=name;
  $("mainBackBar").hidden=name==="dashboard";
  $("technicalTabs").hidden=!technicalMode;
  const isReport=name==="reports-month"||name==="reports-year";
  if(name==="data"&&session){renderCoverage();renderGoalForm();}
  if(name==="history"&&session)renderHistory();
  if(isReport){
    reportPeriod=name==="reports-year"?"year":"month";
    $("reportHeading").textContent=reportPeriod==="year"?"Vuosiraportti":"Kuukausiraportti";
    setupReportDates();renderReport();
  }
  document.querySelectorAll(".tab").forEach(b=>{
    const active=b.dataset.tab===name;
    b.classList.toggle("active",active);b.setAttribute("aria-current",active?"page":"false");
  });
  document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("active",p.id===(isReport?"reports":name)));
  if(session){if(enteringBody)selectBodyDate(R.localToday());refreshConsumer()}
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>switchTab(b.dataset.tab)));
document.querySelectorAll(".dashboard-link").forEach(b=>b.addEventListener("click",()=>{
  if(!deadlineCheck())return;
  switchTab(b.dataset.view);if(typeof window.scrollTo==="function")window.scrollTo(0,0);
}));

window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;document.getElementById("installBtn").hidden=false});
document.getElementById("installBtn").addEventListener("click",async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();deferredPrompt=null;document.getElementById("installBtn").hidden=true});
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js",{updateViaCache:"none"}).catch(()=>{}))}


function sourceData(){return {daily:localDaily,workouts:localWorkouts,corrections:localCorrections}}
function periodLabel(key){
  return key.length===4?key:new Date(key+"-01T12:00:00").toLocaleDateString("fi-FI",{month:"long",year:"numeric"});
}
function selectionState(){
  const key=reportPeriod;
  return reportSelection[key]??(reportSelection[key]={selected:null,comparison:null,auto:true,mode:"matched"});
}
function setupReportDates(){
  const {daily,workouts,corrections}=sourceData(), today=R.localToday(), current=R.keyFor(reportPeriod,today);
  const dates=[...daily,...workouts,...corrections.map(c=>({date:c.month+"-01"}))].map(r=>r.date).filter(d=>R.validDate(d)&&d<=today).sort();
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
$("reportDate").addEventListener("change",()=>{selectionState().selected=$("reportDate").value;setupReportDates();renderReport()});
$("compareDate").addEventListener("change",()=>{
  const state=selectionState();state.comparison=$("compareDate").value;state.auto=false;$("compareAuto").checked=false;renderReport();
});
$("compareAuto").addEventListener("change",()=>{selectionState().auto=$("compareAuto").checked;setupReportDates();renderReport()});
$("compareMode").addEventListener("change",()=>{selectionState().mode=$("compareMode").value;renderReport()});
function niceDate(d){return d.split("-").reverse().join(".")}
function metricValue(f,n,avg=false){
  if(n===null||n===undefined)return "—";
  if(f.unit==="%")return Number(n).toLocaleString("fi-FI",{maximumFractionDigits:f.goal?0:1})+" %";
  if(f.unit==="kcal")return Number(n).toLocaleString("fi-FI",{maximumFractionDigits:0})+" kcal";
  if(f.unit==="MET")return Number(n).toLocaleString("fi-FI",{minimumFractionDigits:2,maximumFractionDigits:2})+" MET";
  return f.unit==="min"&&(!avg||f.v4)?duration(n):display(n,f.unit);
}
function delta(f,a,b,avg=false){
  const c=R.change(a,b);if(!c)return "—";
  if(f.goal){const rounded=Math.round(Math.abs(c.absolute));return (rounded===0?"":c.absolute>0?"+":"−")+rounded.toLocaleString("fi-FI")+" prosenttiyks.";}
  const roundedZero=f.unit==="min"&&Math.round(Math.abs(c.absolute))===0||f.unit==="kcal"&&Math.round(Math.abs(c.absolute))===0;
  const sign=roundedZero?"":c.absolute>0?"+":c.absolute<0?"−":"";
  const absolute=roundedZero&&c.absolute!==0?(c.absolute>0?"Kasvua":"Laskua")+" alle 1 "+(f.unit==="min"?"min":"kcal"):f.unit==="MET"&&c.absolute!==0&&Math.abs(c.absolute)<.005?sign+"alle 0,01 MET":sign+metricValue(f,Math.abs(c.absolute),avg);
  return absolute+(c.percent===null?" · % ei laskettavissa":" · "+(c.percent>0?"+":"")+display(c.percent,"%"));
}
function reportChange(f,later,earlier,avg=false,comparable=true){
  if(!comparable)return '<small class="period-change no-change">Muutos: — (vajaa)</small>';
  const c=R.change(later,earlier);
  if(!c)return '<small class="period-change no-change">Muutos: —</small>';
  const trend=c.absolute>0?"up":c.absolute<0?"down":"same";
  return '<small class="period-change '+trend+'">Muutos: '+escapeHtml(delta(f,later,earlier,avg))+'</small>';
}
function renderReport(){
  const key=$("reportDate").value,compareKey=$("compareDate").value;if(!key||!compareKey)return;
  const {daily,workouts,corrections}=sourceData();
  if(!daily.length&&!workouts.length&&!corrections.length){$("reportNotice").textContent="";$("reportContent").innerHTML='<article class="card"><p>Ei vielä omia tietoja. Tuo Polar-tiedot Omat tiedot -osiosta.</p></article>';return}
  const ranges=R.compareRanges(reportPeriod,key,compareKey,R.localToday(),$("compareMode").value);
  const r=ranges.selected,q=ranges.comparison;
  const a=R.summarize(daily,workouts,r.start,r.end,corrections),b=R.summarize(daily,workouts,q.start,q.end,corrections);
  const periods=[{key,range:r,data:a,role:"Valittu"},{key:compareKey,range:q,data:b,role:"Vertailu"}].sort((x,y)=>x.key.localeCompare(y.key));
  const [older,newer]=periods, same=older.key===newer.key;
  $("reportNotice").textContent=(ranges.aligned?"Keskeneräiset jaksot rajattu samaan kalenterikohtaan.":ranges.ongoing?"Keskeneräinen jakso: käytettävissä olevat päivät. Jaksot voivat olla eri pituiset.":"")+(same?" Sama ajanjakso valittu.":"");
  const excludedCorrection=periods.some(p=>corrections.some(c=>{
    const m=R.range("month",c.month,R.localToday());
    return m.start<=p.range.end&&m.fullEnd>=p.range.start&&(m.start<p.range.start||m.fullEnd>p.range.end);
  }));
  if(excludedCorrection)$("reportNotice").textContent+=($("reportNotice").textContent?" ":"")+"Osittaisen kuukauden Flow-summaa ei käytetä.";
  const periodHead=p=>'<div class="period-column-head '+(p.role==="Valittu"?"selected":"comparison")+'"><strong>'+escapeHtml(periodLabel(p.key))+'</strong><small>'+p.role+' · '+niceDate(p.range.start)+' – '+niceDate(p.range.end)+'</small><small>Päivätietoja '+p.data.recorded+'/'+p.data.dates.length+' pv</small>'+(localDaily.some(d=>d.v4)?'<small>V4 MET '+p.data.metrics.v4MeanMet.n+'/'+p.data.dates.length+' pv</small>':'')+'</div>';
  let html='<article class="card compact-report"><h3>Ajanjaksojen vertailu</h3><div class="period-pair period-heads">'+periodHead(older)+periodHead(newer)+'</div>';
  // Calendar order remains unchanged even when the selection is reversed.
  for(const f of [...R.fields,...R.visibleV4Fields([older.data.metrics,newer.data.metrics])]){
    const old=older.data.metrics[f.key],recent=newer.data.metrics[f.key];
    if(f.key==="v4ClassLightMin"&&!same&&R.classComparisonWarning(old,recent))html+='<p class="fineprint">Polar-luokkien kattavuudet eroavat yli 5 prosenttiyksikköä tai mittauspäiviä puuttuu. Muutokset kuvaavat kirjattua aktiivisuutta, eivät välttämättä kaikkea aktiivisuutta.</p>';
    for(const avg of f.averageOnly?[true]:f.avg?[false,true]:[false]){
      const oldValue=avg?old.avg:old.total,newValue=avg?recent.avg:recent.total;
      const title=f.key==="steps"?(avg?"Askeleet / päivä":"Askeleet yhteensä"):f.label+(f.avg&&avg&&!f.averageOnly?" / päivä":"");
      const comparable=f.classZone?true:f.v4?(old.n>0&&recent.n>0&&(avg||(R.v4Comparable(old)&&R.v4Comparable(recent)))):avg||f.key==="count"||((old.coverageN??old.n)===old.expected&&(recent.coverageN??recent.n)===recent.expected);
      const note=m=>f.goal?goalNote(m):f.v4?v4Note(m,f.classZone):f.avg?(m.coverageN??m.n)+'/'+m.expected+' päivää'+(m.correctedMonths?' · Flow-summa '+m.correctedMonths+' kk':'')+(m.estimated?' · '+m.estimated+' arviota':''):f.key==="durationMin"?m.n+'/'+m.expected+' kestot tiedossa':"Kirjatut suoritukset";
      const change=reportChange(f,newValue,oldValue,avg,comparable);
      html+='<div class="comparison-metric"><h4>'+title+'</h4><div class="period-pair"><div class="period-value earlier-value"><strong>'+metricValue(f,oldValue,avg)+'</strong><small>'+note(old)+'</small></div><div class="period-value later-value"><strong>'+metricValue(f,newValue,avg)+'</strong><small>'+note(recent)+'</small>'+(!same?change:'')+'</div></div></div>';
    }
  }
  if(older.data.metrics.v4Goal.n||newer.data.metrics.v4Goal.n)html+='<p class="fineprint">Aktiivisuustavoite: päivittäisten prosenttien keskiarvo. MET-arvio = mitatut lepokulutuksen ylittävät MET-minuutit / päivän Polar-tavoite × 100 × '+V4.GOAL_FACTOR.toLocaleString("fi-FI",{maximumFractionDigits:4})+'. Kalibroitu neljän kuukauden avulla; ei Polarin virallinen laskentakaava. Puuttuvia päiviä ei lasketa mukaan.</p>';
  if(R.v4Fields.some(f=>older.data.metrics[f.key].n||newer.data.metrics[f.key].n))html+='<p class="fineprint">Aktiivinen aika: MET &gt; 1,5. Polar-luokat lasketaan luokanvaihdoista mitatulta ajalta; ilman luokkia näkyvät MET-arviot. Laskentatapoja ei yhdistetä. Kokonaiskalorit on kalibroitu yhteisellä kertoimella '+localV4Factor.toLocaleString("fi-FI",{maximumFractionDigits:4})+'. MET-pohjaisten summien vertailu edellyttää tietoja kaikilta päiviltä ja vähintään 97,5 % ajallisesta kattavuudesta. Polar-luokkien summat vertaillaan rekisteröidyltä ajalta. Puuttuvia tunteja ei arvioida.</p>';
  if(!older.data.metrics.v4MeanMet.n&&!newer.data.metrics.v4MeanMet.n&&localDaily.some(d=>d.v4))html+='<p class="fineprint">Ei tallennettua V4 MET -mittausta näillä jaksoilla. Katso kuukausittainen V4-kattavuus kohdasta Omat tiedot.</p>';
  html+='<p class="fineprint">Muutos: uudempi − vanhempi. Polar-luokkia lukuun ottamatta vajaita summia ei verrata. Keskiarvo saatavilla olevista päivistä; Flow-summalle käytetään kuukauden kaikkia päiviä. — = ei tietoa. Harjoitukset ovat kirjattuja suorituksia; kattavuus tuntematon.</p></article>';
  html+='<article class="card compact-report"><h3>Harjoitukset lajeittain</h3>';
  const names=[...new Set([...older.data.sports,...newer.data.sports].map(x=>x.name))].sort((x,y)=>x.localeCompare(y,"fi"));
  if(!names.length)html+='<p class="muted">Ei kirjattuja harjoituksia kummallakaan jaksolla.</p>';
  else{
    html+='<div class="period-pair period-heads">'+periodHead(older)+periodHead(newer)+'</div>';
    for(const name of names){
      const sportValue=p=>p.data.sports.find(x=>x.name===name)??(p.data.metrics.count.total!==null?{count:0,duration:0,known:0}:null);
      const o=sportValue(older),n=sportValue(newer);
      const value=s=>s?'<strong>'+display(s.count,"kpl")+'</strong><small>'+duration(s.duration)+(s.known<s.count?" · vajaa":"")+'</small>':'<strong>—</strong><small>Ei kirjattuja suorituksia</small>';
      html+='<div class="comparison-metric"><h4>'+escapeHtml(name)+'</h4><div class="period-pair"><div class="period-value earlier-value">'+value(o)+'</div><div class="period-value later-value">'+value(n)+'</div></div></div>';
    }
  }
  html+='</article>';
  $("reportContent").innerHTML=html;
}

/* 2.2 – long-term history. No network calls; calculations use existing local rows. */
document.querySelectorAll(".history-period").forEach(button=>button.addEventListener("click",()=>{
  historyPeriod=button.dataset.history;
  document.querySelectorAll(".history-period").forEach(b=>{b.classList.toggle("active",b===button);b.setAttribute("aria-pressed",String(b===button))});
  renderHistory();
}));
["historyMeasure","historyWide"].forEach(id=>$(id).addEventListener("change",renderHistory));
function historyLabel(key){return key.length===4?key:key.slice(5)+"/"+key.slice(0,4)}
function historyValue(f,m,avg){
  const n=avg?m.avg:m.total;
  return n===null||n===undefined?null:f.unit==="min"&&(!avg||f.v4)?n/60:n;
}
function historyUnit(f,avg){return f.unit==="min"&&(!avg||f.v4)?"h":f.unit}
function historyFormatted(f,v,avg){return v===null?"—":f.unit==="min"&&f.v4?duration(v*60):(f.unit==="MET"||f.unit==="kcal"||f.goal)?metricValue(f,v,avg):display(v,historyUnit(f,avg));}
function historyIncomplete(f,p){
  const m=p.metrics[f.key];
  return p.ongoing||(f.goal?(m.n<m.expected||!!m.estimated):f.v4?(f.classZone?m.n<m.expected:!R.v4Comparable(m)):f.avg?(m.coverageN??m.n)<m.expected||!!m.estimated:f.key==="durationMin"&&m.n<m.expected);
}
function historyMetricNote(f,p){
  const m=p.metrics[f.key];
  if(!p.hasRows)return "Ei tallennettuja tietoja";
  if(f.goal)return goalNote(m)+(p.ongoing?" · Keskeneräinen":"");
  if(f.v4)return v4Note(m,f.classZone)+(p.ongoing?" · Keskeneräinen":"");
  if(f.avg)return (m.coverageN??m.n)+"/"+m.expected+" päivää"+(m.correctedMonths?" · Flow-summa "+m.correctedMonths+" kk":"")+(m.estimated?" · "+m.estimated+" arviota":"")+(p.ongoing?" · Keskeneräinen":"");
  if(f.key==="count")return "Kirjatut suoritukset · kattavuus tuntematon"+(p.ongoing?" · Keskeneräinen":"");
  return m.n+"/"+m.expected+" harjoituksesta kesto tiedossa"+(p.ongoing?" · Keskeneräinen":"");
}
function historyChart(f,periods,avg,wide){
  const unit=historyUnit(f,avg),values=periods.map(p=>historyValue(f,p.metrics[f.key],avg));
  const known=values.filter(v=>v!==null);
  if(!known.length)return '<p class="muted chart-empty">Ei mittaustietoja.</p>';
  const maxValue=Math.max(f.goal?125:1,...known);
  // Round the vertical scale upward to a readable number.
  const scale=Math.pow(10,Math.floor(Math.log10(maxValue)));
  const max=f.key==="count"||f.unit==="kcal"?Math.max(4,Math.ceil((f.unit==="kcal"?Math.ceil(maxValue/scale*2)/2*scale:maxValue)/4)*4):Math.ceil(maxValue/scale*2)/2*scale;
  const W=wide?Math.max(440,periods.length*42+76):440,H=218,L=73,RR=14,T=16,B=43,pw=W-L-RR,ph=H-T-B;
  const dx=pw/Math.max(1,periods.length),x=i=>L+dx*(i+.5),y=v=>T+ph*(1-v/max);
  const grid=[0,.25,.5,.75,1].map(t=>'<line x1="'+L+'" y1="'+y(max*t)+'" x2="'+(W-RR)+'" y2="'+y(max*t)+'" stroke="#e4eaf0"/><text x="'+(L-6)+'" y="'+(y(max*t)+4)+'" text-anchor="end">'+escapeHtml(display(max*t))+'</text>').join("");
  const primary="#168d75";
  const amber="#ac6b16";let shapes=f.goal?'<line x1="'+L+'" y1="'+y(100)+'" x2="'+(W-RR)+'" y2="'+y(100)+'" stroke="#617586" stroke-dasharray="5 4"/><text x="'+(W-RR-4)+'" y="'+(y(100)-4)+'" text-anchor="end">100 %</text>':"",last=null;
  periods.forEach((p,i)=>{
    const v=values[i],xx=x(i),incomplete=historyIncomplete(f,p),color=incomplete?amber:primary;
    if(v===null){last=null;return;}
    const caption=escapeHtml(periodLabel(p.key)+": "+historyFormatted(f,v,avg)+" · "+historyMetricNote(f,p));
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
  const legend='<div class="comparison-legend"><span><i class="compare-dot" style="background:'+primary+'"></i>'+(f.v4?"Laskettu mittauksista":"Tallennettu arvo")+'</span><span><i class="compare-dot history-partial-dot"></i>Vajaa, arvio tai kesken</span></div>';
  const table='<details><summary>Näytä kuvaajan kaikki arvot</summary><div class="report-table"><table><thead><tr><th>Ajanjakso</th><th>Arvo ('+(f.v4&&f.unit==="min"?"h ja min":unit)+')</th><th>Tietojen kattavuus</th></tr></thead><tbody>'+periods.map((p,i)=>'<tr><th>'+escapeHtml(periodLabel(p.key))+(p.ongoing?'<small>Keskeneräinen</small>':'')+'</th><td>'+historyFormatted(f,values[i],avg)+'</td><td>'+escapeHtml(historyMetricNote(f,p))+'</td></tr>').join("")+'</tbody></table></div></details>';
  return legend+'<div class="history-chart-scroll"><svg class="report-chart history-chart" '+(wide?'style="width:'+W+'px;max-width:none"':'')+' viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(f.label+' '+unit+' – kaikki '+(monthly?"kuukaudet":"vuodet"))+'">'+grid+shapes+labels+'</svg></div>'+table;
}
function renderHistory(){
  const avg=$("historyMeasure").value==="avg",wide=$("historyWide").checked;
  // Development is always based on the user's own imported records.
  const h=R.historySeries(historyPeriod,localDaily,localWorkouts,R.localToday(),localCorrections),monthly=historyPeriod==="month";
  if(!h.periods.length){$("historyContent").innerHTML='<article class="card"><h3>Ei vielä omia tietoja</h3><p class="muted">Tuo Polar-tiedot Omat tiedot -välilehdeltä.</p></article>';return}
  const periods=[...h.periods].reverse();
  const fields=["count","durationMin","steps"].map(key=>R.fields.find(f=>f.key===key)).concat(R.visibleV4Fields(periods.map(p=>p.metrics)));
  let html='<p class="muted history-chart-intro">Vajaat tiedot, arviot ja keskeneräiset jaksot on merkitty oranssilla. Aukko tarkoittaa puuttuvaa tietoa.</p>';
  for(const f of fields){
    const showAvg=f.averageOnly||avg&&f.avg;
    const label=f.label+(showAvg&&!f.averageOnly?" / päivä":"")+(monthly?" – kuukausittain":" – vuosittain");
    const help=f.goal?"Päiväprosenttien keskiarvo · 100 % tavoite · MET-arvio kalibroitu kertoimella "+V4.GOAL_FACTOR.toLocaleString("fi-FI",{maximumFractionDigits:4}):f.classZone?(showAvg?"Päiväkeskiarvo kirjatuista päivistä":"Kirjattu aktiivisuus; huomioi kattavuuserot"):f.averageOnly?"Mitattujen minuuttien painotettu keskiarvo":f.v4?(showAvg?"Päiväkeskiarvo mitatulta ajalta":"Arvio mitatulta ajalta"):showAvg?"Keskiarvo saatavilla olevista päivistä":f.key==="count"?"Kirjatut harjoitukset":f.key==="durationMin"?"Tallennettujen kestojen summa":"Tallennettujen arvojen summa";
    html+='<article class="card"><h3>'+escapeHtml(label)+'</h3><p class="muted">'+help+' · '+historyUnit(f,showAvg)+' · Aukko = ei tietoa</p>'+historyChart(f,periods,showAvg,wide)+'</article>';
  }
  $("historyContent").innerHTML=html;
  // Left edge is newest, including the first time a wide chart is shown.
  document.querySelectorAll(".history-chart-scroll").forEach(el=>{el.scrollLeft=0});

}

function renderCoverage(){
  const c=R.monthlyCoverage(localDaily,localWorkouts);
  if(!c.months.length){$("coverageContent").innerHTML='<p class="muted">Ei vielä omia tietoja.</p>';return;}
  const rows=c.months.map(m=>'<tr><th scope="row">'+escapeHtml(periodLabel(m.key))+'</th><td>'+m.measured+' / '+m.expected+(m.estimated?'<small> · '+m.estimated+' arviota</small>':'')+'</td><td class="'+(m.missing?'coverage-gap':'coverage-ok')+'">'+m.missing+'</td></tr>').join("");
  $("coverageContent").innerHTML='<p class="fineprint">Ajanjakso: '+niceDate(c.first)+' – '+niceDate(c.last)+'. Ensimmäinen ja nykyinen kuukausi voivat olla vajaita. Tämän päivän mittaus voi vielä täydentyä.</p><div class="coverage-scroll"><table class="coverage-table"><thead><tr><th scope="col">Kuukausi</th><th scope="col">Tallennetut / päivät</th><th scope="col">Puuttuu</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="fineprint">Puuttuva tarkoittaa, ettei päivittäistä askelmäärää ole tallennettu. Flow-kuukausisumma ei täytä yksittäisiä päiviä. Puuttuvien harjoitusten määrää ei voi päätellä.</p>';
}

function renderV4Coverage(){
  const months=V4.coverage(localDaily),el=$("v4Coverage");
  if(!months.length){el.innerHTML='<p class="muted">Ei tallennettuja V4-päiväyhteenvetoja.</p>';return}
  const rows=months.map(m=>{
    const expected=R.days(R.range("month",m.key,R.localToday()).start,R.range("month",m.key,R.localToday()).end).length;
    return '<tr><th scope="row">'+escapeHtml(periodLabel(m.key))+'</th><td>'+m.steps+'/'+expected+'</td><td>'+m.met+'/'+expected+'<small>'+duration(m.metMinutes)+'</small></td><td>'+m.classes+'/'+expected+'<small>'+duration(m.classMinutes)+'</small></td><td>'+m.goal+'/'+expected+'<small>Tavoite '+m.goalTargets+'/'+expected+'</small></td></tr>';
  }).join("");
  el.innerHTML='<div class="coverage-scroll"><table class="coverage-table"><thead><tr><th>Kuukausi</th><th>V4 askelpäivät</th><th>V4 MET-päivät</th><th>Polar-luokat</th><th>Tavoiteprosentti</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="fineprint">Vain V4-sarjoista lasketut päivät. Mittauspäivä voi olla vajaa.</p>';
}
function showV4ImportResult(parsedFiles,status){
  const el=$("v4ImportResult");
  const lines=parsedFiles.map(p=>{
    const s=p.stats,t=p.training;
    const training=t?"\nHarjoitushaku: "+(t.status==="ok"?"valmis":t.status==="partial"?"osittainen":"epäonnistui")+" · "+t.rows.length+" harjoitusta · sykealueajat "+t.rows.filter(w=>w.hrZones).length+" harjoituksessa"+(t.catalogStatus?"\nPolarin lajiluettelo: "+(t.catalogStatus==="ok"?t.catalog.entries.length+" lajia":t.catalogError||"Haku epäonnistui"):"")+(t.error?"\n"+t.error:"")+(t.invalid?"\nVirheelliset tai ristiriitaiset harjoitukset: "+t.invalid:"")+(t.failedDays.length?"\nSykealueiden tarkennusvirheet: "+t.failedDays.map(d=>d.date+": "+d.error).join("; "):"")+(t.skippedDays.length?"\nSykealueiden tarkennus jäi hakematta "+t.skippedDays.length+" päivältä: "+t.skippedDays.join(", "):""):"";
    return p.month+" · tiedostopäivät "+s.days+(p.requested?"/"+p.requested:"")+
      "\nAskelpäivät: tiedostossa "+s.rawSteps+", laskettavissa "+s.steps+
      "\nMET-päivät: tiedostossa "+s.rawMet+", laskettavissa "+s.met+
      "\nMET-mittausväli (ms): "+(s.intervals.join(", ")||"ei tietoa")+
      "\nMET-mittausaika: "+duration(s.metMinutes)+
      "\nMET-sarjaa ilman käyttökelpoisia mittauksia: "+s.metUnusableDays+" pv (vain nollia tai puuttuvia "+s.metNonpositiveDays+" pv)"+
      "\nAktiivisuusluokat: "+s.rawClasses+" pv tiedostossa, laskettavissa "+s.classes+" pv · "+duration(s.classMinutes)+"\nPäivätavoitteita "+s.goalTargets+" pv · tavoiteprosentti "+s.goal+" pv"+ "\nIlman mittauksia: "+p.empty+" pv · hakuvirheitä: "+p.errors.length+" pv"+(p.errors.length?"\n"+p.errors.map(e=>e.date+": "+e.error).join("\n"):"")+training;
  });
  el.textContent=status+(lines.length?"\n\n"+lines.join("\n\n"):"");
  el.hidden=false;
}
/* 2.3 security controller. All live user records exist only in the unlocked
   session. Persisted state is a single authenticated encrypted vault. */
const V=window.PolarVault;
const IDLE_MS=15*60*1000;
let session=null,vaultExists=false,securityReady=false,authBusy=false,mutationBusy=false,epoch=0,lastActivity=0,idleTimer=null;
let channel=null;
try{if(typeof BroadcastChannel!=="undefined"){channel=new BroadcastChannel("polar-vault-2.3");channel.onmessage=()=>{if(session||authBusy)lockVault("Tietokanta muuttui toisessa välilehdessä. Avaa sovellus uudelleen.");refreshLockState()}}}catch(_){}
const emitChanged=()=>{try{channel?.postMessage("changed")}catch(_){}};
function emptyVault(){return {daily:[],workouts:[],settings:[]}}
function lockMessage(msg=""){
  $("lockError").textContent=msg;
}
function showLock(){
  const create=!vaultExists;
  $("lockTitle").textContent=create?"Suojaa omat tietosi":"Polar Activity – lukittu";
  $("lockInfo").textContent=!securityReady?"Turvallista tallennustilaa alustetaan…":create?"Luo oma salalause (vähintään 14 merkkiä). Aiemmin tallennetut tiedot siirretään salattuun tietokantaan samalla kertaa.":"Avaa paikalliset tietosi salasanalla.";
  $("unlockForm").hidden=!securityReady;
  $("confirmPasswordRow").hidden=!create;
  $("vaultConfirm").required=create&&securityReady;
  $("unlockBtn").textContent=create?"Luo salattu tietokanta":"Avaa sovellus";
  $("unlockBtn").disabled=authBusy||!securityReady;
  $("passwordWarning").hidden=!securityReady;
  $("resetVaultBtn").hidden=!securityReady||!vaultExists;
  $("resetVaultBtn").disabled=authBusy||mutationBusy;
}
function clearImport(){
  $("importFile").value="";$("importPassword").value="";
  $("importFilename").textContent="Ei valittua tiedostoa";
  $("importPasswordRow").hidden=true;$("importBtn").disabled=true;
}
function clearRenderedData(){
  newSelections={month:null,year:null};trendSelection="12";consumerView="dashboard";technicalMode=false;
  localBody=[];bodyRange="14";bodyYear=null;bodyRefs=true;bodySelectedDate=null;
  dashDay=null; nutritionTrendRange="14";$("nutritionTrendRange").value="14";
  $("dashDayPicker").value="";$("dashDayPicker").max="";$("dashDayPicker").min="1900-01-01";$("dashDayContent").innerHTML="";$("nutritionTrendContent").innerHTML="";$("goalStatus").textContent="";for(const g of goalConfig)$(g.id).value="";
  resetWorkoutBrowser();$("workoutSportEditor").open=false;$("workoutSportEditor").hidden=true;$("workoutSportCustom").value="";$("workoutSportCustomRow").hidden=true;$("workoutSportSave").disabled=true;for(const id of ["workoutSportEdit","workoutSportFilter","workoutYearFilter","workoutMonthFilter","workoutJump","workoutBrowseContent"])$(id).innerHTML="";
  for(const id of ["workoutBrowseDate","workoutBrowseCount","workoutUnknownCount","workoutSportEditStatus"])$(id).textContent="";
  for(const id of ["bodyLatest","bodyHistory","bodyPreview","bodyTrendContent","bodyTrendYear"])$(id).innerHTML="";
  for(const id of ["bodyDate","bodyWeight","bodyWaist","bodyHeight"])$(id).value="";
  $("bodyStatus").textContent="";$("dashBodyNote").textContent="";$("bodyTrendRange").value="14";$("bodyRefs").checked=true;$("bodyTrendYearRow").hidden=true;
  for(const id of ["summaryMonthContent","summaryYearContent","trendContent","summaryMonth","summaryYear"])$(id).innerHTML="";
  for(const id of ["dashMonthLabel","dashGoal","dashSteps"])$(id).textContent="";
  $("trendRange").value="12";
  localDaily=[];localWorkouts=[];localCorrections=[];localHrLimits=null;localV4Weight=null;localV4Factor=V4.DEFAULT_FACTOR;reportSelection={};homeDay=null;navigationEpoch++;
  $("dayPicker").value="";$("dayPicker").min="";$("dayPicker").max="";$("weeklyChart").setAttribute("aria-label","");
  for(const id of ["v4Day","v4Week","weeklyChart","workoutList","reportContent","historyContent","coverageContent","v4Coverage","v4ImportResult","reportDate","compareDate"])$(id).innerHTML="";
  for(const id of ["homeDate","dayStatus","dayWorkoutNote","weekRange","weekStepsValue","weekStepsNote","weekWorkoutValue","weekWorkoutNote","weekSummaryRange","weekSummaryHeading","hrLimitsStatus","stepsValue","stepsNote","workoutValue","dbStatus","insightText","reportNotice","toast"])$(id).textContent="";
  $("toast").classList.remove("show");
  for(let i=0;i<6;i++)$("hrLimit"+i).value="";$("hrSave").disabled=true;$("hrReset").hidden=true;
  nutritionSelected=null;nutritionRefs=true;$("nutritionRefs").checked=true;
  for(const id of ["nutritionJump","nutritionBrowseContent"])$(id).innerHTML="";
  for(const id of ["nutritionBrowseDate","nutritionBrowseCount"])$(id).textContent="";
  clearNutritionImport();$("nutritionResult").textContent="";$("nutritionResult").hidden=true;$("nutritionCoverage").textContent="";
  clearImport();clearPolarImport();clearV4Import();$("v4ImportResult").textContent="";$("v4ImportResult").hidden=true;$("v4Weight").value="";$("v4Factor").value="";$("v4WeightClear").hidden=true;$("v4Day").hidden=true;$("v4Week").hidden=true;$("flowMonth").value="";$("flowSteps").value="";$("flowMonthInfo").textContent="";$("flowSave").disabled=true;$("flowRemove").hidden=true;
}
function lockVault(reason=""){
  epoch++;
  if(idleTimer!==null){clearTimeout(idleTimer);idleTimer=null}
  // Drop application references and remove sensitive rendered contents. Browser
  // JS cannot promise forensic erasure of already allocated memory.
  if(session){session.key=null;session.data=null;session.record=null;session=null}
  $("appShell").hidden=true;$("appShell").inert=true;
  clearRenderedData();
  $("vaultPassword").value="";$("vaultConfirm").value="";
  $("lockScreen").hidden=false;
  showLock();lockMessage(reason);
}
function deadlineCheck(){
  if(!session)return false;
  if(Date.now()-lastActivity>=IDLE_MS){lockVault("Sovellus lukittui käyttämättömyyden vuoksi.");return false}
  return true;
}
function scheduleIdle(){
  if(idleTimer!==null)clearTimeout(idleTimer);
  if(session)idleTimer=setTimeout(()=>{if(deadlineCheck())scheduleIdle()},Math.max(1,IDLE_MS-(Date.now()-lastActivity)));
}
function touchVault(){
  if(!deadlineCheck())return;
  lastActivity=Date.now();scheduleIdle();
}
for(const event of ["pointerdown","keydown","touchstart","scroll"]){document.addEventListener(event,touchVault,{capture:true,passive:true})}
document.addEventListener("visibilitychange",()=>{if(session){if(deadlineCheck()){scheduleIdle();renderHomeDay();renderCoverage();renderDashboard();refreshConsumer()}}});
window.addEventListener("pageshow",()=>{if(session&&deadlineCheck()){scheduleIdle();renderHomeDay();renderCoverage();renderDashboard();refreshConsumer()}});
window.addEventListener("pagehide",()=>{lockVault()});
function activateSession(opened){
  session=opened;vaultExists=true;lastActivity=Date.now();
  try{render();switchTab("dashboard")}
  catch(_){lockVault("Tietojen näyttäminen epäonnistui. Salattuja tietoja ei poistettu.");return}
  $("lockScreen").hidden=true;$("appShell").hidden=false;$("appShell").inert=false;
  $("vaultPassword").value="";$("vaultConfirm").value="";
  scheduleIdle();
}
async function refreshLockState(){
  if(!db||session||authBusy)return;
  const stamp=epoch;
  try{const row=await V.readVault(db);if(stamp===epoch&&!session){vaultExists=!!row;showLock()}}
  catch(_){if(stamp===epoch)lockMessage("Tietokannan tilan lukeminen epäonnistui. Älä poista tietoja.")}
}
async function submitUnlock(e){
  e.preventDefault();if(!securityReady||authBusy||session)return;
  const password=$("vaultPassword").value,confirmPassword=$("vaultConfirm").value,creating=!vaultExists;
  $("vaultPassword").value="";$("vaultConfirm").value="";
  if(creating&&(password!==confirmPassword||password.length<14)){lockMessage("Salasanojen on täsmättävä ja oltava vähintään 14 merkkiä.");return}
  authBusy=true;showLock();lockMessage("Avataan salattua tallennustilaa…");const stamp=epoch;
  try{
    const existing=await V.readVault(db);
    if(stamp!==epoch)return;
    if(creating!==!existing){vaultExists=!!existing;throw new Error("Tietokannan tila muuttui. Anna salasana uudelleen.")}
    let opened;
    if(existing){
      opened=await V.unlock(existing,password);
      if(stamp!==epoch)return;
      const latest=await V.readVault(db);
      if(!V.sameRecord(latest,existing))throw new Error("Tietokanta muuttui toisessa välilehdessä. Avaa uudelleen.");
    }else{
      const data=await V.readLegacy(db);
      if(stamp!==epoch)return;
      opened=await V.create(data,password);
      if(stamp!==epoch)return;
      // Verify the exact encrypted payload with the chosen password before the
      // transaction clears the previous plaintext rows.
      const verified=await V.unlock(opened.record,password);
      if(JSON.stringify(verified.data)!==JSON.stringify(data))throw new Error("Siirron varmistus epäonnistui. Vanhat tiedot säilyvät.");
      if(stamp!==epoch)return;
      await V.commit(db,null,opened.record,true);
      vaultExists=true;emitChanged();
    }
    if(stamp!==epoch){await refreshLockState();return}
    lockMessage("");activateSession(opened);
    if(session===opened)await repairStoredSports(true);
  }catch(err){
    if(stamp===epoch&&!session){lockMessage(err?.message||"Salatun tietokannan avaus epäonnistui.")}
  }finally{authBusy=false;if(!session){showLock();refreshLockState()}}
}
$("unlockForm").addEventListener("submit",submitUnlock);
$("lockBtn").addEventListener("click",()=>lockVault("Sovellus lukittu."));
$("lockDataBtn").addEventListener("click",()=>lockVault("Sovellus lukittu."));
$("resetVaultBtn").addEventListener("click",async()=>{
  if(!securityReady||authBusy||session||!vaultExists)return;
  if(!confirm("Unohtunutta salasanaa ei voi palauttaa. Salatun tietokannan poistaminen hävittää paikalliset tietosi pysyvästi, ellei sinulla ole avattavaa varmuuskopiota. Haluatko varmasti jatkaa?"))return;
  if(prompt("Vahvista kirjoittamalla POISTA.")!=="POISTA")return;
  authBusy=true;showLock();const stamp=epoch;
  try{
    const row=await V.readVault(db);
    if(stamp!==epoch)return;
    await V.commit(db,row,null,true);vaultExists=false;emitChanged();
    lockVault("Lukittu tietokanta poistettu. Luo uusi salasana; voit sen jälkeen tuoda avattavan varmuuskopion.");
  }catch(err){lockMessage(err?.message||"Poisto epäonnistui.")}
  finally{authBusy=false;showLock();refreshLockState()}
});
async function saveData(next,current){
  if(session!==current||!deadlineCheck())throw new Error("Sovellus on lukittu. Avaa ja yritä uudelleen.");
  const old=current.record,key=current.key;
  const record=await V.seal(next,key,old,old.revision+1);
  if(session!==current||!deadlineCheck())throw new Error("Sovellus lukittui. Muutoksia ei tallennettu.");
  try{await V.commit(db,old,record)}catch(err){if(session===current)lockVault(err.message);throw err}
  emitChanged();
  if(session===current){current.record=record;current.data=next;render();touchVault();return true}
  return false;
}
function clearV4Import(){
  $("v4TransferPassword").value="";$("v4Files").value="";$("v4FileInfo").textContent="Ei valittuja tiedostoja";$("v4Import").disabled=true;
}
$("v4Files").addEventListener("change",()=>{
  if(!deadlineCheck()){clearV4Import();return}
  const files=Array.from($("v4Files").files||[]);
  $("v4ImportResult").hidden=true;$("v4ImportResult").textContent="";
  $("v4FileInfo").textContent=files.length?files.length+" tiedostoa valittu":"Ei valittuja tiedostoja";
  $("v4Import").disabled=!files.length||mutationBusy;
});
$("v4Import").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,files=Array.from($("v4Files").files||[]),transferPassword=$("v4TransferPassword").value;
  $("v4TransferPassword").value="";
  if(!files.length)return;
  mutationBusy=true;$("v4Import").disabled=true;
  const parsedFiles=[];
  try{
    if(files.length>120)throw Error("Valitse enintään 120 V4-tiedostoa kerralla.");
    const rows=[],workoutRows=[];
    for(let i=0;i<files.length;i++){
      if(session!==current||!deadlineCheck())return;
      if(files[i].size>20*1024*1024)throw Error("V4-tiedoston koko ylittää 20 MiB.");
      $("v4FileInfo").textContent="Luetaan "+(i+1)+"/"+files.length;
      let raw=JSON.parse(await files[i].text());
      if(raw?.format===N.FORMAT)raw=await N.decrypt(raw,transferPassword,"v4");
      if(session!==current||!deadlineCheck())return;
      const parsed=V4.parse(raw,R.localToday());
      parsed.training=P.parseV4Training(raw,parsed.requestedDates);
      parsedFiles.push(parsed);rows.push(...parsed.rows);if(parsed.training)workoutRows.push(...parsed.training.rows);
      await new Promise(resolve=>setTimeout(resolve,0));
    }
    if(session!==current||!deadlineCheck())return;
    const catalogs=parsedFiles.map(p=>p.training?.catalog).filter(Boolean);
    if(!rows.length&&!workoutRows.length&&!catalogs.length){showV4ImportResult(parsedFiles,"V4-tarkistus 2.16.2: ei tallennettavia mittauksia.");return}
    const base=polarMergeBase(current.data),merged=V4.merge(base,rows),training=P.mergeV4Training(merged.data,workoutRows,catalogs);
    const counts="Uusia päiviä: "+merged.added+" · päivitettyjä: "+merged.changed+" · ennallaan: "+merged.unchanged+(merged.refreshed?" (hakuaika päivitetään "+merged.refreshed+" päivälle)":"")+(parsedFiles.some(p=>p.training)?"\nUusia harjoituksia: "+training.added+" · päivitettyjä: "+training.changed+" · ennallaan: "+training.unchanged+(training.refreshed?" (hakuaika päivitetään "+training.refreshed+" harjoitukselle)":""):"")+(training.repaired?"\nKorjattuja vanhempia lajitietoja: "+training.repaired:"")+(training.catalogChanged?"\nLajiluettelo päivitetty.":"");
    if(!merged.updated&&!training.updated){showV4ImportResult(parsedFiles,counts+"\nTunnistetut tiedot jo tallessa.");return}
    const days=new Set(rows.map(r=>r.date)).size,met=new Set(rows.filter(r=>r.v4.metMinutes!==undefined).map(r=>r.date)).size;
    showV4ImportResult(parsedFiles,counts+"\nOdottaa tallennuksen vahvistusta.");
    if(!confirm("V4: "+days+" tunnistettua päivää, MET-dataa "+met+" päivältä. "+counts+". Puuttuvia tai kattavampia vanhoja mittauksia ei poisteta. Tallennetaanko salattuna?")){showV4ImportResult(parsedFiles,"Tallennus peruttu. "+counts);return}
    if(session!==current||!deadlineCheck())return;
    if(await saveData(training.data,current)){showV4ImportResult(parsedFiles,"V4-tuonti valmis. "+counts+"\nTiedot tallennettu salattuna.");toast("V4-tiedot tallennettu salattuna.")}
    else if(session===current)showV4ImportResult(parsedFiles,"Tallennus epäonnistui. Yritä uudelleen.");
  }catch(err){if(session===current)showV4ImportResult(parsedFiles,"V4-tarkistus 2.16.2: tuonti epäonnistui: "+(err?.message||"Tiedostomuoto ei kelpaa."))}
  finally{mutationBusy=false;clearV4Import()}
});
function clearNutritionImport(){
  $("nutritionFile").value="";$("nutritionPassword").value="";$("nutritionLegacyPassword").hidden=true;$("nutritionFileInfo").textContent="Ei valittua tiedostoa";$("nutritionImport").disabled=true;
}
function renderNutritionCoverage(){
  const rows=N.records(session?.data.settings||[]),fields=Object.keys(N.FIELDS);
  const present=fields.filter(k=>rows.some(r=>r.nutrients[k]));
  const labels=present.map(k=>(N.LABELS[k]||k)+": "+rows.filter(r=>r.nutrients[k]).length+" pv");
  $("nutritionCoverage").textContent=rows.length?rows.length+" tallennettua päivää · "+niceDate(rows[0].date)+" – "+niceDate(rows.at(-1).date)+"\n"+labels.join(" · "):"Ei tallennettuja ravitsemustietoja.";
}
function nutritionResult(message){$("nutritionResult").hidden=false;$("nutritionResult").textContent=message;}
$("nutritionFile").addEventListener("change",()=>{
  if(!deadlineCheck()){clearNutritionImport();return;}
  const f=$("nutritionFile").files?.[0],legacy=!!f&&/\.(?:polarnutrition|json)$/i.test(f.name);
  $("nutritionLegacyPassword").hidden=!legacy;$("nutritionPassword").value="";
  $("nutritionFileInfo").textContent=f?(legacy?"Salattu siirtotiedosto valittu":"CSV-tiedosto valittu"):"Ei valittua tiedostoa";
  $("nutritionImport").disabled=!f||mutationBusy;
  $("nutritionResult").hidden=true;$("nutritionResult").textContent="";
});
$("nutritionImport").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,f=$("nutritionFile").files?.[0],password=$("nutritionPassword").value;
  if(!f)return;
  $("nutritionPassword").value="";mutationBusy=true;$("nutritionImport").disabled=true;
  try{
    if(f.size>N.MAX_FILE)throw Error("Ravitsemustiedoston koko ylittää 1 MiB.");
    nutritionResult("Tarkistetaan ravitsemustiedostoa…");
    const text=await f.text();
    if(session!==current||!deadlineCheck())return;
    const legacy=/^\s*\{/.test(text),parsed=legacy?N.parse(await N.decrypt(JSON.parse(text),password)):N.parseCSV(text,R.localToday());
    if(session!==current||!deadlineCheck())return;
    const csv=parsed.method==="fatsecret-csv",merged=N.merge(current.data,parsed.rows),s=merged.stats;
    const summary=parsed.from+" – "+parsed.to+" · "+(parsed.dayCount??parsed.rows.length)+" päiväyhteenvetoa\nUusia: "+s.added+" · päivitettyjä: "+s.changed+" · ennallaan: "+s.unchanged+" · tyhjiä: "+(s.empty+(parsed.empty||0))+" · vanhempia: "+s.older+" · ristiriitoja: "+s.conflicts;
    const lines=parsed.rows.map(r=>niceDate(r.date)+(r.date===R.localToday()?" (kuluva päivä)":"")+(r.method==="fatsecret-csv"?" · FatSecret":" · "+r.records+" tietuetta")+(Object.entries(r.nutrients).map(([k,v])=>" · "+(N.LABELS[k]||k)+": "+display(v.sum,N.FIELDS[k])+(r.method==="fatsecret-csv"?"":" ("+v.count+"/"+r.records+")")).join("")));
    const diagnostics=summary+(csv?"\nElintarvikekirjauksia: "+parsed.rows.reduce((n,r)=>n+(r.diary||[]).reduce((a,m)=>a+m.foods.length,0),0):"")+"\n"+lines.join("\n");
    nutritionResult(diagnostics);
    if(!merged.updated)return;
    const note=csv?" CSV:n muodostamisaikaa ei tunneta. Varmista, että tämä on uusin raportti. Muuttuneet päiväyhteenvedot korvaavat aiemmat arvot; puuttuvaa ravintoainetta ei täytetä vanhalla arvolla.":"";
    if(!confirm("Tallennetaanko FatSecretin ravitsemustiedot salattuun tietokantaan? "+summary+note)){nutritionResult("Tallennus peruttu.\n"+diagnostics);return;}
    if(session!==current||!deadlineCheck())return;
    if(await saveData(merged.data,current))nutritionResult("Tallennettu salattuna.\n"+diagnostics);
    else if(session===current)nutritionResult("Tallennus epäonnistui.\n"+diagnostics);

  }catch(err){if(session===current)nutritionResult("Ravitsemustuonti epäonnistui: "+(err?.message||"Virheellinen tiedosto."));}
  finally{mutationBusy=false;clearNutritionImport();}
});
async function saveV4Weight(clear=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,kg=clear?null:V4.weight(Number($("v4Weight").value));
  if(!clear&&kg===null){toast("Anna kelvollinen vertailupaino.");return}
  mutationBusy=true;
  try{
    const settings=current.data.settings.filter(x=>x.key!=="v4-weight");
    if(kg!==null)settings.push({key:"v4-weight",kg});
    if(await saveData({...current.data,settings},current))toast(clear?"Vertailupaino poistettu.":"Vertailupaino tallennettu salattuna.");
  }catch(err){if(session===current)toast(err.message)}
  finally{mutationBusy=false}
}
$("v4WeightSave").addEventListener("click",()=>saveV4Weight());
$("v4WeightClear").addEventListener("click",()=>saveV4Weight(true));
async function saveV4Factor(reset=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,k=reset?V4.DEFAULT_FACTOR:V4.factor(Number($("v4Factor").value));
  if(k===null){toast("Anna korjauskerroin väliltä 0,1–3.");return}
  mutationBusy=true;
  try{
    const settings=current.data.settings.filter(x=>x.key!=="v4-calorie-factor");
    if(!reset)settings.push({key:"v4-calorie-factor",factor:k});
    if(await saveData({...current.data,settings},current))toast("Korjauskerroin tallennettu.");
  }catch(err){if(session===current)toast(err.message)}
  finally{mutationBusy=false}
}
$("v4FactorSave").addEventListener("click",()=>saveV4Factor());
$("v4FactorReset").addEventListener("click",()=>saveV4Factor(true));
$("importFile").addEventListener("change",()=>{
  if(!session||!deadlineCheck()){clearImport();return}
  const file=$("importFile").files[0];
  $("importFilename").textContent=file?file.name:"Ei valittua tiedostoa";
  $("importPasswordRow").hidden=!file;$("importPassword").value="";
  $("importBtn").disabled=!file||mutationBusy;
});
function safeImported(data){
  if(!data||!Array.isArray(data.daily)||!Array.isArray(data.workouts))throw new Error("Tiedostomuoto ei kelpaa.");
  const daily=[],workouts=[];
  for(const d of data.daily){
    if(!d||!R.validDate(d.date))throw new Error("Tiedostossa on virheellinen päivämäärä.");
    if(isDemo(d,"daily"))continue;
    const out={date:d.date,source:"import"};
    for(const k of ["steps","activeMinutes","totalCalories","calories"])if(valid(d[k])!==null)out[k]=d[k];
    if(out.steps!==undefined&&["samples-validated","samples-month-checked","samples-estimated","v4-estimated"].includes(d.stepsMethod))out.stepsMethod=d.stepsMethod;
    const v4=V4.sanitize(d.v4);if(v4)out.v4=v4;
    daily.push(out);
  }
  for(const w of data.workouts){
    if(!w||!R.validDate(w.date)||!((typeof w.id==="string"&&w.id.trim()&&w.id.length<=512)||(typeof w.id==="number"&&Number.isFinite(w.id))))throw new Error("Tiedostossa on virheellinen harjoitustunniste tai päivämäärä.");
    if(isDemo(w,"workouts"))continue;
    const out={id:w.id,date:w.date,source:"import"};
    if(typeof w.sport==="string")out.sport=w.sport.slice(0,256);
    const manual=P.manualSportName(w);if(manual){out.sport=manual;out.sportManual=true;}
    const sportIds=P.sanitizeSportIds(w.sportIds);if(sportIds)out.sportIds=sportIds;
    // Keep supported summary metrics; never copy raw routes, GPS, exact
    // clock times, personal profiles, continuous samples or unknown fields.
    for(const k of ["durationMin","distanceKm","avgHr","maxHr"])if(valid(w[k])!==null)out[k]=w[k];
    const histogram=P.sanitizeHistogram(w.hrHistogram),zones=P.sanitizeZones(w.hrZones);
    if(histogram)out.hrHistogram=histogram;if(zones)out.hrZones=zones;
    if(P.workoutStamp(w.v4WorkoutFetchedAt))out.v4WorkoutFetchedAt=w.v4WorkoutFetchedAt;
    workouts.push(out);
  }
  const settings=R.monthlyCorrections(data.settings).map(c=>({key:"flow-month-"+c.month,steps:c.steps}));
  const limits=R.hrLimits(data.settings);if(limits)settings.push({key:"hr-zones",limits});
  const kg=V4.refWeight(data.settings);if(kg!==null)settings.push({key:"v4-weight",kg});
  const k=V4.factor((Array.isArray(data.settings)?data.settings:[]).find(x=>x?.key==="v4-calorie-factor")?.factor);if(k!==null)settings.push({key:"v4-calorie-factor",factor:k});
  settings.push(...B.records(data.settings),...N.records(data.settings));
  const catalog=P.catalogSetting(data.settings);if(catalog)settings.push(catalog);
  const goals=storedGoals(data.settings);if(goals)settings.push(goals);
  return {daily,workouts,settings};
}
function mergeImported(current,incoming){
  const daily=new Map(current.daily.map(d=>[d.date,d])),workouts=new Map(current.workouts.map(w=>[w.id,w]));
  for(const d of incoming.daily){const old=daily.get(d.date);const v4=V4.mergedSummary(old?.v4,d.v4);daily.set(d.date,v4?{...d,v4}:d);}
  for(const w of incoming.workouts){
    const old=workouts.get(w.id),oldStamp=P.workoutStamp(old?.v4WorkoutFetchedAt),stamp=P.workoutStamp(w.v4WorkoutFetchedAt);
    // Merging an older backup must not undo newer V4 exercise corrections.
    const merged=oldStamp&&(!stamp||stamp<oldStamp)?{...w,...old}:{...old,...w};
    const manual=P.manualSportName(old)||P.manualSportName(w);
    if(manual){merged.sport=manual;merged.sportManual=true;}
    else delete merged.sportManual;
    workouts.set(w.id,merged);
  }
  const currentBody=new Map(B.records(current.settings).map(r=>[r.key,r]));
  const importedSettings=(incoming.settings||[]).filter(r=>!r.key.startsWith("nutrition-")).map(r=>r.key.startsWith("body-")?{...currentBody.get(r.key),...r}:r),keys=new Set(importedSettings.map(s=>s.key));
  const settings=current.settings.filter(s=>s.key!=="app"&&s.key!=="polar-sport-catalog"&&!keys.has(s.key)).concat(importedSettings.filter(s=>s.key!=="polar-sport-catalog"));
  const catalog=P.mergeCatalog(P.catalogSetting(current.settings),P.catalogSetting(incoming.settings));if(catalog)settings.push(catalog);
  settings.push({key:"app",source:"import",lastUpdated:new Date().toISOString()});
  return N.merge({daily:[...daily.values()],workouts:[...workouts.values()].map(w=>P.repairSport(w,catalog)),settings},N.records(incoming.settings)).data;
}
$("importBtn").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,file=$("importFile").files[0],password=$("importPassword").value;
  if(!file)return;
  $("importPassword").value="";mutationBusy=true;$("importBtn").disabled=true;
  try{
    if(file.size>V.MAX_FILE)throw new Error("Tiedosto on liian suuri. Enimmäiskoko on 65 MiB.");
    let input=JSON.parse(await file.text());
    if(session!==current||!deadlineCheck())return;
    if(input?.format===V.FORMAT){
      const imported=await V.unlock(input,password);input=imported.data;imported.key=null;
    }else if(!confirm("Tiedosto on vanha salaamaton JSON-varmuuskopio. Tuodaanko se salattuun tietokantaan? Alkuperäinen tiedosto pysyy salaamattomana."))return;
    if(session!==current||!deadlineCheck())return;
    const incoming=safeImported(input);
    if(!incoming.daily.length&&!incoming.workouts.length&&!incoming.settings.length){toast("Tiedosto ei sisällä tuettavia omia tietoja.");return}
    if(!confirm("Tuodaanko "+incoming.daily.length+" päivätietuetta ja "+incoming.workouts.length+" harjoitusta ja "+incoming.settings.length+" asetusta? Samannimiset päivät, harjoitustunnisteet tai asetukset päivittyvät."))return;
    if(session!==current||!deadlineCheck())return;
    const next=mergeImported(current.data,incoming);
    if(await saveData(next,current))toast("Tiedot tuotu salattuun puhelimen tietokantaan.");
  }catch(err){if(session===current)toast("Tuonti epäonnistui: "+(err?.message||"Tiedostomuoto ei kelpaa."))}
  finally{mutationBusy=false;clearImport()}
});
$("exportBtn").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy)return;
  const current=session;mutationBusy=true;
  try{
    const record=await V.readVault(db);
    if(session!==current||!deadlineCheck())return;
    if(!V.sameRecord(record,current.record)){lockVault("Tietokanta muuttui. Avaa uudelleen ennen varmuuskopiota.");return}
    const blob=new Blob([JSON.stringify(record)],{type:"application/json"}),url=URL.createObjectURL(blob);
    const a=document.createElement("a");a.href=url;a.download="polar-activity-"+R.localToday()+".polarbackup";document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),10000);toast("Salattu varmuuskopio ladattu. Tarvitset nykyisen salasanan sen avaamiseen.");
  }catch(err){if(session===current)toast("Varmuuskopio epäonnistui: "+err.message)}
  finally{mutationBusy=false}
});
$("clearBtn").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy)return;
  if(!confirm("Poistetaanko kaikki paikalliset harjoitus-, aktiivisuus-, ravitsemus- ja kehon mittaustiedot? Tämä ei poista salasanaa eikä Polar Flow -tietoja. Varmista, että sinulla on tarvittaessa salattu varmuuskopio."))return;
  const current=session;if(!current||!deadlineCheck())return;
  mutationBusy=true;
  try{if(await saveData(emptyVault(),current))toast("Paikalliset tiedot tyhjennetty. Salasanasi säilyy.")}
  catch(err){if(session===current)toast(err.message)}
  finally{mutationBusy=false}
});
/* 2.4 archive scan + confirmation. Preview remains in RAM until save. */
const P=window.PolarHistoryImport;
let polarPreview=null,polarTask=null;
const defaultPolarYear=R.localToday().slice(0,4);
$("polarYear").innerHTML=Array.from({length:Math.max(1,Number(defaultPolarYear)-1979)},(_,i)=>'<option value="'+(Number(defaultPolarYear)-i)+'">'+(Number(defaultPolarYear)-i)+'</option>').join("")+'<option value="">Kaikki vuodet</option>';
$("polarYear").value=defaultPolarYear;
function flowMonthValid(month){
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month)&&month>="1980-01"&&month<R.localToday().slice(0,7);
}
function flowInput(){
  const raw=$("flowSteps").value.replace(/\s/g,"");
  const n=Number(raw);
  return /^\d+$/.test(raw)&&Number.isSafeInteger(n)&&n>=0&&n<=7750000?n:null;
}
function renderFlowMonth(reset=false){
  if(!session)return;
  const max=R.previousKey("month",R.localToday().slice(0,7));
  $("flowMonth").max=max;
  if(!flowMonthValid($("flowMonth").value)){$("flowMonth").value=max;reset=true}
  const month=$("flowMonth").value,stored=localCorrections.find(c=>c.month===month);
  if(reset)$("flowSteps").value=stored?String(stored.steps):"";
  const r=R.range("month",month,R.localToday()),m=R.summarize(localDaily,[],r.start,r.end).metrics.steps;
  $("flowMonthInfo").textContent="Päivistä laskettu summa: "+display(m.total,"askelta")+(m.estimated?" · "+m.estimated+" arviota":"")+(stored?" · tallennettu Flow-summa: "+display(stored.steps,"askelta"):"");
  $("flowSave").disabled=!flowMonthValid(month)||flowInput()===null||mutationBusy;
  $("flowRemove").hidden=!stored;$("flowRemove").disabled=mutationBusy;
}
$("flowMonth").addEventListener("change",()=>{if(deadlineCheck())renderFlowMonth(true)});
$("flowSteps").addEventListener("input",()=>{if(deadlineCheck())renderFlowMonth()});
async function saveFlowMonth(remove=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,month=$("flowMonth").value,value=flowInput();
  if(!flowMonthValid(month)||(!remove&&value===null))return;
  if(remove&&!confirm("Poistetaanko "+periodLabel(month)+" kuukausikorjaus? Päiväarvot säilyvät."))return;
  if(session!==current||!deadlineCheck())return;
  mutationBusy=true;renderFlowMonth();
  try{
    const key="flow-month-"+month,settings=current.data.settings.filter(s=>s.key!==key);
    if(!remove)settings.push({key,steps:value});
    if(await saveData({...current.data,settings},current)){
      if(polarPreview)clearPolarImport(true);
      renderFlowMonth(true);toast(remove?"Kuukausikorjaus poistettu.":"Kuukausisumma tallennettu.");
    }
  }catch(err){if(session===current)toast("Tallennus epäonnistui: "+(err?.message||"Tuntematon virhe."))}
  finally{mutationBusy=false;if(session===current)renderFlowMonth()}
}
$("flowSave").addEventListener("click",()=>saveFlowMonth());
$("flowRemove").addEventListener("click",()=>saveFlowMonth(true));
function activityWithEstimates(result,current){
  const stored=new Set(current.daily.filter(r=>valid(r.steps)!==null).map(r=>r.date));
  const candidates=(result.sumProposals||[]).filter(r=>!stored.has(r.date)&&r.date<=R.localToday());
  return {...result,daily:[...result.daily,...candidates],sumProposals:[]};
}
function clearPolarImport(keepFiles=false){
  if(polarTask)polarTask.cancelled=true;
  polarPreview=null;
  if(!keepFiles){$("polarFiles").value="";$("polarFileInfo").textContent="Ei valittua tiedostoa"}
  $("polarFiles").disabled=false;$("polarDiagMonth").disabled=false;$("polarYear").disabled=false;
  $("polarProgress").hidden=true;$("polarProgressText").textContent="";
  $("polarPreview").hidden=true;$("polarPreview").textContent="";$("polarCopyDiagnosis").hidden=true;
  $("polarSave").hidden=true;$("polarSave").disabled=true;
  const ready=keepFiles&&!!$("polarFiles").files?.length;
  $("polarScan").disabled=!ready;$("polarCheckActivity").disabled=!ready;$("polarDiagnose").disabled=!ready;$("polarRepairSports").disabled=!ready;$("polarCancel").hidden=true;
}
function polarMergeBase(data){return {...data,daily:data.daily.filter(x=>!isDemo(x,"daily")),workouts:data.workouts.filter(x=>!isDemo(x,"workouts"))}}
function activityAudit(result,current,merged,month){
  const stored=new Set(current.daily.filter(r=>valid(r.steps)!==null&&!isDemo(r,"daily")&&(!result.year||r.date.startsWith(result.year+"-"))).map(r=>r.date));
  const parsed=new Set(result.daily.filter(r=>valid(r.steps)!==null).map(r=>r.date));
  const dated=new Map(result.activityDates.map(r=>[r.date,r]));
  const years=new Map();
  function add(d,k){const y=d.slice(0,4);if(!years.has(y))years.set(y,{stored:0,parsed:0,new:0,unread:0,noSteps:0,unknown:0});years.get(y)[k]++}
  for(const d of stored)add(d,"stored");
  for(const d of parsed){add(d,"parsed");if(!stored.has(d))add(d,"new")}
  for(const [d,row] of dated)if(!parsed.has(d)&&!stored.has(d))add(d,row.read?"noSteps":"unread");
  // Only count date gaps between earliest and latest identifiable data.
  const all=[...new Set([...stored,...parsed,...dated.keys()])].filter(d=>R.validDate(d)&&d>="1980-01-01"&&d<=R.localToday()).sort();
  if(all.length){for(const d of R.days(all[0],all.at(-1)))if(!stored.has(d)&&!parsed.has(d)&&!dated.has(d))add(d,"unknown")}
  const n=result.stats,lines=["ASKELEIDEN TARKISTUS"+(result.year?" – "+result.year:""),...(result.year?["Paketissa "+n.archiveEntries+" tiedostoa; tässä tarkistuksessa "+n.total+" tiedostoa."]:[]),"Aktiviteettitiedostoja: "+n.activity,"Askelpäiviä paketissa: "+parsed.size,"Täydennettäviä puuttuvia askelpäiviä: "+[...parsed].filter(d=>!stored.has(d)).length,
    "", "MITTAUSSARJOJEN TARKISTUS","Vertailupäiviä, joilla valmis askelmäärä: "+(n.sampleReferences||0),"Näistä summa vastasi: "+(n.sampleSumMatches||0),"Näistä kertyvä laskuri vastasi: "+(n.sampleCumulativeMatches||0),"Tarkistetulla laskentatavalla täydennettäviä päiviä: "+result.daily.filter(r=>r.stepsMethod==="samples-validated"&&!stored.has(r.date)).length,"Mittaussarjoja ilman täsmällistä vahvistusta: "+(n.sampleUnresolved||0)];
  if(result.year){
    const r=R.range("year",result.year,R.localToday()),a=R.summarize(current.daily.filter(d=>!isDemo(d,"daily")),[],r.start,r.end).metrics.steps,b=R.summarize(merged.data.daily.filter(d=>!isDemo(d,"daily")),[],r.start,r.end).metrics.steps;
    lines.push("",result.year+" – ennen: "+display(a.total,"askelta")+" ("+a.n+"/"+a.expected+" pv)","Vuoden täydennyksen jälkeen: "+display(b.total,"askelta")+" ("+b.n+"/"+b.expected+" pv)");
  }
  if(/^\d{4}-(0[1-9]|1[0-2])$/.test(month||"")&&(!result.year||month.startsWith(result.year+"-"))){
    const r=R.range("month",month,R.localToday()),a=R.summarize(current.daily.filter(d=>!isDemo(d,"daily")),[],r.start,r.end).metrics.steps,b=R.summarize(merged.data.daily.filter(d=>!isDemo(d,"daily")),[],r.start,r.end).metrics.steps;
    lines.push("",periodLabel(month)+" – ennen: "+display(a.total,"askelta")+" ("+a.n+"/"+a.expected+" pv)","Täydennyksen jälkeen: "+display(b.total,"askelta")+" ("+b.n+"/"+b.expected+" pv)","Voit halutessasi korjata kuukausisumman Polar Flow'n verkkopalvelun mukaan.");
  }
  const estimated=result.daily.filter(r=>R.estimatedStep(r)&&!stored.has(r.date)).length;
  if(estimated)lines.push("", "Uusia laskennallisia askelpäiviä (arvioita): "+estimated,"Arviot lasketaan paketissa olevista mittaussarjoista. Ne eivät välttämättä vastaa Polar Flow'n lukua.");
  for(const [y,v] of [...years].sort((a,b)=>a[0].localeCompare(b[0]))){
    lines.push("",y+" — tallessa "+v.stored+" pv · paketissa "+v.parsed+" pv · uusia "+v.new+" pv");
    if(v.noSteps)lines.push("Tiedostopäiviä ilman tunnistettua askelmäärää: "+v.noSteps);
    if(v.unread)lines.push("Tiedostopäiviä, joita ei saatu luettua: "+v.unread);
    if(v.unknown)lines.push("Päiviä ilman tunnistettua tietuetta tai tiedostopäivää: "+v.unknown);
  }
  const examples=[...dated.values()].filter(r=>!stored.has(r.date)&&!parsed.has(r.date)).slice(0,12);
  if(examples.length)lines.push("","Esimerkkejä puuttuvista päivistä: "+examples.map(r=>r.date+(r.read?" (ei tunnistettua askelmäärää)":" (lukuvirhe)")).join(", "));
  if(result.stats.errors)lines.push("Lukuvirheitä yhteensä: "+result.stats.errors);
  lines.push("","Tarkistus ei muuta tietoja. Vain löydetyt puuttuvat askeleet täydennetään tallennettaessa.");
  return lines.join("\n");
}
function polarSummary(result,stats){
  const n=result.stats;
  const lines=result.repairSportsOnly?[
    "Tunnistettuja harjoituksia: "+result.workouts.length,
    "Täydennettäviä lajeja: "+stats.sportUpdated,
    "Täydennettäviä lajitunnisteita: "+(stats.sportIdsUpdated||0),
    "Harjoituksia, joihin löydettiin uusia syketietoja: "+stats.hrUpdated,
    "Harjoituksia, joissa Polarin sykealueet: "+result.workouts.filter(w=>w.hrZones).length,
    "Harjoituksia, joissa omille rajoille laskettavat sykemittaukset: "+result.workouts.filter(w=>w.hrHistogram).length,
    ...(stats.unmatchedWorkouts?["Ei vastaavaa aiempaa harjoitusta: "+stats.unmatchedWorkouts]:[]),
    "Aiemmat harjoitustiedot säilyvät."
  ]:[
    "Uusia päiviä: "+stats.newDays,
    "Askelmittauksia täydennetään: "+stats.filled.steps,
    "Uusia harjoituksia: "+stats.newWorkouts,
    "Täydennettäviä lajeja: "+stats.sportUpdated,
    "Täydennettäviä lajitunnisteita: "+(stats.sportIdsUpdated||0),
    ...((n.sampleDerived||0)?["Mittaussarjasta lasketut askelpäivät: "+n.sampleDerived]:[]),
    ...(n.missingDuration?["Harjoituksia ilman kestoa: "+n.missingDuration]:[]),
    ...(n.unsupported?["Tunnistamattomia tiedostoja: "+n.unsupported]:[]),
    ...((n.conflicts+stats.conflicts)?["Ristiriitaisia arvoja (aiempi säilyy): "+(n.conflicts+stats.conflicts)]:[]),
    "Aiemmat tietueet säilyvät. Jos tunniste muuttuu, sama harjoitus voi tulla uudelleen."
  ];
  if(result.year)lines.unshift("Tarkistettu vuosi: "+result.year,"Tarkistettuja tiedostoja: "+n.total+" / "+n.archiveEntries);
  if(n.errors)lines.push("Lukuvirheitä tai liian suuria tiedostoja: "+n.errors);
  return lines.join("\n");
}
$("polarFiles").addEventListener("change",()=>{
  if(!deadlineCheck()||mutationBusy){clearPolarImport();return}
  polarPreview=null;$("polarPreview").hidden=true;$("polarPreview").textContent="";$("polarCopyDiagnosis").hidden=true;
  $("polarSave").hidden=true;$("polarSave").disabled=true;$("polarProgress").hidden=true;$("polarProgressText").textContent="";
  const files=Array.from($("polarFiles").files||[]);
  const mb=files.reduce((sum,f)=>sum+f.size,0)/1e6;
  $("polarFileInfo").textContent=files.length?files.length+" tiedostoa · "+Math.round(mb*10)/10+" Mt":"Ei valittua tiedostoa";
  $("polarScan").disabled=!files.length;$("polarCheckActivity").disabled=!files.length;$("polarDiagnose").disabled=!files.length;$("polarRepairSports").disabled=!files.length;
});
$("polarYear").addEventListener("change",()=>{
  if(!deadlineCheck()||mutationBusy)return;
  clearPolarImport(true);
});
$("polarCancel").addEventListener("click",()=>{if(polarTask)polarTask.cancelled=true;$("polarProgressText").textContent="Keskeytetään…"});
function diagnosisText(r){
  const t=r.totals,lines=["RAKENNETARKISTUS "+r.month+" (2.6.3)","Tallennettuja askelpäiviä: "+r.stored+" / "+r.dayCount,"ZIP-tiedostoja: "+t.archiveEntries,"Aktiviteettiehdokkaita: "+t.activityCandidates,"Luettuja kohdetiedostoja: "+t.read,"Lukuvirheitä: "+t.errors,"Päivämäärä tiedostonimessä: "+r.filenameDays+" päivältä","Luettu tietue: "+r.readDays+" päivältä","Tunnistetut askelmäärät: "+r.parsedDays+" päivältä","","PUUTTUVAT PÄIVÄT","Luettu tiedosto: "+r.missingRead,"Askelmäärä tunnistettu: "+r.missingParsed,"Vain lukuvirhe: "+r.missingError,"Ei tunnistettua tiedostopäivää: "+r.missingUnknown,"Päiväämättömiä ehdokkaita: "+t.undatedCandidates,"Luettuja ehdokkaita ilman kohdekuukauden päivää: "+t.undatedRead];
  for(const [key,title] of [["missing","PUUTTUVAT PÄIVÄT"],["stored","TALLENNETUT PÄIVÄT"],["undated","PÄIVÄÄMÄTTÖMÄT TIEDOSTOT"]]){
    lines.push("",title+" – rakenne","Ylätason kentät: "+(r.roots[key].map(([p,n])=>p+" ("+n+")").join(", ")||"Ei tunnistettuja kenttiä"),"Askelkentät:");
    for(const [p,n] of r.shapes[key])lines.push(p+" ("+n+" tiedostoa)");
    if(!r.shapes[key].length)lines.push("Ei havaittu askelkenttiä tarkistetussa rakenteessa.");
  }
  if(t.shapeTruncated)lines.push("Rakennenäytteen otanta rajattu "+t.shapeTruncated+" tiedostossa.");
  lines.push("Muiden kuukausien päivämäärällä nimetyt tiedostot ohitettu: "+t.otherMonth,"Ei henkilötunnisteita, askelarvoja, tiedostonimiä tai raakadataa.");
  return lines.join("\n");
}
async function scanPolar(repairSportsOnly=false,activityOnly=false,diagnostic=false){
  if(!P||!deadlineCheck()||mutationBusy)return;
  const files=Array.from($("polarFiles").files||[]);if(!files.length)return;
  const current=session,task={cancelled:false};polarTask=task;mutationBusy=true;polarPreview=null;
  const month=$("polarDiagMonth").value,year=$("polarYear").value;
  $("polarDiagMonth").disabled=true;$("polarYear").disabled=true;
  $("polarFiles").disabled=true;$("polarScan").disabled=true;$("polarCheckActivity").disabled=true;$("polarDiagnose").disabled=true;$("polarRepairSports").disabled=true;$("polarCancel").hidden=false;
  $("polarPreview").hidden=true;$("polarPreview").textContent="";$("polarCopyDiagnosis").hidden=true;$("polarSave").hidden=true;$("polarSave").disabled=true;
  $("polarProgress").hidden=false;$("polarProgress").max=1;$("polarProgress").value=0;
  $("polarProgressText").textContent="Luetaan tiedostoluetteloa…";
  const alive=()=>!task.cancelled&&session===current&&deadlineCheck();
  try{
    if(diagnostic){
      const result=await P.diagnose(files,{month,storedDays:localDaily.filter(r=>valid(r.steps)!==null).map(r=>r.date),alive,progress:n=>{
        if(!alive())return;$("polarProgress").max=Math.max(1,n.total);$("polarProgress").value=n.processed;
        $("polarProgressText").textContent="Rakennetarkistus "+n.processed+" / "+n.total;
      }});
      if(!alive())return;
      $("polarPreview").textContent=diagnosisText(result);$("polarPreview").hidden=false;$("polarCopyDiagnosis").hidden=false;
      $("polarProgressText").textContent="Valmis. Kopioi tarkistustulos. Mitään ei tallennettu.";
      return;
    }
    let result=await P.scan(files,{alive,repairSportsOnly,activityOnly,year,progress:n=>{
      if(!alive())return;
      $("polarProgress").max=Math.max(1,n.total);$("polarProgress").value=n.processed;
      $("polarProgressText").textContent=(year?year+" · ":"")+"Tarkistettu "+n.processed+" / "+n.total+" tiedostoa";
    }});
    if(!alive())return;
    if(activityOnly)result=activityWithEstimates(result,current.data);
    const merged=P.previewMerge(repairSportsOnly||activityOnly?current.data:polarMergeBase(current.data),result);
    polarPreview={result,record:current.record};
    $("polarPreview").textContent=activityOnly?activityAudit(result,current.data,merged,month):polarSummary(result,merged.stats);
    $("polarPreview").hidden=false;
    if(activityOnly)$("polarCopyDiagnosis").hidden=false;
    const hasData=activityOnly?merged.stats.filled.steps>0:repairSportsOnly?(merged.stats.sportUpdated>0||merged.stats.sportIdsUpdated>0||merged.stats.hrUpdated>0):!!(result.daily.length||result.workouts.length);
    $("polarSave").hidden=!hasData;$("polarSave").disabled=!hasData;
    $("polarSave").textContent=activityOnly&&result.daily.some(R.estimatedStep)?"Täydennä tiedot ja arviot":"Täydennä tiedot";
    $("polarProgressText").textContent=hasData?"Tiedostot luettu. Tallenna löytyneet tiedot.":repairSportsOnly?"Täydennettäviä laji- tai syketietoja ei löytynyt. Mitään ei tallennettu.":activityOnly?"Ei uusia tunnistettuja askelpäiviä. Mitään ei tallennettu.":"Yhtään tuettua tietuetta ei löytynyt. Mitään ei tallennettu.";
  }catch(err){
    if(session===current)$("polarProgressText").textContent=task.cancelled?"Tarkistus keskeytetty. Mitään ei tallennettu.":"Tarkistus epäonnistui: "+(err?.message||"Tiedostoa ei voi lukea.");
  }finally{
    if(polarTask===task){polarTask=null;mutationBusy=false;
      if(session===current){$("polarFiles").disabled=false;$("polarDiagMonth").disabled=false;$("polarYear").disabled=false;$("polarScan").disabled=false;$("polarCheckActivity").disabled=false;$("polarDiagnose").disabled=false;$("polarRepairSports").disabled=false;$("polarCancel").hidden=true}
    }
  }
}
$("polarScan").addEventListener("click",()=>scanPolar(false));
$("polarRepairSports").addEventListener("click",()=>scanPolar(true));
$("polarCheckActivity").addEventListener("click",()=>scanPolar(false,true));
$("polarDiagnose").addEventListener("click",()=>scanPolar(false,false,true));
$("polarCopyDiagnosis").addEventListener("click",async()=>{if(!deadlineCheck()||$("polarCopyDiagnosis").hidden)return;try{await navigator.clipboard.writeText($("polarPreview").textContent);if(session)toast("Tarkistustulos kopioitu.")}catch(_){if(session)toast("Kopiointi ei onnistunut. Voit valita tulostekstin käsin.")}});
$("polarSave").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy||!polarPreview)return;
  const current=session,preview=polarPreview;
  if(!V.sameRecord(current.record,preview.record)){clearPolarImport();toast("Tietokanta muuttui. Tarkista paketti uudelleen.");return}
  if(!confirm(preview.result.activityOnly?(preview.result.daily.some(R.estimatedStep)?"Tallennetaanko puuttuvat askeleet, myös mittaussarjoista lasketut arviot? Aiemmat askelmäärät säilyvät.":"Täydennetäänkö puuttuvat askelmittaukset? Aiemmat askelmäärät ja harjoitukset säilyvät."):preview.result.repairSportsOnly?"Täydennetäänkö aiempien harjoitusten laji- ja syketiedot? Muut tiedot eivät muutu.":"Tallennetaanko tunnistetut Polar-yhteenvedot paikalliseen salattuun tietokantaan? Aikaisempia ristiriitaisia arvoja ei korvata."))return;
  if(session!==current||!deadlineCheck())return;
  mutationBusy=true;$("polarYear").disabled=true;$("polarFiles").disabled=true;$("polarDiagMonth").disabled=true;$("polarSave").disabled=true;$("polarScan").disabled=true;$("polarCheckActivity").disabled=true;$("polarDiagnose").disabled=true;$("polarRepairSports").disabled=true;
  try{
    const merged=P.previewMerge(preview.result.repairSportsOnly||preview.result.activityOnly?current.data:polarMergeBase(current.data),preview.result);
    if(await saveData(merged.data,current)){clearPolarImport(true);toast(preview.result.activityOnly?"Puuttuvat askelmittaukset täydennetty.":preview.result.repairSportsOnly?"Harjoitusten laji- ja syketiedot täydennetty.":"Polar-historiatiedot tallennettu salattuna.")}
  }catch(err){if(session===current)toast("Tallennus epäonnistui: "+(err?.message||"Tuntematon virhe."))}
  finally{mutationBusy=false;if(session===current&&polarPreview){$("polarYear").disabled=false;$("polarFiles").disabled=false;$("polarDiagMonth").disabled=false;$("polarSave").disabled=false;$("polarScan").disabled=false;$("polarCheckActivity").disabled=false;$("polarDiagnose").disabled=false;$("polarRepairSports").disabled=false}}
});
/* 2.8 – read-only consumer views. No new persisted data or network requests. */
const consumerColors=["#83969f","#4a91c6","#35a686","#e1a342","#da6475"];
const consumerZoneNames=["Erittäin kevyt","Kevyt","Kohtalainen","Rasittava","Erittäin rasittava"];
const whole=n=>n==null?"—":Number(n).toLocaleString("fi-FI",{maximumFractionDigits:0});
function consumerKeys(period){
  const today=R.localToday(),dates=[...localDaily,...localWorkouts,...localCorrections.map(c=>({date:c.month+"-01"})),...localBody.map(r=>({date:r.key.slice(5)}))].map(r=>r.date).filter(d=>R.validDate(d)&&d<=today).sort();
  if(!dates.length)return [];
  let k=R.keyFor(period,dates[0]),end=R.keyFor(period,today),keys=[];
  while(k<=end){keys.push(k);const [y,m=1]=k.split("-").map(Number);k=period==="year"?String(y+1):new Date(Date.UTC(y,m,1)).toISOString().slice(0,7);}
  return keys.reverse();
}
function latestConsumerKey(period){
  const today=R.localToday(),dates=[...localDaily,...localWorkouts,...localCorrections.map(c=>({date:c.month+"-01"})),...localBody.map(r=>({date:r.key.slice(5)}))].map(r=>r.date).filter(d=>R.validDate(d)&&d<=today).sort();
  return dates.length?R.keyFor(period,dates.at(-1)):null;
}
function consumerSummary(period,key){
  const r=R.range(period,key,R.localToday());
  const data=R.summarize(localDaily,localWorkouts,r.start,r.end,localCorrections);
  return {...r,key,data,ongoing:r.end===R.localToday()};
}
function renderDashboard(){
  renderDashboardDay();
  const key=latestConsumerKey("month");
  $("dashMonthLabel").textContent=key?periodLabel(key)+(R.range("month",key).end===R.localToday()?" · kesken":""):"Ei vielä tallennettuja tietoja";
  const m=key?consumerSummary("month",key).data.metrics:null;
  $("dashGoal").textContent=m?.v4Goal.avg!=null?whole(m.v4Goal.avg)+" %":"—";
  $("dashSteps").textContent=m?.steps.avg!=null?whole(m.steps.avg):"—";
  const body=B.at(localBody,R.localToday());$("dashBodyNote").textContent=body.weight?bodyFmt("weight",body.weight.value)+" · "+niceDate(body.weight.date):"Paino, pituus, vyötärö, BMI ja vyötärö-pituussuhde";
}
function consumerFormat(key,n,baseline=false){
  if(n==null)return "—";
  if(key==="v4Goal")return whole(n)+" %";
  if(key==="steps")return whole(n)+(baseline?" / pv":"");
  if(key==="v4MeanMet")return Number(n).toLocaleString("fi-FI",{minimumFractionDigits:2,maximumFractionDigits:2})+" MET";
  if(key==="count")return (baseline?display(n):whole(n))+" kpl";
  if(key==="durationMin"||key==="v4ActiveMin")return duration(n);
  return whole(n);
}
function consumerMetric(key,m){
  return key==="steps"||key==="v4Goal"||key==="v4MeanMet"?m[key].avg:m[key].total;
}
function comparisonHtml(key,selected,comparisons){
  const m=selected.data.metrics,cur=consumerMetric(key,m),canCompare=key!=="durationMin"||m.durationMin.n===m.durationMin.expected;
  const rows=comparisons.rows;
  const lastLabel=periodLabel(rows[0].key),threeLabel=rows[2].key.slice(5)+"/"+rows[2].key.slice(0,4)+"–"+rows[0].key.slice(5)+"/"+rows[0].key.slice(0,4)+" · ka.";
  function box(label,list){
    const value=R.comparisonValue(key,list),c=canCompare?R.change(cur,value):null;
    let change="—",detail="",down=false;
    if(c){
      down=c.absolute<0;
      const sign=c.absolute===0?"":down?"−":"+",abs=Math.abs(c.absolute);
      if(key==="v4Goal")change=sign+whole(abs)+" %-yks.";
      else{
        const percent=c.percent===null?null:display(Math.abs(c.percent))+" %";
        change=percent===null?"% ei laskettavissa":sign+percent;
        const unit=key==="steps"?" askelta / pv":key==="count"?" kpl":"";
        detail=sign+(key==="durationMin"?duration(abs):key==="steps"?whole(abs):display(abs))+unit;
      }
    }
    const incomplete=list.some(r=>{const x=r.data.metrics[key];return key==="v4Goal"?x.n<x.expected||x.partial>0:key==="steps"?x.coverageN<x.expected:false});
    return '<div><small>'+escapeHtml(label)+'</small><span class="reference">'+consumerFormat(key,value,true)+(list.length>1&&(key==="count"||key==="durationMin")&&value!=null?" / kk":"")+'</span><div class="summary-change'+(down?' down':'')+'">'+change+(detail?'<small>'+detail+'</small>':'')+'</div>'+(value==null?'<small>Vertailutieto puuttuu</small>':incomplete?'<small>Vajaa aineisto</small>':"")+'</div>';
  }
  return '<div class="summary-compare">'+box(lastLabel,[rows[0]])+box(threeLabel,rows)+'</div>';
}
function zoneSummary(start,end){
  const w=localWorkouts.filter(w=>w.date>=start&&w.date<=end);
  return R.zoneDistribution(w,localHrLimits,P.sanitizeHistogram,P.sanitizeZones);
}
function zoneCoverage(z){
  return z.covered+"/"+z.expected+" harjoituksesta sykealueaikaa · "+formatZoneTime(z.total)+(z.mixed?" · Eri sykerajoja tai laskentatapoja.":"")+(z.outside>0?" · Alueiden ulkopuolella "+formatZoneTime(z.outside)+" (ei mukana jakaumassa).":"");
}
function annualDetails(label,content){
  return '<details class="annual-details"><summary>'+escapeHtml(label)+'</summary>'+content+'</details>';
}
function annualNote(content){return '<p class="fineprint annual-warning">'+escapeHtml(content)+'</p>';}
function annualGoalLabel(key,goals){
  const unit=goalConfig.find(g=>g.key===key)?.unit||"";
  return '<small class="annual-target">Tavoite '+escapeHtml(display(goals[key],unit))+'</small>';
}
function annualMetric(label,value,note="",goalKey=null,rawValue=null,goals=null){
  // Annual comparisons use the same whole-number display as the metric.
  // Missing values never attain a goal. Coverage warnings remain visible.
  const goal=goalKey!==null&&goals!==null;
  const color=goal&&Number.isFinite(rawValue)&&Math.round(rawValue)>=goals[goalKey]?"#d8efdf":"";
  return '<div class="nutrition-metric annual-metric"'+(goal?' data-annual-goal="'+goalKey+'"':"")+(color?' style="background-color:'+color+'"':'')+'><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(value)+'</strong>'+(goal?annualGoalLabel(goalKey,goals):"")+(note?'<small>'+escapeHtml(note)+'</small>':"")+'</div>';
}
function annualGrid(cards){return '<div class="annual-grid">'+cards.join("")+'</div>';}
function zonePanel(z,compact=false){
  let html='<article class="card"><h3>Harjoitusten sykealueet</h3>';
  if(!z.percent)return html+(compact?annualNote("Ei tallennettua sykealueaikaa.")+annualDetails("Lisätiedot",'<p class="fineprint">'+escapeHtml(zoneCoverage(z))+' Tietoja voi täydentää Omat tiedot -näkymässä.</p>'):'<p class="muted">Ei tallennettua sykealueaikaa. Tietoja voi täydentää Omat tiedot -näkymässä.</p><p class="fineprint">'+escapeHtml(zoneCoverage(z))+'</p>')+'</article>';
  html+=(compact?"":'<p class="muted">Osuus viidelle sykealueelle kirjatusta ajasta</p>')+'<div class="summary-zone-stack" role="img" aria-label="'+escapeHtml(z.percent.map((v,i)=>"Alue "+(i+1)+": "+display(v,"%")).join(", "))+'">'+z.percent.map((v,i)=>'<span style="width:'+v+'%;background:'+consumerColors[i]+'"></span>').join("")+'</div>';
  html+=z.percent.map((v,i)=>'<div class="summary-zone-row"><span class="summary-zone-dot" style="background:'+consumerColors[i]+'"></span><span>'+(i+1)+' · '+consumerZoneNames[i]+'</span><strong>'+display(v,"%")+'</strong><span class="zone-time">'+formatZoneTime(z.seconds[i])+'</span></div>').join("");
  const coverage='<p class="fineprint">'+escapeHtml(zoneCoverage(z))+'</p>';
  const warning=compact&&(z.covered<z.expected||z.mixed||z.outside>0)?annualNote([z.covered<z.expected?"Sykealueajat "+z.covered+"/"+z.expected+" harjoituksesta.":"",z.mixed?"Eri sykerajoja tai laskentatapoja.":"",z.outside>0?"Osa ajasta sykealueiden ulkopuolella.":""].filter(Boolean).join(" ")):"";
  return html+warning+(compact?annualDetails("Lisätiedot",'<p class="fineprint">Osuus viidelle sykealueelle kirjatusta ajasta.</p>'+coverage):coverage)+'</article>';
}
function sportPanel(s,compact=false){
  const total=s.sports.reduce((n,x)=>n+x.count,0);
  const rows=list=>list.map(x=>'<div class="summary-sport"><span>'+escapeHtml(x.name)+'</span><strong>'+x.count+' kpl</strong><div class="summary-sport-track"><i style="width:'+100*x.count/total+'%"></i></div></div>').join("");
  const note='<p class="fineprint">Palkit: osuus '+total+' kirjatusta harjoituksesta.</p>';
  let content='<p class="muted">Ei kirjattuja harjoituksia.</p>';
  if(total){
    if(compact){
      const sorted=[...s.sports].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,"fi")),rest=sorted.slice(6);
      content=rows(sorted.slice(0,6))+(rest.length?'<details class="annual-details annual-more-sports"><summary><span class="annual-when-closed">Näytä '+rest.length+' muuta lajia</span><span class="annual-when-open">Piilota muut lajit</span></summary>'+rows(rest)+'</details>':"")+annualDetails("Lisätiedot",note);
    }else content=rows(s.sports)+note;
  }
  return '<article class="card"><h3>Harjoitukset lajeittain</h3>'+content+'</article>';
}
function pairHtml(labelA,valueA,labelB,valueB){
  return '<div class="summary-pair"><div><span class="summary-label">'+labelA+'</span><strong class="summary-big">'+valueA+'</strong></div><div><span class="summary-label">'+labelB+'</span><strong class="summary-big">'+valueB+'</strong></div></div>';
}
function heroHtml(value,label){return '<div class="summary-hero"><strong class="summary-big">'+value+'</strong><span class="summary-label">'+label+'</span></div>'}
function renderConsumerSummary(period){
  const id=period==="month"?"summaryMonth":"summaryYear",el=$(id),target=$(id+"Content"),keys=consumerKeys(period);
  if(!keys.length){$(id+"Older").disabled=true;$(id+"Newer").disabled=true;el.innerHTML="";el.disabled=true;target.innerHTML='<article class="card"><p class="muted">Ei vielä omia tietoja. Tuo Polar-tiedot Omat tiedot -näkymässä.</p></article>';return}
  el.disabled=false;
  const key=keys.includes(newSelections[period])?newSelections[period]:latestConsumerKey(period);
  newSelections[period]=key;const index=keys.indexOf(key);$(id+"Older").disabled=index===keys.length-1;$(id+"Newer").disabled=index<=0;el.innerHTML=keys.map(k=>'<option value="'+k+'">'+escapeHtml(periodLabel(k))+'</option>').join("");el.value=key;
  const p=consumerSummary(period,key),m=p.data.metrics,monthly=period==="month";
  const comparison=monthly?R.monthComparisons(key,localDaily,localWorkouts,localCorrections):null;
  const note='<p class="muted">'+niceDate(p.start)+' – '+niceDate(p.end)+(p.ongoing?' · Keskeneräinen jakso':'')+'</p>';
  const durationKnown=m.durationMin.n===m.durationMin.expected;
  const summaryNote='<p class="fineprint">Harjoitukset: kirjatut suoritukset · kesto tiedossa '+m.durationMin.n+'/'+m.durationMin.expected+'.'+(durationKnown?'':' Kesto on vajaa.')+'</p>';
  let html=monthly?note:p.ongoing?annualNote("Kuluva vuosi · jakso "+niceDate(p.start)+" – "+niceDate(p.end)):"";
  if(monthly){
    if(comparison.matched)html+='<p class="fineprint">Keskeneräistä kuukautta verrataan edellisten kuukausien vastaaviin kalenteripäiviin (lyhyempi kuukausi rajataan loppuunsa).</p>';
    html+='<article class="card"><h3>Aktiivisuustavoite</h3>'+heroHtml(consumerFormat("v4Goal",m.v4Goal.avg),"Päiväkeskiarvo · korjattu MET-arvio")+comparisonHtml("v4Goal",p,comparison)+'<div class="summary-subline"><span>Aktiivinen aika (MET-arvio)</span><strong>'+duration(m.v4ActiveMin.total)+'</strong></div><div class="summary-subline"><span>Keskimäärin / päivä</span><strong>'+duration(m.v4ActiveMin.avg)+'</strong></div><p class="fineprint">'+escapeHtml(goalNote(m.v4Goal))+' · Aktiivisen ajan kattavuus: '+escapeHtml(v4Note(m.v4ActiveMin))+'</p></article>';
    html+='<article class="card"><h3>Askeleet</h3>'+heroHtml(whole(m.steps.avg),"Keskimäärin / päivä")+comparisonHtml("steps",p,comparison)+'<div class="summary-subline"><span>Askeleet yhteensä</span><strong>'+whole(m.steps.total)+'</strong></div><p class="fineprint">'+m.steps.coverageN+'/'+m.steps.expected+' päivää'+(m.steps.estimated?' · '+m.steps.estimated+' arviota':'')+(m.steps.correctedMonths?' · Flow-summa':'')+'</p></article>';
    html+='<article class="card"><h3>Harjoitukset</h3>'+pairHtml("Harjoituksia",consumerFormat("count",m.count.total),"Kokonaiskesto",duration(m.durationMin.total))+'<h4 class="summary-compare-title">Harjoitusmäärän vertailu</h4>'+comparisonHtml("count",p,comparison)+'<h4 class="summary-compare-title">Harjoituskeston vertailu</h4>'+comparisonHtml("durationMin",p,comparison)+summaryNote+'</article>';
  }else{
    const active=m.v4ActiveMin,g=m.v4Goal,steps=m.steps,goals=activeGoals();
    const activeWarnings=[!R.v4Comparable(active)?"Aktiivinen aika: vajaa aineisto.":"",g.n<g.expected||g.partial?"Aktiivisuustavoite: vajaa aineisto.":""].filter(Boolean).join(" ");
    html+='<article class="card"><h3>Aktiivisuus</h3>'+annualGrid([
      annualMetric("Aktiivinen aika (MET-arvio)",duration(active.total),active.avg==null?"":duration(active.avg)+" / pv"),
      annualMetric("Aktiivisuustavoite / päivä",consumerFormat("v4Goal",g.avg),g.estimated?"Sisältää MET-arvioita":"","v4Goal",g.avg,goals)
    ])+(activeWarnings?annualNote(activeWarnings):"")+annualDetails("Lisätiedot",'<p class="fineprint">Aktiivisuustavoite: '+escapeHtml(goalNote(g))+' · tarvittaessa korjattu MET-arvio.</p><p class="fineprint">Aktiivisen ajan kattavuus: '+escapeHtml(v4Note(active))+'</p>')+'</article>';
    html+='<article class="card"><h3>Askeleet</h3>'+annualGrid([annualMetric("Yhteensä",whole(steps.total)),annualMetric("Keskimäärin / päivä",whole(steps.avg),"","steps",steps.avg,goals)])+(steps.coverageN<steps.expected?annualNote("Vajaa aineisto: "+steps.coverageN+"/"+steps.expected+" päivää."):"")+annualDetails("Lisätiedot",'<p class="fineprint">'+steps.coverageN+'/'+steps.expected+' päivää'+(steps.estimated?' · '+steps.estimated+' arviota':'')+(steps.correctedMonths?' · Flow-summa '+steps.correctedMonths+' kk':'')+'</p>')+'</article>';
    html+='<article class="card"><h3>Harjoitukset</h3>'+annualGrid([annualMetric("Harjoituksia",consumerFormat("count",m.count.total)),annualMetric("Kokonaiskesto",duration(m.durationMin.total))])+(!durationKnown?annualNote("Kesto tiedossa "+m.durationMin.n+"/"+m.durationMin.expected+" harjoituksesta."):"")+annualDetails("Lisätiedot",summaryNote)+'</article>';
  }
  html+=zonePanel(zoneSummary(p.start,p.end),!monthly)+sportPanel(p.data,!monthly)+bodySummaryPanel(p.start,p.end,!monthly);
  const calculationNote='<p class="fineprint">Päiväkeskiarvot perustuvat saatavilla oleviin päiviin; Flow-kuukausisummat koko kuukauteen. '+(monthly?"Kolmen kuukauden päiväkeskiarvot painotetaan tunnetuilla päivillä; harjoitusmäärä ja kesto ovat kuukausikeskiarvoja. Jos jokin vertailukuukausi puuttuu, kolmen kuukauden vertailua ei lasketa. Muutokset lasketaan pyöristämättömistä arvoista. ":"")+'Puuttuvaa mittausta ei tulkita nollaksi.</p>';
  html+=monthly?calculationNote:annualDetails("Laskentaperusteet",calculationNote+'<p class="fineprint">Vertailussa käytetään nykyisiä omia tavoitteita. Aktiivisuustavoite ja askelkeskiarvo verrataan näytettyjen kokonaislukujen perusteella; mahdolliset aineistopuutteet ilmoitetaan erikseen.</p>');
  target.innerHTML=html;
}
function moveConsumerPeriod(period,delta){
  if(!deadlineCheck()||consumerView!=="summary-"+period)return;
  const keys=consumerKeys(period),i=keys.indexOf(newSelections[period]),next=i-delta;
  if(i>=0&&next>=0&&next<keys.length){newSelections[period]=keys[next];renderConsumerSummary(period);}
}
for(const [period,id] of [["month","summaryMonth"],["year","summaryYear"]]){
  $(id+"Older").addEventListener("click",()=>moveConsumerPeriod(period,-1));
  $(id+"Newer").addEventListener("click",()=>moveConsumerPeriod(period,1));
  bindChronologicalNavigation(id+"Content",()=>consumerView==="summary-"+period,delta=>moveConsumerPeriod(period,delta));
}
const trendFields=[
  {key:"v4Goal",name:"Aktiivisuustavoite",unit:"%",line:true,avg:true},
  {key:"steps",name:"Askeleiden päiväkeskiarvo",unit:"askelta / pv",line:true,avg:true},
  {key:"count",name:"Harjoitusten määrä",unit:"kpl",line:false,avg:false},
  {key:"durationMin",name:"Harjoitusten kokonaiskesto",unit:"h",line:false,avg:false}
];
const metZoneNames=["Kevyt","Kohtalainen","Rasittava"];
const metColors=consumerColors.slice(1,4);
const metDescriptions=["Yli 1,5 – alle 3 MET · rauhallinen kävely, kevyet kotityöt","3 – alle 6 MET · reipas kävely, rauhallinen pyöräily","Vähintään 6 MET · hölkkä, juoksu, vauhdikas pyöräily"];
function metCoverage(z){
  return z.coverage?v4Note(z.coverage)+" · "+(z.total===0?"MET > 1,5: ei aktiivista aikaa":"Aktiivista aikaa "+duration(z.total)):"Ei MET-mittausta";
}
function trendChart(f,periods,stack=false){
  const zones=!!stack,met=stack==="met",mean=f.key==="v4MeanMet";
  const names=met?metZoneNames:consumerZoneNames,colors=met?metColors:consumerColors;
  const stackData=p=>met?p.met:p.z;
  const stackLabel=j=>met?names[j]:"Alue "+(j+1);
  const values=periods.map(p=>zones?stackData(p).percent:consumerMetric(f.key,p.metrics));
  // Workouts without durations never become zero; partial duration is shown as partial.
  const hasValues=values.some(v=>v!==null);
  if(!hasValues&&!met&&!mean)return '<p class="muted">Ei mittaustietoja valitulla ajanjaksolla.</p>';
  const raw=values.map(v=>v===null||zones?v:f.key==="durationMin"?v/60:v);
  const goal=(!zones&&["v4Goal","steps"].includes(f.key))?activeGoals()[f.key]:null;
  const known=raw.filter(v=>v!==null),maxValue=zones?100:Math.max(f.key==="v4Goal"?125:1,...known,goal===null?0:goal);
  const scale=Math.pow(10,Math.floor(Math.log10(maxValue))),max=zones?100:f.key==="count"?Math.max(4,Math.ceil(maxValue/4)*4):Math.ceil(maxValue/scale*2)/2*scale;
  const W=Math.max(350,periods.length*48+70),H=198,L=57,RR=14,T=17,B=35,pw=W-L-RR,ph=H-T-B,dx=pw/periods.length,x=i=>L+dx*(i+.5),y=v=>T+ph*(1-v/max);
  const grid=[0,.25,.5,.75,1].map(t=>'<line x1="'+L+'" y1="'+y(max*t)+'" x2="'+(W-RR)+'" y2="'+y(max*t)+'" stroke="#e4eaf0"/><text x="'+(L-5)+'" y="'+(y(max*t)+4)+'" text-anchor="end">'+escapeHtml(display(max*t))+'</text>').join("");
  let shapes="",last=null;
  if(goal!==null)shapes=goalLine(L,W-RR,y(goal));
  periods.forEach((p,i)=>{
    const v=raw[i];if(v===null){last=null;return;}
    const xx=x(i),m=p.metrics[f.key],incomplete=p.ongoing||(zones?(met?!R.v4Comparable(p.met.coverage):p.z.covered<p.z.expected||p.z.mixed): f.key==="v4Goal"?m.n<m.expected||m.partial>0:f.key==="steps"?m.coverageN<m.expected||m.estimated>0:f.key==="durationMin"?m.n<m.expected:mean?!R.v4Comparable(m):false),color=incomplete?"#ac6b16":"#007e70";
    const caption=escapeHtml(periodLabel(p.key)+": "+(zones?v.map((a,j)=>stackLabel(j)+" "+display(a,"%")).join(" · "):consumerFormat(f.key,values[i]))+(incomplete?" · Vajaa, arvio tai kesken":"")+(met?" · "+metCoverage(p.met):mean?" · "+v4Note(m):""));
    if(zones){
      let sum=0;v.forEach((n,j)=>{if(n>0)shapes+='<rect x="'+(xx-dx*.32)+'" y="'+y(sum+n)+'" width="'+dx*.64+'" height="'+(y(sum)-y(sum+n))+'" fill="'+colors[j]+'"><title>'+caption+'</title></rect>';sum+=n;});
      if(incomplete)shapes+='<circle cx="'+xx+'" cy="'+(T-5)+'" r="3" fill="#ac6b16"><title>'+caption+'</title></circle>';
    }else if(f.line){
      if(last)shapes+='<line x1="'+last.x+'" y1="'+last.y+'" x2="'+xx+'" y2="'+y(v)+'" stroke="'+(incomplete||last.incomplete?"#ac6b16":"#007e70")+'" stroke-width="2.4"'+(incomplete||last.incomplete?' stroke-dasharray="4 3"':'')+'/>';
      shapes+='<circle cx="'+xx+'" cy="'+y(v)+'" r="3.5" fill="'+color+'"><title>'+caption+'</title></circle>';
      last={x:xx,y:y(v),incomplete};
    }else if(v===0)shapes+='<circle cx="'+xx+'" cy="'+y(0)+'" r="3" fill="'+color+'"><title>'+caption+'</title></circle>';
    else shapes+='<rect x="'+(xx-dx*.32)+'" y="'+y(v)+'" width="'+dx*.64+'" height="'+(y(0)-y(v))+'" rx="2" fill="'+color+'"><title>'+caption+'</title></rect>';
  });
  const labels=periods.map((p,i)=>'<text x="'+x(i)+'" y="'+(H-13)+'" text-anchor="middle">'+escapeHtml(p.key.length===4?p.key:p.key.slice(5)+"/"+p.key.slice(2,4))+'</text>').join("");
  const table='<details><summary>Näytä kaikki arvot</summary><table class="chart-table"><thead><tr><th>Ajanjakso</th>'+(zones?names.map((name,i)=>'<th>'+(met?name:i+1)+'</th>').join(""):'<th>Arvo</th>')+'</tr></thead><tbody>'+periods.map((p,i)=>'<tr><td>'+escapeHtml(historyLabel(p.key))+(p.ongoing?" (kesken)":"")+'</td>'+(zones?(stackData(p).percent?stackData(p).percent.map(v=>'<td>'+display(v,"%")+'</td>').join(""):'<td colspan="'+names.length+'">'+(met&&p.met.total===0?"Ei aktiivista aikaa":"—")+'</td>'):'<td>'+consumerFormat(f.key,values[i])+'</td>')+'</tr>').join("")+'</tbody></table>'+(zones||mean?'<p class="fineprint">'+periods.map(p=>escapeHtml(historyLabel(p.key)+": "+(met?metCoverage(p.met):mean?v4Note(p.metrics.v4MeanMet):zoneCoverage(p.z)))).join("<br>")+'</p>':"")+'</details>';
  if(!hasValues)return '<p class="muted">'+(met&&periods.some(p=>p.met.total===0)?"Ei aktiivista MET-aikaa valitulla ajanjaksolla.":"Ei MET-mittaustietoja valitulla ajanjaksolla.")+'</p>'+table;
  return '<div class="consumer-chart-scroll"><svg class="consumer-chart" style="width:'+W+'px" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(f.name+" ("+f.unit+")")+'">'+grid+shapes+labels+'</svg></div>'+(goal!==null?goalLegend(f.key,goal):"")+table;
}
function renderConsumerTrends(){
  $("trendRange").value=trendSelection;
  const codeVersion=$("trendCodeVersion");
  if(typeof R.metDistribution!=="function"||!R.Body){
    if(codeVersion)codeVersion.textContent="Ohjelmatiedostojen versiot eivät täsmää (2.16.2).";
    $("trendContent").innerHTML='<p class="muted">Tarkista, että kaikki päivitystiedostot on julkaistu. Sulje sovellus ja avaa uudelleen. Älä poista sivustotietoja.</p>';
    return;
  }
  if(codeVersion)codeVersion.textContent="Kuvaajakoodi 2.16.2 · 7 mittaria + 4 kehon mittaria + 2 ravitsemusmittaria (13 yhteensä)";
  const period=trendSelection==="year"?"year":"month",h=R.historySeries(period,localDaily,localWorkouts,R.localToday(),localCorrections);
  const target=$("trendContent");if(!h.periods.length){target.innerHTML='<article class="card"><p class="muted">Ei vielä omia tietoja.</p></article>';return;}
  let periods=h.periods;
  if(/^\d+$/.test(trendSelection)){
    const count=Number(trendSelection);let key=periods.at(-1).key;
    for(let i=1;i<count;i++)key=R.previousKey("month",key);
    // Keep exactly the requested calendar window, including absent months before the first record.
    const all=new Map(periods.map(p=>[p.key,p])),last=periods.at(-1).key,selected=[];
    while(key<=last){const r=R.range("month",key);selected.push(all.get(key)||{key,...r,ongoing:r.end===R.localToday(),metrics:R.summarize([],[],r.start,r.end).metrics});const [yy,mm]=key.split("-").map(Number);key=new Date(Date.UTC(yy,mm,1)).toISOString().slice(0,7);}
    periods=selected;
  }
  periods=periods.map(p=>({...p,z:zoneSummary(p.start,p.end),met:R.metDistribution(p.metrics)}));
  const last=periods.at(-1);
  let html='<p class="muted">'+escapeHtml(periodLabel(periods[0].key)+" – "+periodLabel(last.key))+'</p><p class="fineprint">Oranssi = vajaa tai kesken (askelissa myös arvio). Aukko = ei tietoa. Kuvaajia voi vierittää sivusuunnassa.</p>';
  for(const f of trendFields){
    const v=consumerMetric(f.key,last.metrics);
    html+='<article class="card"><h3>'+f.name+'</h3>'+heroHtml(consumerFormat(f.key,v),escapeHtml(periodLabel(last.key)))+'<p class="muted">'+(f.key==="v4Goal"?"Korjattu arvio · päiväkeskiarvo":f.unit)+'</p>'+trendChart(f,periods)+'</article>';
  }
  html+='<article class="card"><h3>Harjoitusten sykealuejakauma</h3><p class="muted">Osuus viidelle sykealueelle kirjatusta ajasta</p><div class="consumer-chart-legend">'+consumerZoneNames.map((n,i)=>'<span><i class="summary-zone-dot" style="background:'+consumerColors[i]+'"></i>'+(i+1)+' '+n+'</span>').join("")+'</div>'+trendChart({key:"zones",name:"Sykealuejakauma",unit:"%"},periods,true)+'</article>';
  html+='<article class="card"><h3>MET-aktiivisuuden prosenttijakauma</h3><p class="muted">Osuus aktiivisesta MET-ajasta (yli 1,5 MET), ei Polar-aktiivisuusluokista. Jos aktiivista aikaa ei ole, jakauma jää tyhjäksi.</p><div class="consumer-chart-legend met-chart-legend">'+metZoneNames.map((name,i)=>'<div><i class="summary-zone-dot" style="background:'+metColors[i]+'"></i><div><strong>'+name+'</strong><small>'+escapeHtml(metDescriptions[i])+'</small></div></div>').join("")+'</div>'+trendChart({key:"metZones",name:"MET-aktiivisuuden prosenttijakauma",unit:"%"},periods,"met")+'</article>';
  const mean={key:"v4MeanMet",name:"Keskimääräinen MET",unit:"MET",line:true};
  html+='<article class="card"><h3>'+mean.name+'</h3>'+heroHtml(consumerFormat(mean.key,consumerMetric(mean.key,last.metrics)),escapeHtml(periodLabel(last.key)))+'<p class="muted">Koko mitatun ajan kestolla painotettu keskiarvo.</p>'+trendChart(mean,periods)+'<p class="fineprint">MET-aineiston ajallinen kattavuus ei välttämättä vastaa kellon ranteessaoloaikaa. Puuttuvaa mittausta ei täydennetä.</p></article>';
  target.innerHTML=html;
}
// Individual workout browser and encrypted manual sport corrections.
function resetWorkoutBrowser(){workoutSport="";workoutYear="";workoutMonth="";workoutSelected=null;workoutEditId=null}
function workoutSportName(w){return typeof w.sport==="string"&&w.sport.trim()?w.sport:"Tuntematon laji"}
function workoutSportKey(w){return P.unresolvedSport(w.sport)?"Tuntematon laji":workoutSportName(w)}
function workoutBrowseRows(){
  return localWorkouts.filter(w=>R.validDate(w.date)&&
    (!workoutSport||workoutSportKey(w)===workoutSport)&&(!workoutYear||w.date.slice(0,4)===workoutYear)&&(!workoutMonth||w.date.slice(5,7)===workoutMonth))
    .sort((a,b)=>b.date.localeCompare(a.date));
}
function workoutSelectOptions(id,items,value){
  $(id).innerHTML=items.map(([v,label])=>'<option value="'+escapeHtml(v)+'">'+escapeHtml(label)+'</option>').join("");
  $(id).value=value;
}
function workoutBrowseIndex(rows){return rows.findIndex(w=>w.id===workoutSelected)}
function workoutBrowseMetric(label,value){return '<div class="workout-browse-metric"><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(value)+'</strong></div>'}
function workoutHistogramHtml(w){
  const hist=P.sanitizeHistogram(w.hrHistogram);
  if(!hist)return "";
  const bins=new Map();
  for(const [bpm,sec] of hist){if(sec<=0)continue;const low=Math.floor(bpm/10)*10;bins.set(low,(bins.get(low)||0)+sec)}
  const data=[...bins].sort((a,b)=>a[0]-b[0]),total=data.reduce((n,x)=>n+x[1],0);
  if(!total)return "";
  return '<details class="workout-histogram"><summary>Sykejakauma lyöntitiheyden mukaan</summary><p class="muted">Mitattu aika 10 bpm:n väleissä. Ei ajallista sykekäyrää.</p>'+
    data.map(([low,sec])=>'<div class="hr-zone-row"><strong>'+low+'–'+(low+9)+' bpm</strong><span>'+formatZoneTime(sec)+' ('+display(sec/total*100,"%")+')</span><div class="hr-zone-bar"><span style="width:'+(sec/total*100)+'%;background:#4779b8"></span></div></div>').join("")+'</details>';
}
function renderWorkoutBrowser(){
  const sports=[...new Set(localWorkouts.map(workoutSportKey))].filter(s=>s!=="Tuntematon laji").sort((a,b)=>a.localeCompare(b,"fi"));
  const unknown=localWorkouts.filter(w=>workoutSportKey(w)==="Tuntematon laji").length;
  $("workoutUnknownCount").textContent="Tuntemattomia lajeja koko historiassa: "+unknown;
  const years=[...new Set(localWorkouts.map(w=>w.date.slice(0,4)))].sort().reverse();
  if(workoutSport&&workoutSport!=="Tuntematon laji"&&!sports.includes(workoutSport))workoutSport="";
  if(workoutYear&&!years.includes(workoutYear))workoutYear="";
  workoutSelectOptions("workoutSportFilter",[["","Kaikki lajit"],["Tuntematon laji","Tuntematon laji ("+unknown+")"],...sports.map(s=>[s,s])],workoutSport);
  workoutSelectOptions("workoutYearFilter",[["","Kaikki vuodet"],...years.map(y=>[y,y])],workoutYear);
  const months=Array.from({length:12},(_,i)=>[String(i+1).padStart(2,"0"),new Date(2020,i,1).toLocaleDateString("fi-FI",{month:"long"})]);
  workoutSelectOptions("workoutMonthFilter",[["","Kaikki kuukaudet"],...months],workoutMonth);
  const rows=workoutBrowseRows();
  let i=workoutBrowseIndex(rows);if(i<0)i=0;
  const w=rows[i];workoutSelected=w?.id??null;
  $("workoutNewer").disabled=!w||i===0;$("workoutOlder").disabled=!w||i===rows.length-1;
  $("workoutBrowseDate").textContent=w?niceDate(w.date):"Ei harjoituksia";
  $("workoutBrowseCount").textContent=w?(i+1)+" / "+rows.length+" harjoitusta":"0 harjoitusta";
  $("workoutJump").disabled=!w;
  workoutSelectOptions("workoutJump",w?rows.map((r,j)=>[String(j),niceDate(r.date)+" · "+workoutSportName(r)+" · "+duration(valid(r.durationMin))]):[["","Ei harjoituksia"]],w?String(i):"");
  renderSportEditor(w);
  if(!w){$("workoutBrowseContent").innerHTML='<p class="muted">'+(localWorkouts.length?"Valituilla suodattimilla ei löytynyt harjoituksia. Vaihda lajia tai ajanjaksoa.":"Ei tallennettuja harjoituksia. Voit tuoda tiedot Omat tiedot -osiosta.")+'</p>';return;}
  const min=valid(w.durationMin),km=valid(w.distanceKm);
  const date=new Date(w.date+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  const metrics=[["Harjoituksen kesto",duration(min)],["Matka",display(km,"km")],["Keskisyke",display(valid(w.avgHr),"bpm")],["Maksimisyke",display(valid(w.maxHr),"bpm")]];
  // A session-average speed is derived only from recorded duration and distance.
  if(min>0&&km>0&&Number.isFinite(km/min*60)){
    metrics.push(["Keskinopeus (laskettu)",display(km/min*60,"km/h")]);
    const pace=Math.round(min*60/km);
    if(Number.isSafeInteger(pace))metrics.push(["Keskivauhti (laskettu)",Math.floor(pace/60)+":"+String(pace%60).padStart(2,"0")+" min/km"]);
  }
  $("workoutBrowseContent").innerHTML='<div class="workout-browse-title"><h3>'+escapeHtml(workoutSportName(w))+'</h3><p class="muted">'+escapeHtml(date)+'</p></div><div class="workout-browse-grid">'+metrics.map(([a,b])=>workoutBrowseMetric(a,b)).join("")+'</div>'+workoutHeartHtml(w,false)+workoutHistogramHtml(w);
}
function renderSportEditor(w){
  const editor=$("workoutSportEditor");editor.hidden=!w;
  const id=w?.id??null;
  if(id!==workoutEditId){editor.open=false;workoutEditId=id;$("workoutSportCustom").value="";}
  if(!w){$("workoutSportEdit").innerHTML="";$("workoutSportEditStatus").textContent="";$("workoutSportSave").disabled=true;return;}
  const choices=P.sportChoices(session?.data.settings||[],localWorkouts),name=P.sanitizeManualSport(w.sport);
  const old=$("workoutSportEdit").value;
  const value=editor.open&&(old==="__custom__"||choices.includes(old))?old:name&&choices.includes(name)?name:"";
  workoutSelectOptions("workoutSportEdit",[["","Valitse laji"],...choices.map(x=>[x,x]),["__custom__","Muu laji (kirjoita nimi)"]],value);
  $("workoutSportEditStatus").textContent=niceDate(w.date)+" · "+workoutSportName(w)+(P.manualSportName(w)?" · Korjattu käsin":"")+" · Käsin valittu laji säilyy tuonneissa.";
  updateSportEditor();
}
function updateSportEditor(){
  const custom=$("workoutSportEdit").value==="__custom__";
  $("workoutSportCustomRow").hidden=!custom;
  $("workoutSportSave").disabled=!P.sanitizeManualSport(custom?$("workoutSportCustom").value:$("workoutSportEdit").value);
}
$("workoutSportEdit").addEventListener("change",updateSportEditor);
$("workoutSportCustom").addEventListener("input",updateSportEditor);
$("workoutSportSave").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy||consumerView!=="workout-browser")return;
  const current=session,id=workoutSelected;
  if(id===null||id!==workoutEditId)return;
  const w=current.data.workouts.find(x=>x.id===id);
  if(!w)return;
  const name=P.sanitizeManualSport($("workoutSportEdit").value==="__custom__"?$("workoutSportCustom").value:$("workoutSportEdit").value);
  if(!name)return;
  if(!confirm("Tallennetaanko harjoituksen "+niceDate(w.date)+" lajiksi "+name+"?"))return;
  if(session!==current||!deadlineCheck())return;
  mutationBusy=true;$("workoutSportSave").disabled=true;
  try{
    const next=P.setManualSport(current.data,id,name);
    if(next===current.data){toast("Laji on jo korjattu.");return;}
    $("workoutSportEditor").open=false;
    if(await saveData(next,current))toast("Harjoituksen laji tallennettu: "+name);
  }catch(err){if(session===current)toast("Lajin tallennus epäonnistui: "+err.message);}
  finally{mutationBusy=false;if(session===current)updateSportEditor();}
});
async function repairStoredSports(quiet=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session;
  const repaired=P.repairSports(current.data);
  if(!repaired.changed){if(!quiet)toast("Ei uusia tunnistettavia lajeja. Tuntemattomat voi korjata käsin.");return;}
  mutationBusy=true;
  try{if(await saveData(repaired.data,current))toast("Tunnistettiin "+repaired.changed+" tallennettua harjoitusta.");}
  catch(err){if(session===current)toast("Lajien tunnistus epäonnistui: "+err.message);}
  finally{mutationBusy=false;}
}
$("workoutRepairSports").addEventListener("click",()=>repairStoredSports());
function moveWorkoutBrowse(delta){
  if(!deadlineCheck()||consumerView!=="workout-browser")return;
  const rows=workoutBrowseRows(),i=workoutBrowseIndex(rows),next=i+delta;
  if(i>=0&&next>=0&&next<rows.length){workoutSelected=rows[next].id;renderWorkoutBrowser()}
}
for(const [id,set] of [["workoutSportFilter",v=>workoutSport=v],["workoutYearFilter",v=>workoutYear=v],["workoutMonthFilter",v=>workoutMonth=v]]){
  $(id).addEventListener("change",()=>{if(deadlineCheck()){set($(id).value);workoutSelected=null;renderWorkoutBrowser()}});
}
$("workoutJump").addEventListener("change",()=>{if(deadlineCheck()){const row=workoutBrowseRows()[Number($("workoutJump").value)];if(row){workoutSelected=row.id;renderWorkoutBrowser()}}});
$("workoutNewer").addEventListener("click",()=>moveWorkoutBrowse(-1));
$("workoutOlder").addEventListener("click",()=>moveWorkoutBrowse(1));
bindChronologicalNavigation("workoutSwipeArea",()=>consumerView==="workout-browser",delta=>moveWorkoutBrowse(-delta));

// Day-only, read-only view over the existing authenticated nutrition records.
function nutritionRows(){return N.records(session?.data?.settings||[]).filter(r=>r.date<=R.localToday()).reverse()}
function nutritionValue(row,key){const v=row.nutrients[key];return v&&Number.isFinite(v.sum)&&v.sum>=0?v.sum:null}
function nutritionEPercent(row,key,factor){
  const energy=nutritionValue(row,"energyKcal"),v=nutritionValue(row,key);
  // Do not divide different subsets of a legacy multi-record day.
  if(!(energy>0)||v===null||row.nutrients[key].count!==row.records||row.nutrients.energyKcal.count!==row.records)return null;
  const pct=v*factor/energy*100;
  return Number.isFinite(pct)&&pct<=100?pct:null;
}
function nutritionTableRow(row,key,reference="",extra=""){
  const v=nutritionValue(row,key);
  return '<tr><th scope="row">'+escapeHtml(N.LABELS[key])+'</th><td><strong>'+escapeHtml(display(v,N.FIELDS[key]))+'</strong>'+
    (extra?'<small>'+escapeHtml(extra)+'</small>':'')+'</td>'+
    (nutritionRefs?'<td class="nutrition-table-ref">'+escapeHtml((reference||"—").replace(/^Yleinen viite: /,""))+'</td>':'')+'</tr>';
}
// Food classifications describe composition, not the adequacy of a meal or diet.
function proteinClass(ratio){
  if(!Number.isFinite(ratio))return null;
  return ratio<3?{label:"Pienempi proteiinin energiaosuus",color:B.bmiBands[0].color}:ratio<5?{label:"Proteiinin lähde",color:B.bmiBands[2].color}:{label:"Runsasproteiininen",color:B.bmiBands[1].color};
}
function densityClass(value){
  if(!Number.isFinite(value)||value<0)return null;
  // Custom descriptive classes for mass-based energy density (kcal/100 g).
  // Reuse the established BMI palette, with its red shade for the fifth class.
  const i=value<100?0:value<150?1:value<300?2:value<500?3:4;
  return {label:["Hyvin pieni energiatiheys","Kohtuullinen energiatiheys","Suuri energiatiheys","Hyvin suuri energiatiheys","Erittäin suuri energiatiheys"][i],color:B.bmiBands[[0,1,2,3,5][i]].color};
}
function foodDiaryMetric(label,value,unit,classification,note=""){
  return '<div class="nutrition-metric"'+(classification?' style="background-color:'+classification.color+'"':'')+'><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(display(value,unit))+'</strong>'+(classification?'<small>'+escapeHtml(classification.label)+'</small>':'')+(note?'<small>'+escapeHtml(note)+'</small>':'')+'</div>';
}
// One display entry per exact product name. Every source record contributes
// once; incompatible quantities and incomplete nutrient fields stay explicit.
function dailyFoodEntries(diary){
  const groups=new Map();
  for(const meal of diary||[])for(const f of meal.foods){
    const a=N.amount(f.portion)||N.estimatedAmount(f.name,f.portion);
    let g=groups.get(f.name);
    if(!g){g={name:f.name,parts:[],sums:{},counts:{}};groups.set(f.name,g);}
    g.parts.push({portion:f.portion,amount:a});
    for(const [k,v] of Object.entries(f.nutrients)){g.sums[k]=(g.sums[k]||0)+v;g.counts[k]=(g.counts[k]||0)+1;}
  }
  return [...groups.values()].map(g=>{
    const count=g.parts.length,nutrients={},partial={};
    for(const [k,v] of Object.entries(g.sums)){
      if(g.counts[k]===count)nutrients[k]=v;
      else partial[k]={sum:v,count:g.counts[k]};
    }
    const first=g.parts[0].amount,compatible=first&&g.parts.every(p=>p.amount?.unit===first.unit);
    const estimated=g.parts.some(p=>p.amount?.estimated),allEstimated=g.parts.every(p=>p.amount?.estimated);
    const amount=compatible?{value:g.parts.reduce((n,p)=>n+p.amount.value,0),unit:first.unit,estimated}:null;
    const pieces=allEstimated?g.parts.reduce((n,p)=>n+p.amount.pieces,0):null;
    let portion;
    if(count===1&&!estimated)portion=g.parts[0].portion||"Määrä tuntematon";
    else if(amount)portion=(count===1&&estimated?g.parts[0].portion+" · ":pieces!==null?display(pieces,"kpl")+" · ":"")+display(amount.value,amount.unit)+(count>1?" · "+count+" kirjausta":"");
    else {
      const byUnit=new Map(),unresolved=new Map();let pieceCount=0;
      for(const p of g.parts){
        if(p.amount){byUnit.set(p.amount.unit,(byUnit.get(p.amount.unit)||0)+p.amount.value);continue;}
        const t=p.portion||"Määrä tuntematon",m=/^(\d+(?:[.,]\d+)?)\s*(?:kpl|kappale|kappaletta|pcs|piece|pieces)$/i.exec(t);
        if(m){pieceCount+=Number(m[1].replace(",","."));continue;}
        unresolved.set(t,(unresolved.get(t)||0)+1);
      }
      const labels=[...byUnit].map(([u,n])=>display(n,u));
      if(pieceCount>0)labels.push(display(pieceCount,"kpl"));
      for(const [t,n] of unresolved)labels.push(n===1?t:n+" × ("+t+")");
      portion=labels.join(" + ")+" · "+count+" kirjausta";
    }
    return {name:g.name,portion,nutrients,partial,amount,count,estimated};
  });
}
function foodDiaryHtml(row){
  const foods=dailyFoodEntries(row.diary);
  const items=foods.map(f=>{
    const a=f.amount,e=f.nutrients.energyKcal,r=N.proteinRatio(e,f.nutrients.proteinG),d=a&&Number.isFinite(e)?e/a.value*100:null;
    const unit=a?.unit||"g";
    const portion=f.portion;
    const detail=[...new Set([...Object.keys(f.nutrients),...Object.keys(f.partial)])].filter(k=>N.LABELS[k]&&k!=="energyKcal"&&k!=="proteinG").map(k=>{
      const p=f.partial[k],v=p?display(p.sum,N.FIELDS[k])+" ("+p.count+"/"+f.count+" kirjausta)":display(f.nutrients[k],N.FIELDS[k]);
      return '<div><dt>'+escapeHtml(N.LABELS[k])+'</dt><dd>'+escapeHtml(v)+'</dd></div>';
    }).join("");
    return '<article class="food-diary-item"><h4>'+escapeHtml(f.name)+'</h4><p class="muted">'+escapeHtml(portion)+' · '+escapeHtml(display(e,"kcal"))+' · Proteiini '+escapeHtml(display(f.nutrients.proteinG,"g"))+'</p>'+
      '<div class="nutrition-grid">'+foodDiaryMetric("Proteiini-energiasuhde",r,"g/100 kcal",proteinClass(r))+foodDiaryMetric("Energiatiheys",d,"kcal/100 "+unit,unit==="g"?densityClass(d):null,f.estimated?"Arvioitu annospaino":"")+'</div>'+
      ((Object.keys(f.partial).length)?'<p class="fineprint">Osa ravintoainetiedoista puuttuu. Vajaat summat merkitään kattavuudella.</p>':'')+
      (detail?'<details><summary>Muut kirjatut ravintoaineet</summary><dl class="food-diary-nutrients">'+detail+'</dl></details>':'')+'</article>';
  }).join("");
  return '<section class="food-diary"><h3>Ruokapäiväkirja</h3>'+
    (foods.length?items+'<p class="fineprint">Saman nimiset tuotteet yhdistetään päivän aikana. Energiatiheys lasketaan, kun kaikilla kirjauksilla on energia ja yhteensopiva määrä. Banaanin ja keitetyn kananmunan kappalepainot ovat arvioita, jos grammapaino puuttuu. Jos annokselle on ilmoitettu molemmat yksiköt, käytetään grammoja.</p>':
      '<p class="muted">Elintarviketietoja ei ole tallennettu tältä päivältä. Tuo FatSecretin yksityiskohtainen CSV uudelleen nähdäksesi elintarvikkeet.</p>')+
    '<p class="fineprint">Värit kuvaavat elintarvikkeen koostumusta, eivät terveellisyyttä tai ruokavalion riittävyyttä. Proteiiniluokat: EU 1924/2006 (12 ja 20 E%). Energiatiheys (kcal/100 g), sovelluksen oma kuvaileva luokitus: alle 100 hyvin pieni, 100–alle 150 kohtuullinen, 150–alle 300 suuri, 300–alle 500 hyvin suuri, 500 tai yli erittäin suuri. Tilavuuspohjaista energiatiheyttä ei väriluokitella. — = ei tietoa.</p></section>';
}
function renderNutritionBrowser(){
  const rows=nutritionRows();let i=rows.findIndex(r=>r.date===nutritionSelected);if(i<0)i=0;
  const r=rows[i];nutritionSelected=r?.date??null;
  $("nutritionNewer").disabled=!r||i===0;$("nutritionOlder").disabled=!r||i===rows.length-1;
  $("nutritionBrowseDate").textContent=r?niceDate(r.date):"Ei ravitsemustietoja";
  $("nutritionBrowseCount").textContent=r?(i+1)+" / "+rows.length+" tallennettua päivää":"0 päivää";
  $("nutritionJump").disabled=!r;
  workoutSelectOptions("nutritionJump",r?rows.map(x=>[x.date,niceDate(x.date)]):[["","Ei tallennettuja päiviä"]],r?.date??"");
  $("nutritionRefs").checked=nutritionRefs;
  const target=$("nutritionBrowseContent");
  if(!r){target.innerHTML='<p class="muted">Ei tallennettuja ravitsemustietoja. Tuo FatSecretin päiväkohtainen CSV-raportti.</p>';return;}
  const current=r.date===R.localToday();
  const salt=nutritionValue(r,"sodiumMg"),saltLabel=salt===null?"": "Suolaa laskennallisesti "+display(salt*2.5/1000,"g");
  const macros=[["proteinG",4,"10–20 E%","#597fb1"],["carbohydrateG",4,"45–60 E%","#17a58e"],["fatG",9,"25–40 E%","#b78c48"]];
  const macroHtml=macros.map(([k,f,ref,color])=>{
    const e=nutritionEPercent(r,k,f);
    return '<div class="nutrition-macro"><div class="nutrition-macro-head"><strong>'+escapeHtml(N.LABELS[k])+'</strong><span>'+escapeHtml(display(nutritionValue(r,k),"g"))+' · '+escapeHtml(display(e,"E%"))+'</span></div>'+
      (e!==null?'<div class="nutrition-track" aria-hidden="true"><span style="width:'+e+'%;background:'+color+'"></span></div>':'')+
      (nutritionRefs?'<small class="nutrition-reference">Yleinen viite: '+ref+(k==="proteinG"?" (70 vuotta täyttäneillä 15–20 E%)":"")+'</small>':'')+'</div>';
  }).join("");
  const sat=nutritionEPercent(r,"saturatedFatG",9);
  target.innerHTML='<div class="workout-browse-title"><h3>'+escapeHtml(new Date(r.date+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"long",year:"numeric"}))+'</h3><p class="muted">FatSecret · '+(current?"Kuluva päivä":"Kirjatut päiväsummat")+'</p></div>'+
    '<div class="nutrition-energy"><small>Kirjattu energia</small><strong>'+escapeHtml(display(nutritionValue(r,"energyKcal"),"kcal"))+'</strong></div>'+
    '<h3>Energiaravintoaineet</h3>'+macroHtml+
    '<p class="fineprint">E% = laskennallinen osuus kirjatusta kokonaisenergiasta. Proteiini ja hiilihydraatit 4 kcal/g, rasva 9 kcal/g. Osuuksia ei pakoteta summautumaan 100 prosenttiin. Puuttuva tai ristiriitainen osuus: —.</p>'+
    '<h3>Muut ravintoaineet</h3><table class="nutrition-table"><thead><tr><th scope="col">Ravintoaine</th><th scope="col">Saanti</th>'+
    (nutritionRefs?'<th scope="col">Viitearvo</th>':'')+'</tr></thead><tbody>'+
    nutritionTableRow(r,"saturatedFatG","Yleinen viite: alle 10 E%",sat===null?"E%: —":display(sat,"E%"))+
    nutritionTableRow(r,"fiberG","Yleinen viite: naiset vähintään 25 g, miehet 35 g / vrk")+
    nutritionTableRow(r,"sugarG","Kokonaissokerit: vapaan sokerin suositus ei ole vertailukelpoinen.")+
    nutritionTableRow(r,"sodiumMg","Yleinen viite: alle 2 000 mg natriumia (5 g suolaa) / vrk",saltLabel)+
    nutritionTableRow(r,"potassiumMg","Riittävän saannin viite: 3 500 mg / vrk")+
    nutritionTableRow(r,"cholesterolMg","Ei yleistä numeerista päivittäistä viitettä.")+'</tbody></table>'+
    '<p class="fineprint">— = ei tietoa. Kirjattu nolla voi myös johtua puutteellisista elintarviketiedoista.</p>'+
    (nutritionRefs?'<aside class="nutrition-guidance"><strong>Kansalliset ravitsemussuositukset 2024</strong><p class="fineprint">Yleisiä aikuisten väestötason viitteitä, eivät henkilökohtaisia tavoitteita. Yksittäistä päivää ei luokitella hyväksi tai huonoksi eikä arvioida riittäväksi. Tarve vaihtelee yksilöllisesti; esimerkiksi munuaissairaus voi muuttaa kaliumsuositusta. Lähde: Valtion ravitsemusneuvottelukunta ja THL, Kestävää terveyttä ruoasta (2024).</p></aside>':'')+foodDiaryHtml(r);
}
function moveNutritionBrowse(delta){
  if(!deadlineCheck()||consumerView!=="nutrition")return;
  const rows=nutritionRows(),i=rows.findIndex(r=>r.date===nutritionSelected),next=i+delta;
  if(i>=0&&next>=0&&next<rows.length){nutritionSelected=rows[next].date;renderNutritionBrowser();}
}
$("nutritionNewer").addEventListener("click",()=>moveNutritionBrowse(-1));
$("nutritionOlder").addEventListener("click",()=>moveNutritionBrowse(1));
$("nutritionJump").addEventListener("change",()=>{if(deadlineCheck()&&consumerView==="nutrition"&&nutritionRows().some(r=>r.date===$("nutritionJump").value)){nutritionSelected=$("nutritionJump").value;renderNutritionBrowser();}});
$("nutritionRefs").addEventListener("change",()=>{if(deadlineCheck()&&consumerView==="nutrition"){nutritionRefs=$("nutritionRefs").checked;renderNutritionBrowser();}});
bindChronologicalNavigation("nutritionSwipeArea",()=>consumerView==="nutrition",delta=>moveNutritionBrowse(-delta));

function refreshConsumer(){
  if(consumerView==="summary-month")renderConsumerSummary("month");
  if(consumerView==="summary-year")renderConsumerSummary("year");
  if(consumerView==="trends"){renderConsumerTrends();renderBodyTrends();renderNutritionTrends()}
  if(consumerView==="body")renderBody();
  if(consumerView==="workout-browser")renderWorkoutBrowser();
  if(consumerView==="nutrition")renderNutritionBrowser();
}
$("summaryMonth").addEventListener("change",()=>{if(deadlineCheck()){newSelections.month=$("summaryMonth").value;renderConsumerSummary("month")}});
$("summaryYear").addEventListener("change",()=>{if(deadlineCheck()){newSelections.year=$("summaryYear").value;renderConsumerSummary("year")}});
$("trendRange").addEventListener("change",()=>{if(deadlineCheck()){trendSelection=$("trendRange").value;renderConsumerTrends()}});

// Body measurements: all data is kept in the same authenticated vault, as
// independent date-keyed settings rows (no schema migration or external API).
const bodyIds={weight:"bodyWeight",waist:"bodyWaist",height:"bodyHeight"};
const bodyKeys=["weight","waist","bmi","whtr"];
function bodyDigits(k){return k==="whtr"?3:1}
function bodyFmt(k,n){
  if(n==null||!Number.isFinite(n))return "—";
  return n.toLocaleString("fi-FI",{minimumFractionDigits:bodyDigits(k),maximumFractionDigits:bodyDigits(k)})+(k==="weight"?" kg":k==="waist"||k==="height"?" cm":"");
}
function bodySource(k,m){
  if(!m)return "Ei mittausta";
  if(k==="bmi")return "Paino "+niceDate(m.weightDate)+" · pituus "+niceDate(m.heightDate);
  if(k==="whtr")return "Vyötärö "+niceDate(m.waistDate)+" · pituus "+niceDate(m.heightDate);
  return "Mitattu "+niceDate(m.date);
}
function bodyRefText(k,m,all){
  if(!m||!["bmi","whtr"].includes(k))return "";
  if(k==="whtr"&&(!all.bmi||all.bmi.value>=35))return "NICE:n riskiluokittelu edellyttää tiedossa olevaa BMI:tä alle 35.";
  return B.classification(k,m.value)?.label||"";
}
function bodyLatestHtml(all){
  return '<h3>Viimeisimmät mittaukset</h3><div class="metric-grid body-latest-grid">'+["weight","waist","height","bmi","whtr"].map(k=>{
    const m=all[k],ref=bodyRefText(k,m,all);
    return '<div class="metric-card"><span>'+B.names[k]+'</span><strong>'+bodyFmt(k,m?.value)+'</strong><small>'+escapeHtml(bodySource(k,m))+'</small>'+(ref?'<small>'+escapeHtml(ref)+'</small>':"")+'</div>';
  }).join("")+'</div>';
}
function readBodyForm(){
  const date=$("bodyDate").value;
  if(!R.validDate(date)||date<"1900-01-01"||date>R.localToday())throw Error("Valitse oikea mittauspäivä, ei tulevaisuudesta.");
  const row={key:"body-"+date};
  for(const k of B.fields){
    const raw=String($(bodyIds[k]).value).trim();
    if(raw==="")continue;
    const value=Number(raw.replace(",","."));
    if(!B.validValue(k,value))throw Error(B.names[k]+" ei kelpaa. Tarkista arvo ja yksikkö.");
    row[k]=value;
  }
  return row;
}
function bodyPreview(){
  try{
    const row=readBodyForm(),date=row.key.slice(5);
    const rows=localBody.filter(r=>r.key!==row.key);
    if(B.fields.some(k=>row[k]!==undefined))rows.push(row);
    rows.sort((a,b)=>a.key.localeCompare(b.key));
    const a=B.at(rows,date);
    $("bodyPreview").innerHTML='<div class="summary-pair"><div><span class="summary-label">BMI</span><strong>'+bodyFmt("bmi",a.bmi?.value)+'</strong><small>'+escapeHtml(bodySource("bmi",a.bmi))+'</small></div><div><span class="summary-label">Vyötärö-pituussuhde</span><strong>'+bodyFmt("whtr",a.whtr?.value)+'</strong><small>'+escapeHtml(bodySource("whtr",a.whtr))+'</small></div></div>';
  }catch(err){$("bodyPreview").textContent=err.message}
}
function bodyAdjacentDate(date,delta){
  const dates=localBody.map(r=>r.key.slice(5)).filter(d=>d<=R.localToday()).sort();
  return delta<0?dates.filter(d=>d<date).at(-1):dates.find(d=>d>date);
}
function updateBodyArrows(){
  const date=bodySelectedDate||R.localToday();
  $("bodyOlder").disabled=!bodyAdjacentDate(date,-1);$("bodyNewer").disabled=!bodyAdjacentDate(date,1);
}
function bodyFormDirty(){
  if(!bodySelectedDate)return false;
  const row=localBody.find(r=>r.key==="body-"+bodySelectedDate);
  return B.fields.some(k=>{
    const input=$(bodyIds[k]);
    if(input.validity?.badInput)return true;
    const raw=String(input.value).trim();
    return raw===""?row?.[k]!==undefined:row?.[k]===undefined||Number(raw)!==row[k];
  });
}
function allowBodyDateChange(){
  return !bodyFormDirty()||confirm("Mittauksessa on tallentamattomia muutoksia. Hylätäänkö muutokset?");
}
function requestBodyDate(date){
  if(!deadlineCheck())return false;
  if(mutationBusy){$("bodyDate").value=bodySelectedDate||R.localToday();return false;}
  if(!R.validDate(date)||date<"1900-01-01"||date>R.localToday()){$("bodyDate").value=bodySelectedDate||R.localToday();return false;}
  if(date===bodySelectedDate){$("bodyDate").value=date;return true;}
  if(!allowBodyDateChange()){$("bodyDate").value=bodySelectedDate;return false;}
  selectBodyDate(date);return true;
}
function moveBodyBrowse(delta){
  if(!deadlineCheck()||consumerView!=="body"||mutationBusy)return;
  const date=bodyAdjacentDate(bodySelectedDate||R.localToday(),delta);
  if(date)requestBodyDate(date);
}
function selectBodyDate(date){
  if(!R.validDate(date)||date<"1900-01-01"||date>R.localToday())date=R.localToday();
  bodySelectedDate=date;
  $("bodyDate").max=R.localToday();$("bodyDate").value=date;
  const row=localBody.find(r=>r.key==="body-"+date);
  for(const k of B.fields)$(bodyIds[k]).value=row?.[k]??"";
  $("bodyStatus").textContent="";updateBodyArrows();bodyPreview();
}
function renderBody(){
  const today=R.localToday();
  $("bodyLatest").innerHTML=bodyLatestHtml(B.at(localBody,today));
  $("bodyDate").max=today;
  $("bodyHistory").innerHTML=localBody.length?[...localBody].reverse().map(r=>{
    const date=r.key.slice(5);
    const values=B.fields.filter(k=>r[k]!==undefined).map(k=>B.names[k]+": "+bodyFmt(k,r[k])).join(" · ");
    return '<div class="body-history-row"><div><strong>'+niceDate(date)+'</strong><small>'+escapeHtml(values)+'</small></div><div class="body-history-actions"><button type="button" class="secondary-btn" data-body-edit="'+date+'">Muokkaa</button><button type="button" class="text-btn" data-body-delete="'+date+'">Poista</button></div></div>';
  }).join(""):'<p class="muted">Ei tallennettuja kehon mittauksia.</p>';
  if(!$("bodyDate").value)selectBodyDate(today);else {updateBodyArrows();bodyPreview();}
}
async function saveBody(row,remove=false){
  if(!deadlineCheck()||mutationBusy)return;
  const current=session,date=row.key.slice(5);
  const old=localBody.find(r=>r.key===row.key);
  if(remove){if(!old||!confirm("Poistetaanko kaikki tämän päivän kehon mittaukset ("+niceDate(date)+")?"))return}
  else{
    if(!B.fields.some(k=>row[k]!==undefined)){ $("bodyStatus").textContent="Syötä vähintään yksi mittaus.";return }
    if(old&&B.fields.some(k=>old[k]!==undefined&&row[k]===undefined)&&!confirm("Tyhjennetyt mittaukset poistetaan tältä päivältä. Tallennetaanko?"))return;
  }
  if(session!==current||!deadlineCheck())return;
  mutationBusy=true;$("bodySave").disabled=true;
  try{
    const settings=current.data.settings.filter(r=>r.key!==row.key);
    if(!remove)settings.push(row);
    if(await saveData({...current.data,settings},current)){
      selectBodyDate(date);$("bodyStatus").textContent=remove?"Mittaukset poistettu.":"Mittaus tallennettu salattuna.";
      toast(remove?"Kehon mittaukset poistettu.":"Kehon mittaus tallennettu.");
    }
  }catch(err){if(session===current)$("bodyStatus").textContent="Tallennus epäonnistui: "+err.message}
  finally{mutationBusy=false;$("bodySave").disabled=false}
}
$("bodyForm").addEventListener("submit",e=>{
  e.preventDefault();if(!deadlineCheck())return;
  try{return saveBody(readBodyForm())}catch(err){$("bodyStatus").textContent=err.message}
});
$("bodyDate").addEventListener("change",()=>requestBodyDate($("bodyDate").value));
for(const k of B.fields)$(bodyIds[k]).addEventListener("input",()=>{if(deadlineCheck())bodyPreview()});
$("bodyToday").addEventListener("click",()=>requestBodyDate(R.localToday()));
$("bodyOlder").addEventListener("click",()=>moveBodyBrowse(-1));
$("bodyNewer").addEventListener("click",()=>moveBodyBrowse(1));
bindChronologicalNavigation("bodySwipeArea",()=>consumerView==="body",moveBodyBrowse);
$("bodyHistory").addEventListener("click",e=>{
  if(!deadlineCheck()||mutationBusy)return;
  const edit=e.target.closest("[data-body-edit]"),del=e.target.closest("[data-body-delete]");
  if(edit&&requestBodyDate(edit.dataset.bodyEdit)){if(typeof $("bodyForm").scrollIntoView==="function")$("bodyForm").scrollIntoView({block:"start"});}
  if(del&&allowBodyDateChange())return saveBody({key:"body-"+del.dataset.bodyDelete},true);
});
function bodySummaryPanel(start,end,compact=false){
  const all=B.at(localBody,end);
  if(!Object.keys(all).length)return '<article class="card"><h3>Kehon mittaukset</h3><p class="muted">Ei mittaustietoja tähän ajankohtaan mennessä.</p></article>';
  if(compact){
    const keys=["weight","bmi","waist","whtr"],cards=[],details=[],goals=activeGoals();
    const bmiColor=B.classification("bmi",all.bmi?.value)?.color||"";
    for(const k of keys){
      const s=B.summary(localBody,k,start,end),m=s.latest,ref=bodyRefText(k,m,all);
      const color=!m?"":k==="weight"||k==="bmi"?bmiColor:k==="whtr"&&all.bmi&&all.bmi.value<35?B.classification(k,m.value)?.color||"":"";
      const sourceDate=k==="bmi"?m?.weightDate:k==="whtr"?m?.waistDate:m?.date;
      const historical=m&&(sourceDate<start||m.date<start);
      const label=escapeHtml(B.names[k]);
      cards.push('<div class="nutrition-metric annual-body-metric" data-body-metric="'+k+'"'+(color?' style="background-color:'+color+'"':'')+'><small>'+label+'</small><strong>'+bodyFmt(k,m?.value)+'</strong>'+((k==="weight"||k==="bmi")?annualGoalLabel(k,goals):"")+(historical?'<small>'+escapeHtml("Mitattu "+niceDate(sourceDate))+'</small>':"")+'<div class="annual-body-stats"><small>Keskiarvo</small><b>'+bodyFmt(k,s.avg)+'</b></div></div>');
      details.push('<div class="annual-body-detail"><strong>'+label+'</strong><p class="fineprint">'+escapeHtml(bodySource(k,m))+' · '+s.n+' mittausta jaksolla'+(ref?' · '+escapeHtml(ref):"")+'</p></div>');
    }
    const note='<p class="fineprint">Viimeisin arvo jakson loppuun mennessä. Keskiarvo todellisista mittauksista.</p>';
    return '<article class="card"><h3>Kehon mittaukset</h3>'+annualGrid(cards)+annualDetails("Mittauspäivät ja lisätiedot",note+details.join(""))+'</article>';
  }
  return '<article class="card"><h3>Kehon mittaukset</h3><p class="fineprint">Viimeisin arvo jakson loppuun mennessä, keskiarvo todellisista mittauksista. Muutos edeltävästä mittauksesta (tai jakson ensimmäisestä) jakson viimeiseen arvoon.</p>'+bodyKeys.map(k=>{
    const s=B.summary(localBody,k,start,end),ref=bodyRefText(k,s.latest,all);
    return '<div class="body-summary-item"><strong>'+B.names[k]+'</strong><div class="summary-pair"><div><span class="summary-label">Viimeisin</span><strong>'+bodyFmt(k,s.latest?.value)+'</strong><small>'+escapeHtml(bodySource(k,s.latest))+'</small></div><div><span class="summary-label">Keskiarvo</span><strong>'+bodyFmt(k,s.avg)+'</strong><small>'+s.n+' mittausta jaksolla</small></div></div><p class="fineprint">Muutos: '+(s.change==null?"—":(s.change>0?"+":"")+bodyFmt(k,s.change))+(s.change!=null&&s.baselineDate?" · vertailu "+niceDate(s.baselineDate):"")+(ref?" · "+escapeHtml(ref):"")+'</p></div>';
  }).join("")+'</article>';
}
function bodyChart(k,points,start,end,refs){
  if(!points.length)return '<p class="muted">Ei mittauksia valitulla ajanjaksolla.</p>';
  const bands=k==="bmi"?B.bmiBands:k==="whtr"?B.whtrBands:[],show=refs&&bands.length>0;
  const target=["weight","bmi"].includes(k)?activeGoals()[k]:null;
  let min=Math.min(...points.map(p=>p.value)),max=Math.max(...points.map(p=>p.value));
  if(target!==null){min=Math.min(min,target);max=Math.max(max,target);}
  if(show){min=Math.min(min,k==="bmi"?18.5:.4);max=Math.max(max,k==="bmi"?40:.6)}
  const padding=Math.max((max-min)*.08,k==="whtr"?.005:k==="bmi"?.25:1);
  min=Math.max(0,min-padding);max+=padding;
  const W=360,H=215,L=56,T=14,RR=14,BM=34,pw=W-L-RR,ph=H-T-BM;
  const a=Date.parse(start+"T00:00:00Z"),b=Date.parse(end+"T00:00:00Z"),span=Math.max(86400000,b-a);
  const x=d=>L+pw*(Date.parse(d+"T00:00:00Z")-a)/span,y=v=>T+ph*(max-v)/(max-min);
  let shapes="";
  if(show)for(const band of bands){const lo=Math.max(min,band.low),hi=Math.min(max,band.high);if(hi>lo)shapes+='<rect x="'+L+'" y="'+y(hi)+'" width="'+pw+'" height="'+(y(lo)-y(hi))+'" fill="'+band.color+'"/>';}
  for(let i=0;i<5;i++){const value=min+(max-min)*i/4;shapes+='<line x1="'+L+'" y1="'+y(value)+'" x2="'+(W-RR)+'" y2="'+y(value)+'" stroke="#8595a3" stroke-opacity=".35"/><text x="'+(L-4)+'" y="'+(y(value)+4)+'" text-anchor="end">'+value.toLocaleString("fi-FI",{maximumFractionDigits:k==="whtr"?3:1})+'</text>';}
  if(target!==null)shapes+=goalLine(L,W-RR,y(target));
  if(points.length>1)shapes+='<polyline points="'+points.map(p=>x(p.date)+','+y(p.value)).join(" ")+'" fill="none" stroke="#007e70" stroke-width="2.2" stroke-dasharray="4 3"/>';
  for(const p of points){const tooltip=niceDate(p.date)+": "+bodyFmt(k,p.value)+(k==="bmi"||k==="whtr"?" · "+bodySource(k,p):"");shapes+='<circle cx="'+x(p.date)+'" cy="'+y(p.value)+'" r="3.3" fill="'+(p.actual?"#007e70":"#fff")+'" stroke="#007e70"><title>'+escapeHtml(tooltip)+'</title></circle>';}
  shapes+='<text x="'+L+'" y="'+(H-9)+'">'+escapeHtml(niceDate(start))+'</text><text x="'+(W-RR)+'" y="'+(H-9)+'" text-anchor="end">'+escapeHtml(niceDate(end))+'</text>';
  const legend=show?'<div class="consumer-chart-legend body-ref-legend">'+bands.map(c=>'<span><i class="summary-zone-dot" style="background:'+c.color+'"></i>'+escapeHtml(c.short+" · "+c.label)+'</span>').join("")+'</div>':"";
  const table='<details><summary>Näytä mittausarvot</summary><div class="coverage-scroll"><table class="chart-table"><thead><tr><th>Päivä</th><th>Arvo</th>'+(k==="bmi"||k==="whtr"?'<th>Laskennan lähtötiedot</th>':'')+'</tr></thead><tbody>'+points.map(p=>'<tr><td>'+niceDate(p.date)+'</td><td>'+bodyFmt(k,p.value)+'</td>'+(k==="bmi"||k==="whtr"?'<td>'+escapeHtml(bodySource(k,p))+'</td>':'')+'</tr>').join("")+'</tbody></table></div></details>';
  return '<svg class="consumer-chart body-chart" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+escapeHtml(B.names[k]+" kehitys")+'">'+shapes+'</svg>'+(target!==null?goalLegend(k,target):'')+legend+table;
}
function renderBodyTrends(){
  $("bodyTrendRange").value=bodyRange;$("bodyRefs").checked=bodyRefs;$("bodyTrendYearRow").hidden=bodyRange!=="year";
  const today=R.localToday(),currentYear=today.slice(0,4);
  const first=localBody[0]?.key.slice(5)||today;
  const years=Array.from({length:Number(currentYear)-Number(first.slice(0,4))+1},(_,i)=>String(Number(currentYear)-i));
  if(!years.includes(bodyYear))bodyYear=currentYear;
  $("bodyTrendYear").innerHTML=years.map(v=>'<option value="'+v+'">'+v+'</option>').join("");$("bodyTrendYear").value=bodyYear;
  let start,end=today;
  if(bodyRange==="all")start=first;
  else if(["14","30"].includes(bodyRange))start=shiftDay(today,1-Number(bodyRange));
  else if(bodyRange==="year"){start=bodyYear+"-01-01";end=bodyYear===currentYear?today:bodyYear+"-12-31"}
  else{let key=today.slice(0,7);for(let i=1;i<Number(bodyRange);i++)key=R.previousKey("month",key);start=key+"-01"}
  const all=B.at(localBody,end);
  $("bodyTrendContent").innerHTML='<p class="fineprint">'+niceDate(start)+' – '+niceDate(end)+' · Piste = mittaus tai pituuden muuttuessa laskettu arvo. Katkoviiva yhdistää havainnot, ei täytä puuttuvia päiviä.</p>'+bodyKeys.map(k=>{
    const pts=B.points(localBody,k,start,end),m=all[k],ref=bodyRefText(k,m,all);
    return '<article class="card"><h3>'+B.names[k]+' – kehitys</h3>'+heroHtml(bodyFmt(k,m?.value),"Viimeisin jakson loppuun mennessä")+'<p class="fineprint">'+escapeHtml(bodySource(k,m))+(ref?" · "+escapeHtml(ref):"")+'</p>'+bodyChart(k,pts,start,end,bodyRefs)+(k==="whtr"&&bodyRefs?'<p class="fineprint">NICE:n viitealueet kuvaavat aikuisia, joiden BMI on alle 35. Ei yksilöllinen riskinarvio.</p>':"")+'</article>';
  }).join("");
}
$("bodyTrendRange").addEventListener("change",()=>{if(deadlineCheck()){bodyRange=$("bodyTrendRange").value;renderBodyTrends()}});
$("bodyTrendYear").addEventListener("change",()=>{if(deadlineCheck()){bodyYear=$("bodyTrendYear").value;renderBodyTrends()}});
$("bodyRefs").addEventListener("change",()=>{if(deadlineCheck()){bodyRefs=$("bodyRefs").checked;renderBodyTrends()}});

// User-defined neutral reference values. Only explicit saves are persisted.
const goalConfig=[
  {key:"v4Goal",id:"goalActivity",value:150,min:0,max:100000,unit:"%"},
  {key:"steps",id:"goalSteps",value:10000,min:0,max:1000000,unit:"askelta"},
  {key:"energyKcal",id:"goalEnergy",value:2200,min:0,max:100000,unit:"kcal"},
  {key:"proteinG",id:"goalProtein",value:130,min:0,max:10000,unit:"g"},
  {key:"weight",id:"goalWeight",value:70,min:1,max:500,unit:"kg"},
  {key:"bmi",id:"goalBmi",value:25,min:1,max:200,unit:""}
];
const goalKey="personal-goals";
const goalDefault=()=>Object.fromEntries(goalConfig.map(g=>[g.key,g.value]));
function goalValid(g,v){return typeof v==="number"&&Number.isFinite(v)&&v>=g.min&&v<=g.max;}
function storedGoals(settings){
  const row=(Array.isArray(settings)?settings:[]).find(x=>x?.key===goalKey);
  if(!row||!goalConfig.every(g=>goalValid(g,row.values?.[g.key])))return null;
  return {key:goalKey,values:Object.fromEntries(goalConfig.map(g=>[g.key,row.values[g.key]]))};
}
function activeGoals(){return storedGoals(session?.data?.settings)?.values||goalDefault();}
function renderGoalForm(values=activeGoals()){
  for(const g of goalConfig)$(g.id).value=String(values[g.key]);
}
function goalLine(left,right,y){
  return '<line class="personal-goal-line" x1="'+left+'" x2="'+right+'" y1="'+y+'" y2="'+y+'" stroke="#b48136" stroke-width="1.8" stroke-dasharray="6 4"/>';
}
function goalLegend(key,value){
  const unit=goalConfig.find(g=>g.key===key)?.unit||"";
  return '<p class="personal-goal-legend"><span aria-hidden="true"></span>Oma tavoite: '+escapeHtml(display(value,unit))+'</p>';
}
$("goalReset").addEventListener("click",()=>{
  if(!deadlineCheck()||mutationBusy)return;
  renderGoalForm(goalDefault());$("goalStatus").textContent="Lähtöarvot palautettu lomakkeelle. Tallenna, jos haluat ottaa ne käyttöön.";
});
$("goalForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!deadlineCheck()||mutationBusy)return;
  const values={};
  for(const g of goalConfig){
    const raw=String($(g.id).value).trim(),v=Number(raw);
    if(!raw||!goalValid(g,v)){$("goalStatus").textContent="Tarkista kaikki tavoitearvot.";return;}
    values[g.key]=v;
  }
  const current=session;mutationBusy=true;$("goalSave").disabled=true;
  try{
    const settings=current.data.settings.filter(r=>r.key!==goalKey).concat({key:goalKey,values});
    if(await saveData({...current.data,settings},current))$("goalStatus").textContent="Tavoitteet tallennettu salattuna.";
  }catch(err){if(session===current)$("goalStatus").textContent="Tallennus epäonnistui: "+(err?.message||"Virhe.");}
  finally{mutationBusy=false;$("goalSave").disabled=false;}
});

// Activity and nutrition refer to the selected day. Body measures use
// the latest observations on or before that day and show their source dates.
function dashboardDayBounds(){
  const today=R.localToday(),yesterday=shiftDay(today,-1),dates=[...localDaily.map(r=>r.date),...localBody.map(r=>r.key.slice(5)),...nutritionRows().map(r=>r.date)];
  return {today,yesterday,first:dates.filter(d=>R.validDate(d)&&d>= "1900-01-01"&&d<=today).reduce((a,b)=>a<b?a:b,yesterday)};
}
function dashboardDayValues(day){
  const daily=localDaily.find(r=>r.date===day),body=B.at(localBody,day),n=nutritionRows().find(r=>r.date===day);
  const weight=body.weight?.value??null;
  return {goal:valid(daily?.v4Goal),goalEstimated:!!daily?.v4GoalEstimated,steps:valid(daily?.steps),stepsEstimated:R.estimatedStep(daily),
    weight,weightDate:body.weight?.date,bmi:body.bmi?.value??null,heightDate:body.height?.date,
    energy:n?nutritionValue(n,"energyKcal"):null,protein:n?nutritionValue(n,"proteinG"):null,partial:!!n&&day===R.localToday()};
}
// Day-summary colors are a comparison with the saved personal reference,
// not an assessment of nutritional adequacy. Never color current-day energy data.
function dashboardDayColors(v,goals=activeGoals()){
  const green="#d8efdf",achieved=(value,target)=>Number.isFinite(value)&&value>=target?green:null;
  const bmiColor=B.classification("bmi",v.bmi)?.color||null;
  return {v4Goal:achieved(Number.isFinite(v.goal)?Math.round(v.goal):null,goals.v4Goal),steps:achieved(v.steps,goals.steps),
    weight:bmiColor,bmi:bmiColor,
    energyKcal:!v.partial&&Number.isFinite(v.energy)&&v.energy>0&&v.energy<goals.energyKcal?green:null,
    proteinG:achieved(v.protein,goals.proteinG)};
}
function renderDashboardDay(){
  const {today,yesterday,first}=dashboardDayBounds();
  const day=dashDay&&R.validDate(dashDay)&&dashDay>=first&&dashDay<=today?dashDay:yesterday;
  dashDay=day;
  const p=$("dashDayPicker");p.min=first;p.max=today;p.value=day;
  $("dashDayPrev").disabled=day<=first;$("dashDayNext").disabled=day>=today;
  const v=dashboardDayValues(day),goals=activeGoals(),colors=dashboardDayColors(v,goals);
  const weightNote=v.weight!==null&&v.weightDate!==day?"Mitattu "+niceDate(v.weightDate):"";
  const bmiNote=v.bmi===null?"":[
    v.weightDate!==day?"Paino mitattu "+niceDate(v.weightDate):"",
    v.heightDate!==v.weightDate?"Pituus "+niceDate(v.heightDate):""
  ].filter(Boolean).join(" · ");
  function group(title,items){
    return '<h4 class="dash-day-group-title">'+title+'</h4><div class="dash-day-grid">'+items.map(([key,label,val,note])=>{
      const color=colors[key],unit=goalConfig.find(g=>g.key===key)?.unit||"";
      const target="Tavoite "+display(goals[key],unit);
      return '<div class="nutrition-metric dash-day-metric" data-metric="'+key+'"'+(color?' style="background-color:'+color+'"':'')+'><small>'+escapeHtml(label)+'</small><strong>'+escapeHtml(val)+'</strong><small class="dash-day-target">'+escapeHtml(target)+'</small>'+(note?'<small>'+escapeHtml(note)+'</small>':'')+'</div>';
    }).join("")+'</div>';
  }
  $("dashDayContent").innerHTML=
    (day===today?'<p class="fineprint">Kuluva päivä</p>':'')+
    group("Aktiivisuus",[
      ["v4Goal","Aktiivisuustavoite",v.goal===null?"—":whole(v.goal)+" %",v.goal!==null&&v.goalEstimated?"MET-arvio":""],
      ["steps","Askeleet",whole(v.steps),v.steps!==null&&v.stepsEstimated?"Arvio":""]])+
    group("Kehon mittaukset",[
      ["weight","Paino",bodyFmt("weight",v.weight),weightNote],
      ["bmi","BMI",bodyFmt("bmi",v.bmi),bmiNote]])+
    group("Ravitsemus",[
      ["energyKcal","Kirjattu energia",display(v.energy,"kcal"),""],
      ["proteinG","Proteiinit",display(v.protein,"g"),""]])+
    '<p class="fineprint">— = ei tietoa. Paino ja BMI voivat perustua aiempaan mittaukseen.</p>';
}
function moveDashboardDay(delta){
  if(!deadlineCheck()||consumerView!=="dashboard")return;
  const {today,first}=dashboardDayBounds(),next=shiftDay(dashDay,delta);
  if(next>=first&&next<=today){dashDay=next;renderDashboardDay();}
}
$("dashDayPrev").addEventListener("click",()=>moveDashboardDay(-1));
$("dashDayNext").addEventListener("click",()=>moveDashboardDay(1));
bindChronologicalNavigation("dashDayContent",()=>consumerView==="dashboard",moveDashboardDay);
$("dashDayPicker").addEventListener("change",()=>{
  if(!deadlineCheck()||consumerView!=="dashboard")return;
  const {today,first}=dashboardDayBounds(),v=$("dashDayPicker").value;
  if(R.validDate(v)&&v>=first&&v<=today)dashDay=v;
  renderDashboardDay();
});

// Nutrition trends use daily observations only, never monthly totals or
// fabricated zeros. Incomplete points are identified separately.
function renderNutritionTrends(){
  $("nutritionTrendRange").value=nutritionTrendRange;
  const today=R.localToday(),count=Number(nutritionTrendRange),start=shiftDay(today,1-count);
  const rows=new Map(nutritionRows().map(r=>[r.date,r])),dates=R.days(start,today);
  const html=["energyKcal","proteinG"].map(key=>{
    const unit=N.FIELDS[key],goal=activeGoals()[key];
    const points=dates.map(date=>{const r=rows.get(date);return {date,value:r?nutritionValue(r,key):null,partial:!!r&&date===today};});
    const known=points.filter(p=>p.value!==null),last=known.at(-1),title=key==="energyKcal"?"Kirjattu energia":"Proteiinit";
    const top='<article class="card"><h3>'+title+' – kehitys</h3>'+heroHtml(display(last?.value,unit),last?niceDate(last.date)+(last.partial?" · Kuluva päivä":""):"Ei tietoa");
    if(!known.length)return top+'<p class="muted">Ei ravitsemustietoja valitulla ajanjaksolla.</p>'+goalLegend(key,goal)+'</article>';
    const W=Math.max(350,dates.length*23+70),H=198,L=57,RR=14,T=17,BB=35,pw=W-L-RR,ph=H-T-BB;
    const max=Math.max(1,...known.map(p=>p.value),goal)*1.12,x=i=>L+pw*i/Math.max(1,dates.length-1),y=v=>T+ph*(1-v/max);
    let shapes="";
    for(const t of [0,.25,.5,.75,1])shapes+='<line x1="'+L+'" x2="'+(W-RR)+'" y1="'+y(max*t)+'" y2="'+y(max*t)+'" stroke="#e4eaf0"/><text x="'+(L-5)+'" y="'+(y(max*t)+4)+'" text-anchor="end">'+escapeHtml(display(max*t))+'</text>';
    shapes+=goalLine(L,W-RR,y(goal));let previous=null;
    points.forEach((p,i)=>{
      if(p.value===null){previous=null;return;}
      const xx=x(i),yy=y(p.value),color=p.partial?"#ac6b16":"#007e70";
      if(previous)shapes+='<line x1="'+previous.x+'" y1="'+previous.y+'" x2="'+xx+'" y2="'+yy+'" stroke="'+(previous.partial||p.partial?"#ac6b16":"#007e70")+'" stroke-width="2.2"'+(previous.partial||p.partial?' stroke-dasharray="4 3"':'')+'/>';
      shapes+='<circle cx="'+xx+'" cy="'+yy+'" r="3.5" fill="'+color+'"><title>'+escapeHtml(niceDate(p.date)+": "+display(p.value,unit)+(p.partial?" · Kuluva päivä":""))+'</title></circle>';
      previous={x:xx,y:yy,partial:p.partial};
    });
    const tick=Math.max(1,Math.ceil(dates.length/8));
    points.forEach((p,i)=>{if(i%tick===0&&i<dates.length-1||i===dates.length-1)shapes+='<text x="'+x(i)+'" y="'+(H-13)+'" text-anchor="'+(i===0?"start":i===dates.length-1?"end":"middle")+'">'+escapeHtml(dateLabel(p.date))+'</text>';});
    return top+'<div class="consumer-chart-scroll"><svg class="consumer-chart" style="width:'+W+'px" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+title+' ('+unit+')">'+shapes+'</svg></div>'+goalLegend(key,goal)+'<details><summary>Näytä kaikki arvot</summary><table class="chart-table"><thead><tr><th>Päivä</th><th>Arvo</th></tr></thead><tbody>'+points.map(p=>'<tr><td>'+niceDate(p.date)+(p.partial?" · Kuluva päivä":"")+'</td><td>'+display(p.value,unit)+'</td></tr>').join("")+'</tbody></table></details></article>';
  }).join("");
  $("nutritionTrendContent").innerHTML='<p class="fineprint">'+niceDate(start)+' – '+niceDate(today)+' · Oranssi = kuluva päivä. Aukko = ei tietoa. Päiväkirjasta ei päätellä ravitsemuksen riittävyyttä.</p>'+html;
}
$("nutritionTrendRange").addEventListener("change",()=>{if(deadlineCheck()){const v=$("nutritionTrendRange").value;if(["14","30","90"].includes(v))nutritionTrendRange=v;renderNutritionTrends();}});

async function initSecurity(){
  try{
    if(!window.isSecureContext||!window.crypto?.subtle)throw new Error("Turvallinen salaus edellyttää HTTPS-yhteyttä ja yhteensopivaa selainta.");
    db=await V.openDatabase(()=>{$("lockInfo").textContent="Sulje sovelluksen muut vanhat välilehdet ja sovelluksen ikkunat, jotta tietokannan päivitys voi jatkua."});
    db.onversionchange=()=>{db.close();securityReady=false;lockVault("Tietokanta päivittyi. Sulje sovellus ja avaa se uudelleen.")};
    const row=await V.readVault(db);vaultExists=!!row;securityReady=true;showLock();
    if(navigator.storage?.persist)navigator.storage.persist().catch(()=>{});
  }catch(err){securityReady=false;showLock();lockMessage(err?.message||"Salattua tietokantaa ei voitu avata.")}
}
initSecurity();
