// shell-digest: 29ae3ddb6003755f
const CACHE='syndicate-shell-v400';
// Списки обновляются командой node tools/check-shell.mjs --sync
const APP=[
  "./index.html",
  "./theme-components.css?v=1",
  "./vendor/supabase-2.45.4.js",
  "./app-4.js?v=254",
  "./app-1.css?v=167",
  "./app-2.css?v=158",
  "./app-3.css?v=166",
  "./news.css?v=4",
  "./news.js?v=4",
  "./polls.css?v=1",
  "./polls.js?v=1",
  "./rank-events.css?v=10",
  "./rank-events.js?v=5",
  "./frame-reveal.js?v=20",
  "./chat-tools.css?v=13",
  "./chat-tools.js?v=9",
  "./app-5.js?v=165",
  "./app-6.css?v=158",
  "./app-7.css?v=158",
  "./frames-v6.css?v=9",
  "./dm.css?v=2",
  "./chat-ui.css?v=3",
  "./app-8.js?v=163",
  "./flag-wave.js?v=3",
  "./games.js?v=2",
  "./chat-v2.css?v=6",
  "./chat-v2.js?v=6",
  "./faq.css?v=2",
  "./faq.js?v=1",
  "./rewards.css?v=13",
  "./rewards.js?v=19",
  "./player-progression.css?v=2",
  "./profile-progression.js?v=3",
  "./modernization.css?v=1",
  "./vendor/lucide-subset.js?v=1",
  "./bookmarks.js?v=1",
  "./prism.css?v=4",
  "./profile-polish.js?v=4",
  "./motion.css?v=8",
  "./sindikasha-3d.js?v=5",
  "./sindikasha.js?v=10",
  "./achievement-moments.js?v=2",
  "./product-tabs.css?v=5",
  "./product-tabs.js?v=4",
  "./mobile-shell.css?v=2",
  "./alliance-home.css?v=5",
  "./sindikasha-panel.css?v=5"
];
const OPTIONAL=[
  "./outpost.webp?v=1",
  "./manifest.json?v=148",
  "./flag.png",
  "./syndicate-touch-icon-20261228.png",
  "./syndicate-icon-192-20261228.png",
  "./syndicate-icon-512-20261228.png",
  "./syndicate-icon-maskable-512.png",
  "./syndicate-splash.jpg?v=162",
  "./fonts/Rubik-Variable.woff2",
  "./assets/frame-art/legend-forged.webp",
  "./assets/ceremony/legend-forged-final.webp",
  "./assets/frame-art/frost-crystallized.webp",
  "./assets/ceremony/frost-crystallized-final.webp",
  "./assets/frame-art/spark-forged.webp",
  "./assets/ceremony/spark-forged-final.webp",
  "./assets/frame-art/neon-optic.webp",
  "./assets/ceremony/neon-optic-final.webp",
  "./assets/frame-art/silver-assembly.webp",
  "./assets/ceremony/silver-assembly-final.webp",
  "./assets/frame-art/zombie-growth.webp",
  "./assets/ceremony/zombie-growth-final.webp",
  "./assets/frame-art/prism-refraction.webp",
  "./assets/ceremony/prism-refraction-final.webp",
  "./assets/frame-art/moon-watch.webp",
  "./assets/ceremony/moon-watch-final.webp",
  "./assets/frame-art/royal-seal.webp",
  "./assets/ceremony/royal-seal-final.webp",
  "./assets/frame-art/titan-rivet.webp",
  "./assets/ceremony/titan-rivet-final.webp",
  "./assets/frame-art/storm-conductor.webp",
  "./assets/ceremony/storm-conductor-final.webp",
  "./assets/frame-art/undead-runes.webp",
  "./assets/ceremony/undead-runes-final.webp",
  "./assets/frame-art/gold-coronation.webp",
  "./assets/ceremony/gold-coronation-final.webp",
  "./assets/frame-art/aurora-sweep.webp",
  "./assets/ceremony/aurora-sweep-final.webp",
  "./assets/frame-art/tester-calibration.webp",
  "./assets/ceremony/tester-calibration-final.webp",
  "./assets/frame-art/test-radiance.webp",
  "./assets/ceremony/test-radiance-final.webp"
];
const absolute=path=>new URL(path,self.registration.scope).href;
const home=absolute('./index.html');
const WALLPAPERS=['northern','sunset','aurora','quiet_citadel','night_chart'].flatMap(key=>['','-small'].map(size=>'./art/'+key+size+'.webp?v=1'));
const files=new Set([...APP.filter(path=>path!=='./index.html'),...OPTIONAL,...WALLPAPERS,'./expedition-reward-scene.js?v=1','./frame-ceremony-scene.js?v=2'].map(absolute));
self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(APP.map(path=>new Request(absolute(path),{cache:'reload'})));
    await Promise.allSettled(OPTIONAL.map(path=>cache.add(new Request(absolute(path),{cache:'reload'}))));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys())if(key.startsWith('syndicate-shell-')&&key!==CACHE)await caches.delete(key);
    await self.clients.claim();
  })());
});

async function navigate(request){
  // Параметры входа и редиректы не должны заменять сохранённый index.html.
  const network=fetch(request,{cache:'no-cache'}).catch(()=>null);
  const saved=caches.match(home,{cacheName:CACHE}).catch(()=>null);
  let timer;
  try{
    const response=await Promise.race([network,new Promise(resolve=>{
      timer=setTimeout(()=>resolve(null),2500);
    })]);
    if(response&&response.status<500)return response;
    return await saved||await network||Response.error();
  }finally{clearTimeout(timer)}
}

async function asset(request){
  let cache;
  try{
    cache=await caches.open(CACHE);
    const hit=await cache.match(request);
    if(hit)return hit;
  }catch{/* Storage may be unavailable in private browsing. */}
  const response=await fetch(request);
  if(cache&&response.ok&&!response.redirected){
    try{await cache.put(request,response.clone())}catch{/* Quota exceeded. */}
  }
  return response;
}
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('range')||request.headers.has('authorization'))return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(request.mode==='navigate'){
    url.search='';url.hash='';
    if(url.href===home||url.href===absolute('./'))event.respondWith(navigate(request));
  }else if(files.has(url.href)){
    event.respondWith(asset(request));
  }
});
self.addEventListener('push',e=>{const d=e.data?e.data.json():{};e.waitUntil(self.registration.showNotification(d.title||'1st Syndicate',{body:d.body||'',icon:'syndicate-icon-192-20261228.png',tag:d.tag,renotify:!!d.tag}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(clients.matchAll({type:'window'}).then(w=>w.length?w[0].focus():clients.openWindow('./')))});
