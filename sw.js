const CACHE='syndicate-shell-v285';
const SHELL=['./','./index.html','./manifest.json?v=148','./flag.png','./syndicate-touch-icon-20261228.png','./syndicate-icon-192-20261228.png','./syndicate-icon-512-20261228.png','./syndicate-splash.jpg?v=162','./fonts/Rubik-Variable.woff2'];
// файлы приложения: без них новая версия не установится
const APP=["./index.html","./vendor/supabase-2.45.4.js","./app-4.js?v=233","./app-1.css?v=167","./app-2.css?v=158","./app-3.css?v=165","./news.css?v=4","./news.js?v=3","./polls.css?v=1","./polls.js?v=1","./rank-events.css?v=9","./rank-events.js?v=4","./frame-reveal.js?v=1","./chat-tools.css?v=8","./chat-tools.js?v=3","./app-5.js?v=164","./app-6.css?v=158","./app-7.css?v=158","./frames-v6.css?v=1","./dm.css?v=2","./chat-ui.css?v=3","./ui-polish.css?v=3","./app-8.js?v=158","./flag-wave.js?v=2","./games.js?v=2"];
const OPTIONAL_HOSTS=new Set(['cdn.jsdelivr.net','unpkg.com']);
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await Promise.all(SHELL.map(async path=>{try{const response=await fetch(path,{cache:'reload'});if(response.ok)await cache.put(new URL(path,self.registration.scope).href,response)}catch(_){}}));
    await cache.addAll(APP.map(p=>new Request(p,{cache:'reload'})));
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
    // файлы с номером версии не меняются: берём из кэша сразу
    const versioned=sameOrigin&&url.searchParams.has('v')&&request.mode!=='navigate';
    if(versioned){const hit=await cache.match(request);if(hit)return hit}
    const cached=await cache.match(request,{ignoreSearch:sameOrigin&&!versioned});
    if(request.mode==='navigate'){
      // сеть в приоритете, но если она молчит 2,5 с, открываем сохранённую версию
      const home=new URL('./index.html',self.registration.scope).href;
      const net=fetch(request.url,{cache:'no-cache',credentials:'same-origin'}).then(async res=>{if(res.ok)await cache.put(home,res.clone());return res});
      const saved=await cache.match(home);
      if(!saved)return net;
      let timer;
      const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(saved),2500)});
      const result=await Promise.race([net.then(res=>res.ok?res:saved,()=>saved),timeout]);
      clearTimeout(timer);
      return result;
    }
    try{
      const fresh=await fetch(request);
      if(fresh&&(fresh.ok||fresh.type==='opaque'))await cache.put(request,fresh.clone());
      return fresh;
    }catch(_){if(cached)return cached;throw _}
  })());
});
self.addEventListener('push',e=>{const d=e.data?e.data.json():{};e.waitUntil(self.registration.showNotification(d.title||'1st Syndicate',{body:d.body||'',icon:'syndicate-icon-192-20261228.png',tag:d.tag,renotify:!!d.tag}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w.length?w[0].focus():clients.openWindow('./')))});
