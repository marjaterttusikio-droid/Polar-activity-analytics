const CACHE="polar-activity-shell-v2.15.2";
const ASSETS=["./","./index.html","./styles.css?v=2.15.2","./app.js?v=2.15.2","./reports.js?v=2.15.2","./vault.js?v=2.15.2","./polar-import.js?v=2.15.2","./v4.js?v=2.15.2","./nutrition.js?v=2.15.2","./manifest.webmanifest","./icon.svg"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS.map(p=>new Request(new URL(p,self.registration.scope),{cache:"reload"})))).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("polar-activity-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;
  const pathname=new URL(e.request.url).pathname;
  const allowed=ASSETS.some(p=>new URL(p,self.registration.scope).pathname===pathname);
  if(!allowed)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request).then(cached=>cached||fetch(e.request,{cache:"reload"}).then(response=>{
    if(response.ok)c.put(e.request,response.clone());return response;
  })).catch(()=>e.request.mode==="navigate"?c.match("./index.html"):Response.error())));
});
