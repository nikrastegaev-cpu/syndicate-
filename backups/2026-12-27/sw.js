const CACHE='syndicate-shell-v157';;
const SHELL=['./','./index.html','./manifest.json','./flag.png','./syndicate-icon-180.png?v=138','./fonts/Rubik-Variable.ttf'];
const OPTIONAL_HOSTS=new Set(['cdn.jsdelivr.net','unpkg.com']);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await Promise.all(SHELL.map(async path=>{try{const response=await fetch(path,{cache:'reload'});if(response.ok)await cache.put(new URL(path,self.registration.scope).href,response)}catch(_){}}));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('syndicate-shell-')&&key!==CACHE)await caches.delete(key);
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  const sameOrigin=url.origin===self.location.origin;
  const optionalExternal=OPTIONAL_HOSTS.has(url.hostname);
  if(!sameOrigin&&!optionalExternal)return;
  // Never cache private data, authentication, chat, uploads, or Supabase responses.
  if(/supabase\.co$/.test(url.hostname)||url.pathname.includes('/rest/v1/')||url.pathname.includes('/functions/v1/')||url.pathname.includes('/auth/v1/'))return;
  event.respondWith((async()=>{
    const cache=await caches.open(CACHE);
    const cached=await cache.match(request,{ignoreSearch:sameOrigin});
    if(request.mode==='navigate'){
      try{
        const fresh=await fetch(request.url,{cache:'no-store',credentials:'same-origin'});
        if(fresh&&fresh.ok)await cache.put(new URL('./index.html',self.registration.scope).href,fresh.clone());
        return fresh;
      }catch(_){return cached||await cache.match(new URL('./index.html',self.registration.scope).href)||await cache.match(new URL('./',self.registration.scope).href)}
    }
    try{
      const fresh=await fetch(request);
      if(fresh&&(fresh.ok||fresh.type==='opaque'))await cache.put(request,fresh.clone());
      return fresh;
    }catch(_){if(cached)return cached;throw _}
  })());
});
self.addEventListener('push',e=>{const d=e.data?e.data.json():{};e.waitUntil(self.registration.showNotification(d.title||'1st Syndicate',{body:d.body||'',icon:'syndicate-icon-180.png',tag:d.tag,renotify:!!d.tag}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w.length?w[0].focus():clients.openWindow('./')))});
