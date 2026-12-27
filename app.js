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

function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2800)}
function fmt(n){return Number(n||0).toLocaleString("fi-FI")}
function dateLabel(date){return new Date(date+"T12:00:00").toLocaleDateString("fi-FI",{day:"numeric",month:"numeric"})}

const R=window.PolarReports;
let localDaily=[],localWorkouts=[],reportPeriod="month",reportSelection={};
let reportReady=false,historyPeriod="year",historyReady=false;
let homeDay=null,dayGesture=null;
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
function render(){
  if(!session?.data)return;
  const daily=session.data.daily.filter(x=>R.validDate(x.date)).sort((a,b)=>a.date.localeCompare(b.date));
  const workouts=session.data.workouts.filter(x=>R.validDate(x.date)).sort((a,b)=>b.date.localeCompare(a.date));
  localDaily=daily.filter(x=>!isDemo(x,"daily"));
  localWorkouts=workouts.filter(x=>!isDemo(x,"workouts"));
  const settings=session.data.settings.find(x=>x.key==="app")||{};
  const isSample=!localDaily.length&&!localWorkouts.length;
  const shownW=isSample?sample.workouts:localWorkouts;
  renderHomeDay();
  $("syncTitle").textContent=isSample?"Esimerkkitiedot käytössä":"Omat tuodut tiedot";
  $("syncText").textContent=settings.lastUpdated?"Viimeisin tuonti: "+new Date(settings.lastUpdated).toLocaleString("fi-FI")+" · Ei suoraa Polar-yhteyttä":"Polar-yhteyttä ei ole vielä liitetty.";
  $("dbStatus").textContent="Salattu paikallinen tietokanta käytössä";
  $("todayLabel").textContent=new Date().toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  renderWorkouts(shownW);
  if(!reportReady){reportReady=true}
  $("reportSource").value=isSample?"demo":"local";
  setupReportDates();renderReport();
  if(!historyReady){historyReady=true;$("historySource").value=isSample?"demo":"local"}
  else if(isSample)$("historySource").value="demo";
  else $("historySource").value="local";
  renderHistory();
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
  const {today,first,hasData}=homeBounds();
  const day=homeDay&&homeDay>=first&&homeDay<=today?homeDay:today;
  homeDay=day===today?null:day;
  const daily=localDaily.find(r=>r.date===day);
  const ws=localWorkouts.filter(w=>w.date===day);
  const steps=valid(daily?.steps),hasRecord=!!daily||ws.length>0;
  $("homeDate").textContent=(day===today?"TÄNÄÄN · ":"")+new Date(day+"T12:00:00").toLocaleDateString("fi-FI",{weekday:"long",day:"numeric",month:"numeric",year:"numeric"});
  $("dayPicker").min=first;$("dayPicker").max=today;$("dayPicker").value=day;
  $("dayPrev").disabled=day<=first;$("dayNext").disabled=day>=today;
  $("dayToday").disabled=day===today;
  $("sourceChip").textContent=hasData?"Tuodut tiedot":"Ei omia tietoja";
  $("dayStatus").textContent=!hasRecord?"Ei tallennettuja tietoja tälle päivälle.":day===today?"Tämän päivän tiedot voivat vielä täydentyä.":"";
  $("stepsValue").textContent=display(steps);
  $("stepsGoal").textContent=steps===null?"Ei mittausta":Math.min(100,Math.round(steps/10000*100))+" % tavoitteesta";
  $("stepsProgress").style.width=(steps===null?0:Math.min(100,steps/10000*100))+"%";
  $("workoutValue").textContent=hasRecord?String(ws.length):"—";
  const ds=ws.map(w=>valid(w.durationMin)).filter(v=>v!==null);
  $("dayWorkoutNote").textContent=ws.length?ds.length?"Kesto: "+duration(ds.reduce((a,b)=>a+b,0))+(ds.length<ws.length?" (vajaa)":""):"Kesto ei tiedossa":hasRecord?"Ei kirjattuja harjoituksia":"Ei tietoa";
  const start=shiftDay(day,-6);
  const byDay=new Map(localDaily.filter(r=>r.date>=start&&r.date<=day).map(r=>[r.date,r]));
  const week=R.days(start,day).map(date=>({date,steps:valid(byDay.get(date)?.steps)}));
  $("weekRange").textContent=dateLabel(start)+" – "+dateLabel(day)+" · 7 PÄIVÄÄ";
  renderWeekly(week);
  const known=week.map(r=>r.steps).filter(n=>n!==null);
  $("insightText").textContent=known.length?"Askelkeskiarvo "+display(known.reduce((a,b)=>a+b,0)/known.length)+" askelta mitatuilta päiviltä ("+known.length+"/7).":"Ei askelmittauksia valitun päivän seitsemän päivän jaksolla.";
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
// Direction: a right swipe reveals the previous day, like paging backward.
// Only respond to a clear single-finger horizontal gesture, not vertical scroll.
$("daySwipeArea").addEventListener("touchstart",e=>{
  if(e.touches.length!==1){dayGesture=null;return}
  const t=e.touches[0];dayGesture={x:t.clientX,y:t.clientY,id:t.identifier};
},{passive:true});
$("daySwipeArea").addEventListener("touchcancel",()=>{dayGesture=null},{passive:true});
$("daySwipeArea").addEventListener("touchend",e=>{
  const start=dayGesture;dayGesture=null;
  if(!start||e.touches.length)return;
  const t=Array.from(e.changedTouches).find(x=>x.identifier===start.id);
  if(!t)return;
  const dx=t.clientX-start.x,dy=t.clientY-start.y;
  if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.5)browseHomeDay(dx>0?-1:1);
},{passive:true});
function renderWeekly(rows){
  const max=Math.max(10000,...rows.map(x=>valid(x.steps)??0));
  $("weeklyChart").setAttribute("aria-label",rows.map(d=>dateLabel(d.date)+": "+(d.steps===null?"ei tietoa":display(d.steps,"askelta"))).join(", "));
  $("weeklyChart").innerHTML=rows.map(d=>{
    const v=valid(d.steps),label=dateLabel(d.date)+": "+(v===null?"Ei tietoa":display(v,"askelta"));
    return '<div class="bar-col" title="'+escapeHtml(label)+'">'+(v===null?'<span class="bar-missing">—</span>':'<div class="bar" style="height:'+Math.max(1,v/max*100)+'%"></div>')+'<small>'+dateLabel(d.date)+'</small></div>';
  }).join("");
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
window.addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredPrompt=e;document.getElementById("installBtn").hidden=false});
document.getElementById("installBtn").addEventListener("click",async()=>{if(!deferredPrompt)return;deferredPrompt.prompt();deferredPrompt=null;document.getElementById("installBtn").hidden=true});
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}))}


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
  const primary="#168d75";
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
  const fields=["count","durationMin","steps"].map(key=>R.fields.find(f=>f.key===key));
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
  $("historyContent").innerHTML=html;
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
  localDaily=[];localWorkouts=[];reportSelection={};reportReady=false;historyReady=false;homeDay=null;dayGesture=null;
  $("dayPicker").value="";$("dayPicker").min="";$("dayPicker").max="";$("weeklyChart").setAttribute("aria-label","");
  for(const id of ["weeklyChart","workoutList","reportContent","historyContent","reportDate","compareDate"])$(id).innerHTML="";
  for(const id of ["homeDate","dayStatus","dayWorkoutNote","weekRange","stepsValue","stepsGoal","workoutValue","syncTitle","sourceChip","syncText","dbStatus","todayLabel","insightText","reportNotice","historyNotice","toast"])$(id).textContent="";
  $("stepsProgress").style.width="0%";$("toast").classList.remove("show");
  $("reportSource").value="local";$("historySource").value="local";
  clearImport();clearPolarImport();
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
document.addEventListener("visibilitychange",()=>{if(session){if(deadlineCheck()){scheduleIdle();renderHomeDay()}}});
window.addEventListener("pageshow",()=>{if(session&&deadlineCheck()){scheduleIdle();renderHomeDay()}});
window.addEventListener("pagehide",()=>{lockVault()});
function activateSession(opened){
  session=opened;vaultExists=true;lastActivity=Date.now();
  try{render()}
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
    for(const k of ["steps","activeMinutes","totalCalories","activeCalories","calories"])if(valid(d[k])!==null)out[k]=d[k];
    daily.push(out);
  }
  for(const w of data.workouts){
    if(!w||!R.validDate(w.date)||!((typeof w.id==="string"&&w.id.trim()&&w.id.length<=512)||(typeof w.id==="number"&&Number.isFinite(w.id))))throw new Error("Tiedostossa on virheellinen harjoitustunniste tai päivämäärä.");
    if(isDemo(w,"workouts"))continue;
    const out={id:w.id,date:w.date,source:"import"};
    if(typeof w.sport==="string")out.sport=w.sport.slice(0,256);
    // Keep supported summary metrics; never copy raw routes, GPS, exact
    // clock times, personal profiles, continuous samples or unknown fields.
    for(const k of ["durationMin","distanceKm","avgHr","maxHr"])if(valid(w[k])!==null)out[k]=w[k];
    workouts.push(out);
  }
  return {daily,workouts};
}
function mergeImported(current,incoming){
  const daily=new Map(current.daily.map(d=>[d.date,d])),workouts=new Map(current.workouts.map(w=>[w.id,w]));
  for(const d of incoming.daily)daily.set(d.date,d);
  for(const w of incoming.workouts)workouts.set(w.id,w);
  const settings=current.settings.filter(s=>s.key!=="app");
  settings.push({key:"app",source:"import",lastUpdated:new Date().toISOString()});
  return {daily:[...daily.values()],workouts:[...workouts.values()],settings};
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
    if(!incoming.daily.length&&!incoming.workouts.length){toast("Tiedosto ei sisällä tuettavia omia tietoja.");return}
    if(!confirm("Tuodaanko "+incoming.daily.length+" päivätietuetta ja "+incoming.workouts.length+" harjoitusta? Samannimiset päivät tai harjoitustunnisteet päivittyvät."))return;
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
  if(!confirm("Poistetaanko kaikki paikalliset harjoitus- ja aktiivisuustiedot? Tämä ei poista salasanaa eikä Polar Flow -tietoja. Varmista, että sinulla on tarvittaessa salattu varmuuskopio."))return;
  const current=session;if(!current||!deadlineCheck())return;
  mutationBusy=true;
  try{if(await saveData(emptyVault(),current))toast("Paikalliset tiedot tyhjennetty. Salasanasi säilyy.")}
  catch(err){if(session===current)toast(err.message)}
  finally{mutationBusy=false}
});
/* 2.4 archive scan + confirmation. Preview remains in RAM until save. */
const P=window.PolarHistoryImport;
let polarPreview=null,polarTask=null;
function clearPolarImport(){
  if(polarTask)polarTask.cancelled=true;
  polarPreview=null;
  $("polarFiles").value="";$("polarFiles").disabled=false;
  $("polarFileInfo").textContent="Ei valittua tiedostoa";
  $("polarProgress").hidden=true;$("polarProgressText").textContent="";
  $("polarPreview").hidden=true;$("polarPreview").textContent="";
  $("polarSave").hidden=true;$("polarSave").disabled=true;
  $("polarScan").disabled=true;$("polarRepairSports").disabled=true;$("polarCancel").hidden=true;
}
function polarMergeBase(data){return {...data,daily:data.daily.filter(x=>!isDemo(x,"daily")),workouts:data.workouts.filter(x=>!isDemo(x,"workouts"))}}
function polarSummary(result,stats){
  const n=result.stats,c=n.coverage;
  if(result.repairSportsOnly)return [
    "Paketista löytyi harjoituksia: "+result.workouts.length,
    "Laji tunnistettiin: "+n.recognizedSports,
    "Aiempiin harjoituksiin täydennettäviä lajeja: "+stats.sportUpdated,
    "Harjoituksia, joille ei löytynyt aiempaa tunnusta: "+stats.unmatchedWorkouts,
    "Lukuvirheitä: "+n.errors,
    "Vain tunnistetut lajitiedot täydennetään. Harjoitusten määrä ja muut tiedot säilyvät."
  ].join("\n");
  return [
    "Tiedostoja tarkistettu: "+n.processed+" / "+n.total,
    "Tunnistettuja päivätietueita: "+result.daily.length,
    "Tunnistettuja harjoituksia: "+result.workouts.length,
    "Uusia päiviä: "+stats.newDays+" · aiempia päiviä: "+stats.existingDays,
    "Uusia harjoituksia: "+stats.newWorkouts+" · aiempia tunnuksia: "+stats.existingWorkouts,
    "",
    "Paketista löytyi:",
    "Askelmittauksia: "+c.steps+" päivältä · täydennetään "+stats.filled.steps,
    "Harjoituksia, joiden laji tunnistettiin: "+n.recognizedSports,
    "Aiempiin harjoituksiin täydennettäviä lajeja: "+stats.sportUpdated,
    "Harjoituksia ilman tuettua kestoa: "+n.missingDuration,
    "",
    "Ohitettuja harjoitussuunnitelmia: "+n.target+" · kuntotestejä: "+n.fitness,
    "Muita tiedostoja: "+n.other+" · tuntemattomia rakenteita: "+n.unsupported,
    "Lukuvirheitä tai kokorajan ylityksiä: "+n.errors,
    "Päällekkäisiä tunnuksia tai päiviä paketissa: "+n.duplicates,
    "Ristiriitaisia arvoja (aiempi arvo säilyy): "+(n.conflicts+stats.conflicts),
    "",
    "Vain tunnistetut yhteenvedot tallennetaan. Puuttuvia mittareita ei arvioida. Saman harjoituksen tunnistus eri vientipaketeista ei ole varmaa, jos tunniste muuttuu."
  ].join("\n");
}
$("polarFiles").addEventListener("change",()=>{
  if(!deadlineCheck()||mutationBusy){clearPolarImport();return}
  polarPreview=null;$("polarPreview").hidden=true;$("polarPreview").textContent="";
  $("polarSave").hidden=true;$("polarSave").disabled=true;$("polarProgress").hidden=true;$("polarProgressText").textContent="";
  const files=Array.from($("polarFiles").files||[]);
  const mb=files.reduce((sum,f)=>sum+f.size,0)/1e6;
  $("polarFileInfo").textContent=files.length?files.length+" tiedostoa · "+Math.round(mb*10)/10+" Mt":"Ei valittua tiedostoa";
  $("polarScan").disabled=!files.length;$("polarRepairSports").disabled=!files.length;
});
$("polarCancel").addEventListener("click",()=>{if(polarTask)polarTask.cancelled=true;$("polarProgressText").textContent="Keskeytetään…"});
async function scanPolar(repairSportsOnly=false){
  if(!P||!deadlineCheck()||mutationBusy)return;
  const files=Array.from($("polarFiles").files||[]);if(!files.length)return;
  const current=session,task={cancelled:false};polarTask=task;mutationBusy=true;polarPreview=null;
  $("polarFiles").disabled=true;$("polarScan").disabled=true;$("polarRepairSports").disabled=true;$("polarCancel").hidden=false;
  $("polarPreview").hidden=true;$("polarPreview").textContent="";$("polarSave").hidden=true;$("polarSave").disabled=true;
  $("polarProgress").hidden=false;$("polarProgress").max=1;$("polarProgress").value=0;
  $("polarProgressText").textContent="Luetaan tiedostoluetteloa…";
  const alive=()=>!task.cancelled&&session===current&&deadlineCheck();
  try{
    const result=await P.scan(files,{alive,repairSportsOnly,progress:n=>{
      if(!alive())return;
      $("polarProgress").max=Math.max(1,n.total);$("polarProgress").value=n.processed;
      $("polarProgressText").textContent="Tarkistettu "+n.processed+" / "+n.total+" tiedostoa";
    }});
    if(!alive())return;
    const merged=P.previewMerge(repairSportsOnly?current.data:polarMergeBase(current.data),result);
    polarPreview={result,record:current.record};
    $("polarPreview").textContent=polarSummary(result,merged.stats);
    $("polarPreview").hidden=false;
    const hasData=repairSportsOnly?merged.stats.sportUpdated>0:!!(result.daily.length||result.workouts.length);
    $("polarSave").hidden=!hasData;$("polarSave").disabled=!hasData;
    $("polarProgressText").textContent=hasData?"Tiedostot luettu. Tallenna löytyneet tiedot.":repairSportsOnly?"Täydennettäviä lajeja ei löytynyt. Mitään ei tallennettu.":"Yhtään tuettua tietuetta ei löytynyt. Mitään ei tallennettu.";
  }catch(err){
    if(session===current)$("polarProgressText").textContent=task.cancelled?"Tarkistus keskeytetty. Mitään ei tallennettu.":"Tarkistus epäonnistui: "+(err?.message||"Tiedostoa ei voi lukea.");
  }finally{
    if(polarTask===task){polarTask=null;mutationBusy=false;
      if(session===current){$("polarFiles").disabled=false;$("polarScan").disabled=false;$("polarRepairSports").disabled=false;$("polarCancel").hidden=true}
    }
  }
}
$("polarScan").addEventListener("click",()=>scanPolar(false));
$("polarRepairSports").addEventListener("click",()=>scanPolar(true));
$("polarSave").addEventListener("click",async()=>{
  if(!deadlineCheck()||mutationBusy||!polarPreview)return;
  const current=session,preview=polarPreview;
  if(!V.sameRecord(current.record,preview.record)){clearPolarImport();toast("Tietokanta muuttui. Tarkista paketti uudelleen.");return}
  if(!confirm(preview.result.repairSportsOnly?"Täydennetäänkö aiempien harjoitusten lajit? Muut tiedot eivät muutu.":"Tallennetaanko tunnistetut Polar-yhteenvedot paikalliseen salattuun tietokantaan? Aikaisempia ristiriitaisia arvoja ei korvata."))return;
  if(session!==current||!deadlineCheck())return;
  mutationBusy=true;$("polarSave").disabled=true;$("polarScan").disabled=true;$("polarRepairSports").disabled=true;
  try{
    const merged=P.previewMerge(preview.result.repairSportsOnly?current.data:polarMergeBase(current.data),preview.result);
    if(await saveData(merged.data,current)){clearPolarImport();toast(preview.result.repairSportsOnly?"Harjoitusten lajit täydennetty.":"Polar-historiatiedot tallennettu salattuna.")}
  }catch(err){if(session===current)toast("Tallennus epäonnistui: "+(err?.message||"Tuntematon virhe."))}
  finally{mutationBusy=false;if(session===current&&polarPreview){$("polarSave").disabled=false;$("polarScan").disabled=false;$("polarRepairSports").disabled=false}}
});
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
