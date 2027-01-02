/* Сцена получения новой рамки. Подключается ДО app-4.js; глобалы приложения берёт только в момент вызова. */
(()=>{
'use strict';
// тир (1 обычная, 2 редкая, 3 легендарная), стихия, два цвета
const STYLE={
 spark:[1,'fire','#ff7a1f','#ffd27a'],silver:[1,'dust','#8fb8ff','#f2f7ff'],neon:[1,'volt','#d245ff','#3fe6ff'],
 zombie:[1,'smoke','#7dff2e','#d8ff7a'],frost:[1,'snow','#45a8ff','#e6faff'],
 gold:[2,'rays','#ffb414','#fff0b0'],royal:[2,'dust','#e0242f','#ffd27a'],prism:[2,'prism','#7aa8ff','#ff8fd8'],
 moon:[2,'stars','#5b6cff','#cfe0ff'],storm:[2,'bolt','#2f7bff','#d6ecff'],undead:[2,'smoke','#9a5cff','#c9b8ff'],
 tester:[2,'dust','#e9b23c','#fff3c4'],
 legend:[3,'rays','#ffb43a','#c58bff'],aurora:[3,'rays','#ffcf4a','#fff6c8'],titan:[3,'fire','#ff6a1f','#e8eefc'],test:[3,'prism','#b04dff','#ffe9b0']
};
const TIER={1:{name:'Обычная рамка',hit:1350,end:2550,n:8,dust:18},
            2:{name:'Редкая рамка',hit:2050,end:3450,n:10,dust:28},
            3:{name:'Легендарная рамка',hit:2950,end:4550,n:14,dust:40}};
// Registration values are normalized to the authored portrait render.
const filmAsset=(stem,profile)=>({
 mp4:'assets/ceremony/'+stem+'.mp4',webm:'assets/ceremony/'+stem+'.webm',
 poster:'assets/ceremony/'+stem+'-final.webp',y:.5,...profile
});
const FILMS={
 legend:filmAsset('legend-forged',{portraitRadius:.225,impact:2.92,portraitAt:2.92,portraitEnd:3.28,overlayFrame:true}),
 frost:filmAsset('frost-crystallized',{duration:3.6,portraitRadius:.235,impact:2.52,portraitAt:2.70,portraitEnd:3.02,edgeShade:'#06111a'}),
 spark:filmAsset('spark-forged',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#140a08'}),
 neon:filmAsset('neon-optic',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#0a0920'}),
 silver:filmAsset('silver-assembly',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#080d19'}),
 zombie:filmAsset('zombie-growth',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#070e0b'}),
 prism:filmAsset('prism-refraction',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#0d091b'}),
 moon:filmAsset('moon-watch',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#050917'}),
 royal:filmAsset('royal-seal',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#14060e'}),
 titan:filmAsset('titan-rivet',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#0a0f17'}),
 storm:filmAsset('storm-conductor',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#040c19'}),
 undead:filmAsset('undead-runes',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#0e0816'}),
 gold:filmAsset('gold-coronation',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#150c08'}),
 aurora:filmAsset('aurora-sweep',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#051116'}),
 tester:filmAsset('tester-calibration',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#0c100d'}),
 test:filmAsset('test-radiance',{duration:3.2,portraitRadius:.248,artScale:.98,artY:.46875,impact:2.27,portraitAt:2.34,portraitEnd:2.66,edgeShade:'#110719'})
};
const FILM_ASPECT=9/16;
const queue=[];let active=null,waitTimer=0;
let app={}, currentUser; // api и перевод из app-4.js: там они объявлены внутри блока и снаружи не видны
const WORDS={'Пропустить':['Пропустити','Skip'],'Повторить':['Повторити','Replay'],'Просмотр':['Перегляд','Preview'],'Новая рамка':['Нова рамка','Frame unlocked'],'Обычная рамка':['Звичайна рамка','Common frame'],'Редкая рамка':['Рідкісна рамка','Rare frame'],'Легендарная рамка':['Легендарна рамка','Legendary frame'],'Использовать':['Використати','Use'],'Закрыть':['Закрити','Close'],'Устанавливаем…':['Встановлюємо…','Applying…'],'Рамка установлена':['Рамку встановлено','Frame applied']};
const tr=s=>{const l=localStorage.getItem('lang')||(navigator.language||'ru').slice(0,2),w=WORDS[s];
  if(l==='ru')return s;if(w)return w[l==='uk'?0:1];return app.t?app.t(s):s};
const clamp=v=>v<0?0:v>1?1:v, seg=(x,a,b)=>clamp((x-a)/(b-a));
const out=k=>1-(1-k)**3, inOut=k=>k<.5?4*k*k*k:1-(-2*k+2)**3/2;
const rnd=(a,b)=>a+Math.random()*(b-a), TAU=Math.PI*2;

/* ---------- очередь и память о показанных наградах ---------- */
const key=u=>'framesSeen:'+u;
const read=u=>{try{return JSON.parse(localStorage.getItem(key(u)))}catch(_){return null}};
const write=(u,v)=>{try{localStorage.setItem(key(u),JSON.stringify(v))}catch(_){}};
const mem={};
function sync(user,got,catalog,bridge){
  app=bridge;
  if(user!==currentUser){
    queue.length=0;
    currentUser=user;
    if(active?.item.user&&active.item.user!==user){
      if(active.dismiss)active.dismiss();
      else active=null;
    }
  }
  if(!user)return;
  let seen=mem[user]||read(user);
  if(!seen){mem[user]=[...got];write(user,mem[user]);return} // первый запуск: старые награды не проигрываем
  mem[user]=seen;
  for(const id of got){
    if(seen.includes(id)||queue.some(q=>q.id===id&&q.user===user)||(active?.item.id===id&&active.item.user===user))continue;
    const m=catalog.find(x=>x[0]===id);if(m)queue.push({id,user,name:m[1],goal:m[2]});
  }
  pump();
}
function busy(){
  const s=document.getElementById('syndicate-splash');
  if(document.hidden||document.querySelector('.awx,dialog[open],.chat-message-menu')||(s&&!s.classList.contains('is-gone'))||document.getElementById('firstNickGate'))return true;
  const a=document.activeElement; // не перебиваем набор текста
  return !!(a&&/^(INPUT|TEXTAREA)$/.test(a.tagName)&&a.value);
}
function pump(){
  clearTimeout(waitTimer);
  if(active||!queue.length)return;
  if(busy()){waitTimer=setTimeout(pump,800);return}
  open(queue.shift());
}

/* ---------- ресурсы ---------- */
function artUrl(id){ // берём картинку из тех же CSS-переменных, что и сами рамки
  const p=document.createElement('i');p.className='f-'+id;p.hidden=true;document.body.append(p);
  const m=getComputedStyle(p).getPropertyValue('--art').match(/url\(\s*["']?(.*?)["']?\s*\)/);p.remove();
  return m?m[1]:null;
}
const load=src=>new Promise((ok,no)=>{
  if(!src)return no();
  const i=new Image(),timer=setTimeout(no,4000);
  i.onload=()=>{clearTimeout(timer);ok(i)};i.onerror=()=>{clearTimeout(timer);no()};i.src=src;
});
// Use a neutral medal when the actual artwork is offline.
function medal(color,hi){
  const [c,g]=canvas(400);g.translate(200,188);
  for(const [r,w] of [[120,2],[113,9],[103,2]]){
    g.strokeStyle=w===9?color:hi;g.lineWidth=w;g.beginPath();g.arc(0,0,r,0,TAU);g.stroke();
  }
  for(let i=0;i<12;i++){g.rotate(TAU/12);g.fillStyle=hi;g.beginPath();g.moveTo(0,-136);g.lineTo(7,-115);g.lineTo(0,-105);g.lineTo(-7,-115);g.fill()}
  return c;
}
// Project three independently tilted orbital paths around the assembling frame.
const canvas=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
function glow(color){const[c,g]=canvas(64),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'#fff');r.addColorStop(.18,color);r.addColorStop(.5,color+'44');r.addColorStop(1,color+'00');
  g.fillStyle=r;g.fillRect(0,0,64,64);return c}
function prepare(img,T,color){
  const S=400,[art,g]=canvas(S);g.drawImage(img,0,0,S,S);
  // осколки: клинья вокруг центра отверстия, каждый обрезан по своим границам
  const cx=200,cy=188,shards=[],N=T.n;
  for(let i=0;i<N;i++){
    const a=i/N*TAU-Math.PI/2,b=a+TAU/N+.012,poly=[[cx,cy]];
    for(let j=0;j<=4;j++){const q=a+(b-a)*j/4;poly.push([cx+Math.cos(q)*320,cy+Math.sin(q)*320])}
    const xs=poly.map(p=>Math.max(0,Math.min(S,p[0]))),ys=poly.map(p=>Math.max(0,Math.min(S,p[1])));
    const x=Math.min(...xs)|0,y=Math.min(...ys)|0,w=Math.ceil(Math.max(...xs))-x,h=Math.ceil(Math.max(...ys))-y;
    const[c,k]=canvas(Math.max(1,w),Math.max(1,h));
    k.translate(-x,-y);k.beginPath();poly.forEach((p,n)=>n?k.lineTo(...p):k.moveTo(...p));k.clip();k.drawImage(art,0,0);
    shards.push({c,x,y,a:(a+b)/2,order:((i*7)%N)/N,dist:rnd(47,110),z:rnd(.1,.75),rot:rnd(-.26,.26)});
  }
  // мягкое свечение по силуэту считается один раз
  const[halo,s]=canvas(472);s.shadowColor=color;s.shadowBlur=34;s.drawImage(art,36,36);s.drawImage(art,36,36);
  return{art,full:img,shards,halo};
}


const sceneOf=(id,tier)=>({aurora:"aurora",titan:"citadel",test:"crown",frost:"glacier",storm:"tempest",neon:"circuit",prism:"prismatic",zombie:"reactor",undead:"crypt",moon:"lunar",royal:"palace",silver:"silverwing",tester:"circuit"})[id]||[null,"forge","tide","eclipse"][tier];
const GUIDE_SVG='<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="none" stroke="#8c979e" stroke-width="2.5" stroke-linecap="round" d="M37 9V5q0-3 5-3"/><circle cx="43" cy="3" r="2" fill="#ff7148"/><rect x="17" y="39" width="30" height="22" rx="6" fill="#21262d" stroke="#68727b"/><path d="M13 44l-5 9 5 5m38-14 5 9-5 5" fill="none" stroke="#3b424d" stroke-width="6" stroke-linecap="round"/><rect x="8" y="9" width="48" height="34" rx="7" fill="#272c33" stroke="#939ba2" stroke-width="2"/><rect x="13" y="14" width="38" height="24" rx="4" fill="#0b1014" stroke="#090b0d" stroke-width="1.5"/><path class="fr-eyes" fill="#ff6943" d="M21 23h7v4h-7zm15 0h7v4h-7z"/><path fill="none" stroke="#f55c36" stroke-width="1.5" stroke-linecap="round" d="M28 31h8"/><circle cx="32" cy="51" r="5" fill="none" stroke="#b8c2c8" stroke-width="1.8"/><path stroke="#b8c2c8" stroke-width="1.8" d="M28 56l8-10"/></svg>';

/* ---------- звук ---------- */
function sound(tier,hit){
  try{
    if(localStorage.getItem('sound')==='off'||typeof ac==='undefined'||!ac)return null;
    ac.resume().catch(()=>{});
    const bus=ac.createGain(), now=ac.currentTime, impact=hit/1000;
    bus.gain.value=.45;bus.connect(ac.destination);
    function texture(offset,length,low,high,peak){
      const buffer=ac.createBuffer(1,Math.ceil(ac.sampleRate*length),ac.sampleRate);
      const data=buffer.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      const source=ac.createBufferSource(),filter=ac.createBiquadFilter(),envelope=ac.createGain(),at=now+offset;
      source.buffer=buffer;filter.type='bandpass';filter.Q.value=.7;
      filter.frequency.setValueAtTime(low,at);
      filter.frequency.exponentialRampToValueAtTime(high,at+length);
      envelope.gain.setValueAtTime(.001,at);
      envelope.gain.exponentialRampToValueAtTime(peak,at+Math.min(.08,length*.32));
      envelope.gain.exponentialRampToValueAtTime(.001,at+length);
      source.connect(filter).connect(envelope).connect(bus);source.start(at);
    }
    texture(Math.max(0,impact-.65),.64,180,1300,.25);
    texture(impact,.24+tier*.1,1000,75,.64);
    if(tier>1)texture(impact+.08,.24,4200,850,.16);
    return bus;
  }catch(_){return null}
}

/* ---------- оболочка ---------- */
const CSS=`
#frameReveal{position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:radial-gradient(ellipse at 50% 37%,#171528,#050710 70%);color:#fff;z-index:2147483601;touch-action:none;overscroll-behavior:contain;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#frameReveal::backdrop{background:transparent}
#frameReveal canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#frameReveal .fr-world{inset:auto}
#frameReveal .fr-film{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;visibility:hidden}
#frameReveal .fr-film.is-playing{visibility:visible}
#frameReveal[data-film]{background:#090f1c}
#frameReveal[data-film-edges] .fr-film{mask-image:linear-gradient(transparent var(--film-inset,0px),#000 calc(var(--film-inset,0px) + 34px),#000 calc(100% - var(--film-inset,0px) - 34px),transparent calc(100% - var(--film-inset,0px)))}
#frameReveal[data-film] .fr-actions{grid-template-columns:1fr 1.4fr 1fr;margin-top:12px}
#frameReveal[data-film] .fr-actions:not(:has(.fr-use)){grid-template-columns:1fr 1fr}
#frameReveal[data-film] .fr-actions button{font-size:clamp(12px,3.6vw,15px);min-height:44px}
#frameReveal[data-film] .fr-info{bottom:calc(12px + env(safe-area-inset-bottom,0px))}
@media(orientation:landscape) and (max-height:560px){#frameReveal[data-film] .fr-info{bottom:auto}}
#frameReveal#frameReveal .fr-actions .fr-close{transition:none}
#frameReveal#frameReveal .fr-actions .fr-close:active{scale:none}
#frameReveal .fr-guide{position:absolute;top:calc(-35px - 8px);left:50%;translate:-50% 0;display:flex;align-items:center;gap:6px;max-width:100%;padding:0 10px 0 3px;border:1px solid #b5d5fc44;border-radius:22px;background:#0b1528;color:#eff6ff;white-space:nowrap;font-size:12px;line-height:1.2}
#frameReveal .fr-guide svg{display:block;width:34px;height:34px;flex:none}
#frameReveal.is-done .fr-guide{opacity:1;transform:none}
@media(prefers-reduced-motion:no-preference){#frameReveal.is-done .fr-guide svg{animation:fr-salute .54s cubic-bezier(.16,1,.3,1) .18s both}#frameReveal.is-done .fr-eyes{transform-origin:32px 33px;animation:fr-blink .22s ease .9s both}}
@keyframes fr-salute{0%{transform:translateY(4px) rotate(-13deg)}55%{transform:translateY(-3px) rotate(7deg)}100%{transform:none}}
@keyframes fr-blink{50%{transform:scaleY(.12)}}
@media(max-height:650px){#frameReveal .fr-guide{top:-29px}#frameReveal .fr-guide svg{width:24px;height:24px}}
@media(orientation:landscape) and (max-height:560px){#frameReveal .fr-guide{position:static;translate:none;width:max-content;margin:0 auto 4px}}
#frameReveal .fr-info{position:absolute;left:0;right:0;bottom:calc(20px + env(safe-area-inset-bottom,0px));margin:auto;width:min(360px,calc(100% - 36px));text-align:center;text-shadow:0 2px 14px #000}
#frameReveal .fr-info>:not(.fr-actions){opacity:0;transform:translateY(14px);transition:opacity .7s,transform .9s cubic-bezier(.16,1,.3,1)}
#frameReveal.is-named .fr-tier,#frameReveal.is-named .fr-name,#frameReveal.is-named .fr-goal,#frameReveal.is-done .fr-actions{opacity:1;transform:none}
#frameReveal .fr-tier{font-size:13px;font-weight:700;color:var(--hi)}
#frameReveal .fr-name{margin:6px 0 8px;font-size:clamp(26px,8vw,36px);line-height:1.1;font-weight:900;color:#fff;transition-delay:.12s}
#frameReveal .fr-goal{font-size:14px;line-height:1.4;color:#c9d2e3;transition-delay:.3s}
#frameReveal .fr-actions{opacity:0;display:grid;gap:8px;margin-top:18px;visibility:hidden}
#frameReveal.is-done .fr-actions{visibility:visible}
#frameReveal button{all:unset;box-sizing:border-box;min-height:48px;border-radius:14px;text-align:center;font-weight:800;font-size:16px;cursor:pointer;text-shadow:none}
#frameReveal button:focus-visible{outline:2px solid #fff;outline-offset:2px}
#frameReveal .fr-use{background:linear-gradient(180deg,var(--hi),var(--lo));color:#10121a;box-shadow:0 0 28px -6px var(--lo)}
#frameReveal .fr-close{color:#dbe2f0;background:#ffffff14}
#frameReveal button:disabled{opacity:.6}
@media(orientation:landscape) and (max-height:560px){#frameReveal .fr-info{left:auto;right:4%;bottom:auto;top:50%;translate:0 -50%;width:min(340px,42%)}}`;
const node=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!=null)e.textContent=text;return e};

async function open(item){
  const[tier,,lo,hi]=STYLE[item.id]||[1,'dust','#8fb8ff','#ffffff'],T=TIER[tier];
  const me=active={item};
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const clip=FILMS[item.id];
  const spatial=clip||motion.matches?null:import('./frame-ceremony-scene.js?v=2').catch(()=>null);
  let assets=null;
  if(!clip){
    try{assets=prepare(await load(artUrl(item.id)),T,lo)}catch(_){}
    if(!assets)assets=prepare(medal(lo,hi),T,lo);
  }
  if(active!==me)return;
  if(!item.preview&&busy()){active=null;queue.unshift(item);return pump()}
  if(!document.getElementById('frameRevealCss')){const s=node('style','',CSS);s.id='frameRevealCss';document.head.append(s)}
  const root=node('dialog','');root.id='frameReveal';root.style.setProperty('--lo',lo);root.style.setProperty('--hi',hi);
  root.setAttribute('aria-label',tr(T.name)+': '+tr(item.name));
  if(clip)root.dataset.film=item.id;
  if(clip?.edgeShade){root.dataset.filmEdges='';root.style.backgroundColor=clip.edgeShade}
  if(item.id==='legend')root.dataset.legend='forged';
  const cv=node('canvas',''),g=cv.getContext('2d'),info=node('div','fr-info'),actions=node('div','fr-actions');
  const use=node('button','fr-use',tr('Использовать')),close=node('button','fr-close',tr('Закрыть'));
  use.type=close.type='button';actions.append(use,close);
  const goal=node('div','fr-goal',tr(item.goal));
  info.append(node('div','fr-tier',tr(T.name)),node('h2','fr-name',tr(item.name)),goal,actions);
  const top=node('div','fr-top'),skipBtn=node('button','fr-skip',tr('Пропустить'));
  skipBtn.type='button';top.append(node('span','',tr(item.preview?'Просмотр':'Новая рамка')),skipBtn);
  const replay=node('button','fr-repeat',tr('Повторить'));replay.type='button';
  actions.prepend(replay);if(item.preview)use.remove();
  const gems=node('div','fr-gems');gems.setAttribute('aria-hidden','true');
  for(let i=0;i<tier;i++)gems.append(node('i',''));
  info.prepend(gems);root.dataset.tier=tier;root.dataset.scene=sceneOf(item.id,tier);
  if(!item.preview&&!clip){
    const guide=node('div','fr-guide'), label=node('span','','Синдикаша · '+tr('Новая рамка'));
    const art=node('span','');art.innerHTML=GUIDE_SVG;
    guide.append(art,label);info.prepend(guide);
  }
  const clock=node('div','fr-clock'),fill=node('i','');clock.setAttribute('aria-hidden','true');
  clock.append(fill);top.append(clock);goal.setAttribute('aria-live','polite');
  root.append(cv,top,info);document.body.append(root);
  const back=document.activeElement;back?.blur?.();
  if(root.showModal){root.showModal();root.focus()}else root.setAttribute('open','');
  if(!item.preview){const s=mem[item.user];if(s&&!s.includes(item.id)){s.push(item.id);write(item.user,s)}}

  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const lite=(navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory||8)<=4;
  let W,H,R,CX,CY,dpr,world,disposeWorld,worldToken=0;
  function stopWorld(){
    worldToken++;
    disposeWorld?.();disposeWorld=null;
    world?.remove();world=null;
  }
  function sizeWorld(){
    if(!world)return;
    Object.assign(world.style,{left:'0',top:'0',width:W+'px',height:H+'px'});
  }
  function startWorld(){
    const token=++worldToken;
    spatial?.then(mod=>{
      if(!mod||token!==worldToken||done||closing||motion.matches||performance.now()-start>450)return;
      world=node('canvas','fr-world');world.setAttribute('aria-hidden','true');
      cv.before(world);sizeWorld();
      world.addEventListener('webglcontextlost',()=>{if(token===worldToken)stopWorld()},{once:true});
      disposeWorld=mod.mountFrameCeremonyScene(world,{tier,scene:root.dataset.scene,hi,lo,duration:T.end,hit:T.hit});
      if(!disposeWorld){stopWorld();return}
    }).catch(()=>{if(token===worldToken)stopWorld()});
  }
  const resize=()=>{dpr=Math.min(devicePixelRatio||1,lite?1.5:2);W=root.clientWidth||innerWidth;H=root.clientHeight||innerHeight;
    cv.width=W*dpr;cv.height=H*dpr;
    if(clip?.edgeShade)root.style.setProperty('--film-inset',Math.max(0,(H-W/FILM_ASPECT)/2)+'px');
    const wide=W>H&&H<=560,room=wide?H-60:Math.max(110,info.offsetTop-top.offsetHeight-36);
    R=Math.min(W*(wide?.42:tier===3?.79:.86),room*.89,490);CX=wide?W*.27:W/2;CY=wide?H*.54:info.offsetTop-room*.51;sizeWorld()};
  resize();const fit=()=>{resize();if(calm||done){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}};addEventListener('resize',fit);

  const mote=clip?null:glow(hi),dust=clip?[]:Array.from({length:T.dust},()=>({
    angle:rnd(0,TAU),radius:rnd(.22,.75),depth:rnd(.25,1),phase:rnd(0,1)
  }));
  const [lit,l]=clip?[]:canvas(400);
  const avatar=document.querySelector('#ava img');
  const portraitInitial=Array.from(document.querySelector('#profileNick')?.textContent?.trim()||'✦')[0];
  let start=performance.now(),raf=0,snd=calm||clip?null:sound(tier,T.hit),named=false,done=false,hitDone=false;
  if(calm)start-=T.end;
  let lastFrame=-100,pausedAt=0,deadline=0,film,tuneIn;
  const poster=clip?new Image():null;
  function stopFilm(){
    clearTimeout(tuneIn);
    if(!film)return;
    const video=film;film=null;
    root.classList.remove('has-frame-film');
    video.pause();video.removeAttribute('src');video.load();video.remove();
  }
  function startFilm(){
    if(!clip||motion.matches||W>H)return false;
    const video=node('video','fr-film');
    video.muted=true;video.defaultMuted=true;video.playsInline=true;video.preload='auto';
    video.setAttribute('aria-hidden','true');video.disablePictureInPicture=true;
    const source=video.canPlayType('video/mp4; codecs="avc1.64001f"')?clip.mp4:
      video.canPlayType('video/webm; codecs="vp9"')?clip.webm:null;
    if(!source)return false;
    film=video;cv.before(video);video.src=source;
    const fail=()=>{
      if(film!==video)return;
      stopFilm();
      showActions();
    };
    tuneIn=setTimeout(()=>{if(film===video&&!video.classList.contains('is-playing'))fail()},950);
    video.addEventListener('error',fail,{once:true});
    video.addEventListener('playing',()=>{
      if(film!==video||done||closing||motion.matches){if(film===video)stopFilm();return}
      clearTimeout(tuneIn);stopWorld();
      video.classList.add('is-playing');
      root.classList.add('has-frame-film');
      snd?.disconnect();snd=sound(tier,clip.impact*1000);
      start=performance.now()-video.currentTime*1000;arm();
      cancelAnimationFrame(raf);raf=requestAnimationFrame(draw);
    },{once:true});
    video.addEventListener('ended',()=>{if(film===video)showActions()},{once:true});
    video.play().catch(fail);
    return true;
  }
  function paintPortrait(radius,opacity){
    g.save();g.globalCompositeOperation='source-over';g.globalAlpha=opacity;
    g.beginPath();g.arc(0,0,radius,0,TAU);g.clip();
    const interior=g.createLinearGradient(0,-radius,0,radius);
    interior.addColorStop(0,'#1b1830');interior.addColorStop(1,'#070911');
    g.fillStyle=interior;g.fillRect(-radius,-radius,radius*2,radius*2);
    if(avatar?.complete&&avatar.naturalWidth){
      const m=Math.min(avatar.naturalWidth,avatar.naturalHeight);
      g.drawImage(avatar,(avatar.naturalWidth-m)/2,(avatar.naturalHeight-m)/2,m,m,-radius,-radius,radius*2,radius*2);
    }else{
      g.fillStyle=hi;g.font='650 '+(radius*.60)+'px system-ui';g.textAlign='center';g.textBaseline='middle';
      g.fillText(portraitInitial,0,0);
    }
    g.restore();
  }
  function filmLayout(){
    const wide=W>H&&H<=560;
    const width=Math.min(W*(wide?.52:1),H*FILM_ASPECT);
    return {width,height:width/FILM_ASPECT,x:wide?W*.27:W/2,y:(H-width/FILM_ASPECT)/2+width/FILM_ASPECT*clip.y};
  }
  function paintFilmPortrait(layout,opacity,frameOpacity,showFrame){
    if(opacity<=0)return;
    const {width,x,y}=layout;
    g.save();
    g.translate(x,y);
    paintPortrait(width*clip.portraitRadius,opacity);
    g.globalAlpha=frameOpacity;
    if(showFrame&&assets?.full){
      const artWidth=width*(clip.artScale??1);
      g.drawImage(assets.full,-artWidth/2,-artWidth*(clip.artY??.5),artWidth,artWidth);
    }
    g.restore();
  }
  function drawFilmFallback(){
    if(!done)return;
    const layout=filmLayout();
    const {width,height,x,y}=layout;
    if(poster?.naturalWidth){
      const left=x-width/2,top=y-height*clip.y;
      g.drawImage(poster,left,top,width,height);
      if(clip.edgeShade){
        const shade=g.createLinearGradient(0,top,0,top+height),fade=Math.min(.15,34/height);
        shade.addColorStop(0,clip.edgeShade);shade.addColorStop(fade,clip.edgeShade+'00');
        shade.addColorStop(1-fade,clip.edgeShade+'00');shade.addColorStop(1,clip.edgeShade);
        g.fillStyle=shade;g.fillRect(left,top,width,height);
      }
    }
    paintFilmPortrait(layout,1,1,clip.overlayFrame||!poster?.naturalWidth);
  }
  function drawFilm(){
    const time=film.currentTime;
    const opacity=done?1:out(seg(time,clip.portraitAt,clip.portraitEnd));
    const frameOpacity=done?1:out(seg(time,clip.portraitEnd,clip.portraitEnd+.18));
    paintFilmPortrait(filmLayout(),opacity,frameOpacity,clip.overlayFrame);
    if(!named&&time>=clip.impact+.12){named=true;root.classList.add('is-named')}
    if(!done){
      fill.style.transform='scaleX('+clamp(time/film.duration)+')';
      raf=requestAnimationFrame(draw);
    }
  }
  function showActions(){
    if(done||closing||document.hidden)return;
    clearTimeout(deadline);
    named=done=true;
    if(film&&!film.ended)stopFilm();
    stopWorld();
    root.classList.add('is-named','is-done');
    cancelAnimationFrame(raf);raf=requestAnimationFrame(draw);
    (item.preview?close:use).focus({preventScroll:true});
  }
  function arm(){
    clearTimeout(deadline);
    if(done||document.hidden)return;
    const playing=film?.classList.contains('is-playing');
    const end=playing?(Number.isFinite(film.duration)?film.duration*1000+180:(clip.duration||T.end/1000)*1000):T.end;
    deadline=setTimeout(showActions,Math.max(0,end-(performance.now()-start)));
  }
  function draw(now){
    if(closing||document.hidden)return;
    if(!done&&!calm&&now-lastFrame<(lite?31:14)){raf=requestAnimationFrame(draw);return}
    lastFrame=now;
    const ms=done?T.end:performance.now()-start,h=ms-T.hit;
    const arrival=inOut(seg(ms,0,T.hit)),settled=out(seg(ms,T.hit*.60,T.hit));
    g.setTransform(dpr,0,0,dpr,0,0);
    g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,W,H);
    if(film?.classList.contains('is-playing')){drawFilm();return}
    if(clip){drawFilmFallback();return}
    if(!done)fill.style.transform='scaleX('+seg(ms,0,T.end)+')';

    // Soft illumination follows the artwork even if the spatial layer is unavailable.
    const light=g.createRadialGradient(CX-R*.12,CY-R*.16,0,CX,CY,R*.95);
    light.addColorStop(0,lo+(tier===3?'5c':'47'));light.addColorStop(.48,hi+'1f');light.addColorStop(1,lo+'00');
    g.fillStyle=light;g.fillRect(0,0,W,H);

    const impact=calm||done?0:Math.exp(-Math.max(0,h)/370)*(h>=0?.028:0);
    const zoom=.84+.16*arrival+impact;
    g.save();g.translate(CX,CY+(calm||done?0:Math.sin(arrival*Math.PI)*R*.035));g.scale(zoom,zoom);
    const u=R/400;
    if(!calm&&!done){
      g.globalCompositeOperation='screen';
      for(const p of dust){
        const lift=(p.phase+ms*(.00011+p.depth*.00011))%1,spread=R*p.radius;
        const x=Math.cos(p.angle)*spread*(1+(1-arrival)*.18);
        const y=Math.sin(p.angle)*spread*.7+R*(.25-lift*.62);
        const size=2+p.depth*p.depth*7;
        g.globalAlpha=Math.sin(lift*Math.PI)*(.18+p.depth*.32);
        g.drawImage(mote,x-size/2,y-size/2,size,size);
      }
    }

    g.globalCompositeOperation='source-over';
    if(h<0){
      // Keep the authored silhouette visible while its own fragments move into place.
      g.globalAlpha=.35+.34*arrival;
      g.drawImage(assets.art,-200*u,-188*u,R,R);
      for(const s of assets.shards){
        const progress=out(seg(ms,T.hit*s.order*.28,T.hit*(.74+s.order*.26)));
        const offset=(1-progress)*s.dist*u;
        const x=(s.x+s.c.width/2-200)*u,y=(s.y+s.c.height/2-188)*u;
        g.save();g.translate(x+Math.cos(s.a)*offset,y+Math.sin(s.a)*offset);
        g.rotate(s.rot*(1-progress));g.scale(u*(1+s.z*(1-progress)*.22),u*(1+s.z*(1-progress)*.22));
        g.globalAlpha=(.38+.62*progress)*(1-settled);
        g.drawImage(s.c,-s.c.width/2,-s.c.height/2);g.restore();
      }
    }
    const portrait=out(seg(ms,T.hit*.72,T.hit+440));
    if(portrait)paintPortrait(102*u,portrait);
    if(settled){
      g.globalCompositeOperation='screen';g.globalAlpha=.23*settled;
      g.drawImage(assets.halo,-236*u,-224*u,472*u,472*u);
      g.globalCompositeOperation='source-over';g.globalAlpha=settled;
      g.drawImage(assets.full,-200*u,-188*u,R,R);
    }
    const sweep=seg(h,-100,900);
    if(!calm&&sweep>0&&sweep<1){
      l.globalCompositeOperation='source-over';l.clearRect(0,0,400,400);l.drawImage(assets.art,0,0);
      l.globalCompositeOperation='source-in';
      const x=-110+sweep*630,edge=l.createLinearGradient(x-58,0,x+58,108);
      edge.addColorStop(0,'#fff0');edge.addColorStop(.50,hi+'ad');edge.addColorStop(1,'#fff0');
      l.fillStyle=edge;l.fillRect(0,0,400,400);
      g.globalCompositeOperation='screen';g.globalAlpha=.72;g.drawImage(lit,-200*u,-188*u,R,R);
    }
    g.restore();
    if(!hitDone&&h>=0){hitDone=true;if(!calm&&!done)navigator.vibrate?.(tier===3?[30,35,50]:24)}
    if(!named&&h>160){named=true;root.classList.add('is-named')}
    if(ms>=T.end)showActions();
    if(!calm&&!done)raf=requestAnimationFrame(draw);
  }
  raf=requestAnimationFrame(draw);

  let closing=false;me.dismiss=finish;arm();startWorld();
  function repaintFilm(){
    if(done&&!closing){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
  }
  if(poster){
    poster.onload=repaintFilm;
    poster.src=clip.poster;
    avatar?.addEventListener('load',repaintFilm,{once:true});
    load(artUrl(item.id)).then(art=>{assets={full:art};repaintFilm()}).catch(()=>{});
  }
  if(!startFilm()&&clip)showActions();
  skipBtn.onclick=()=>{stopFilm();start=performance.now()-T.end-1;snd?.disconnect();snd=null;showActions()};
  if(calm)replay.remove();
  replay.onclick=()=>{
    if(use.disabled||closing)return;
    cancelAnimationFrame(raf);stopFilm();snd?.disconnect();snd=clip?null:sound(tier,T.hit);
    named=done=hitDone=false;root.classList.remove('is-named','is-done');
    start=performance.now();lastFrame=-100;arm();startWorld();
    if(!startFilm()&&clip){showActions();return}
    skipBtn.focus({preventScroll:true});raf=requestAnimationFrame(draw);
  };
  const visibility=()=>{
    if(document.hidden){film?.pause();clearTimeout(deadline);pausedAt=performance.now();cancelAnimationFrame(raf);snd?.disconnect();snd=null}
    else if(!closing){if(pausedAt)start+=performance.now()-pausedAt;pausedAt=0;if(film&&!done)film.play().catch(()=>{stopFilm();if(clip)showActions();else arm()});arm();cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
  };
  document.addEventListener('visibilitychange',visibility);
  const reduce=()=>{if(motion.matches&&!done)skipBtn.click()};
  motion.addEventListener?.('change',reduce);
  function finish(){
    if(closing)return;closing=true;
    stopFilm();stopWorld();snd?.disconnect();snd=null;
    motion.removeEventListener?.('change',reduce);
    avatar?.removeEventListener('load',repaintFilm);
    cancelAnimationFrame(raf);clearInterval(guard);clearTimeout(deadline);removeEventListener('resize',fit);document.removeEventListener('visibilitychange',visibility);removeEventListener('popstate',finish);
    root.style.transition=calm?'none':'opacity .25s';root.style.opacity='0';root.style.pointerEvents='none';
    setTimeout(()=>{snd?.disconnect();try{root.close()}catch(_){}root.remove();try{back?.focus?.({preventScroll:true})}catch(_){}active=null;pump()},calm?0:260);
  }
  // выход из аккаунта: сцену убираем
  const guard=setInterval(()=>{if(!item.preview&&!localStorage.getItem('code')&&!sessionStorage.getItem('code')){queue.length=0;finish()}},1000);
  addEventListener('popstate',finish);
  root.addEventListener('cancel',e=>{e.preventDefault();done?finish():skipBtn.click()});
  root.addEventListener('close',finish);
  root.addEventListener('click',e=>e.stopPropagation());
  close.onclick=finish;
  use.onclick=async()=>{
    if(item.preview||item.user!==currentUser||use.disabled)return;
    replay.disabled=true;use.disabled=true;use.textContent=tr('Устанавливаем…');
    try{await app.use(item.id);use.textContent=tr('Рамка установлена');setTimeout(finish,800)}
    catch(_){replay.disabled=false;use.disabled=false;use.textContent=tr('Повторить');goal.textContent=tr('Не удалось установить рамку. Проверьте связь и попробуйте снова.')}
  };
}
addEventListener('visibilitychange',()=>{if(!document.hidden)pump()});
window.FrameReveal={sync,describe(id){const tier=(STYLE[id]||[1])[0];return {tier,scene:sceneOf(id,tier)}},preview(id,name,goal){if(active)return;queue.push({id,name,goal,preview:true});open(queue.pop())}};
})();
