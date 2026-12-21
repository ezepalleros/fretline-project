'use strict';

const STATIC_CACHE_PREFIX='fretline-static-';
const STATIC_CACHE=STATIC_CACHE_PREFIX+'1.4.7-changelog-lines';

self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys
    .filter(key=>key.startsWith(STATIC_CACHE_PREFIX)&&key!==STATIC_CACHE)
    .map(key=>caches.delete(key)))));
});

self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  // HTML stays under Hosting's revalidation policy. Never intercept accounts,
  // score requests, Chorus downloads, or songs selected from disk.
  if(request.method!=='GET'||url.origin!==self.location.origin||!url.searchParams.get('v')||
     !/^\/(?:js\/|css\/).+\.(?:js|css)$/.test(url.pathname))return;
  event.respondWith(staticAsset(event));
});

async function staticAsset(event){
  const request=event.request;
  let cache;
  try{
    cache=await caches.open(STATIC_CACHE);
    const hit=await cache.match(request);
    if(hit)return hit;
  }catch{/* Private browsing or quota limits must not block the request. */}
  const response=await fetch(request);
  const type=response.headers.get('Content-Type')||'';
  if(cache&&response.ok&&/\b(?:javascript|css)\b/i.test(type)){
    event.waitUntil(cache.put(request,response.clone()).catch(()=>{}));
  }
  return response;
}
