const CACHE="polar-activity-shell-v2.7.1";
const ASSETS=["./","./index.html","./styles.css","./app.js","./reports.js","./vault.js","./polar-import.js","./v4.js","./manifest.webmanifest","./icon.svg"];
self.addEventListener("install",e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith("polar-activity-shell-")&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener("fetch",e=>{
  if(e.request.method!=="GET"||new URL(e.request.url).origin!==self.location.origin)return;
  const pathname=new URL(e.request.url).pathname;
  const allowed=ASSETS.some(p=>new URL(p,self.registration.scope).pathname===pathname);
  if(!allowed)return;
  e.respondWith(caches.open(CACHE).then(c=>c.match(e.request).then(cached=>cached||fetch(e.request).then(response=>{
    if(response.ok)c.put(e.request,response.clone());return response;
  })).catch(()=>e.request.mode==="navigate"?c.match("./index.html"):Response.error())));
});
