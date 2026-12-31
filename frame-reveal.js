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
const TIER={1:{name:'Обычная рамка',hit:1350,end:2550,n:12,dust:70,pts:260},
            2:{name:'Редкая рамка',hit:2050,end:3450,n:18,dust:130,pts:460},
            3:{name:'Легендарная рамка',hit:2950,end:4550,n:26,dust:200,pts:700}};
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
function orbits(g,R,ms,h,tier,lo,hi,rise){
 const power=rise*(1-seg(h,100,1450));if(power<=0)return;
 g.save();g.lineCap='round';
 for(let i=0;i<tier;i++){
  const angle=i*Math.PI/tier+ms*.00034,phase=ms*.0028*(i%2?-1:1)+i*2;
  const r=R*(.56-.15*rise+.16*seg(h,0,1000)),squash=.3+.45*rise;
  g.save();g.rotate(angle);g.scale(1,squash);
  for(let j=0;j<20;j++){
   const a=phase-j*.085;g.globalAlpha=power*(1-j/20)*.87;g.strokeStyle=i%2?lo:hi;g.lineWidth=(1-j/20)*2.6+.3;
   g.beginPath();g.arc(0,0,r,a-.09,a);g.stroke()
  }
  g.translate(Math.cos(phase)*r,Math.sin(phase)*r);g.scale(1,1/squash);g.rotate(-angle);
  g.globalAlpha=power;g.fillStyle=hi;g.beginPath();g.moveTo(0,-9);g.lineTo(3,0);g.lineTo(0,9);g.lineTo(-3,0);g.fill();g.restore()
 }
 g.restore()
}
function insignia(g,R,ms,h,tier,lo,hi,rise){
  const k=out(seg(h,0,950)),light=out(seg(ms,0,540)),angle=(1-rise)*1.3;
  g.save();
  g.globalCompositeOperation='source-over';
  const metal=g.createLinearGradient(-R*.4,-R*.36,R*.4,R*.36);
  [lo,'#fff8df',hi,lo,'#fff9e9',hi].forEach((c,i)=>metal.addColorStop(i/5,c));
  const radius=R*(.31+.095*rise+.026*k);
  g.lineWidth=1;g.strokeStyle=metal;g.fillStyle=metal;
  const polygon=pts=>{g.beginPath();for(const [x,y] of pts)g.lineTo(x,y);g.closePath();g.fill()};
  if(tier>1&&h>0){
    for(const sign of [-1,1]){
      g.save();g.scale(sign,1);
      const n=tier===3?7:4;
      for(let j=0;j<n;j++){
        const f=out(seg(h,80+j*64,780+j*64));
        if(!f)continue;
        g.save();g.rotate(-.97+j*.145+(1-f)*.55);g.scale(R,R);
        const length=(tier===3?.64:.52)-j*.023;
        g.globalAlpha=.87*f;
        polygon([[.29,0],[.4,-.052],[length*f+.29*(1-f),-.105],[.435,.016]]);
        g.fillStyle='#100e24';g.globalAlpha=.57*f;
        polygon([[.32,0],[length*f+.29*(1-f),-.105],[.425,.009]]);
        g.restore()
      }
      g.restore()
    }
  }
  g.rotate(angle);
  for(let i=0;i<2;i++){
    g.globalAlpha=(i?.26:.6)*light;g.beginPath();g.arc(0,0,radius+i*7,0,TAU);g.stroke()
  }
  for(let j=0;j<72;j++){
    g.rotate(TAU/72);g.globalAlpha=(j%6?.38:.93)*light;
    if(j%6)g.fillRect(-.5,radius+2,1,j%3?3:8);
    else {const s=j%18?4:8;polygon([[0,radius-s],[-s*.52,radius],[0,radius+s],[s*.52,radius]])}
  }
  if(h<0){
    const s=R*(.11+.018*Math.sin(rise*10))*(1-seg(rise,.8,1));
    g.rotate(-angle);g.scale(s,s);g.globalAlpha=light;
    polygon([[0,-1.25],[.72,0],[0,1.25],[-.72,0]]);
    g.fillStyle=lo;polygon([[0,-1.25],[0,.1],[-.72,0]]);
    g.fillStyle='#fffbea';polygon([[0,-1.25],[.72,0],[0,.1]]);
    g.fillStyle='#100925';g.globalAlpha=.55*light;polygon([[0,.1],[.72,0],[0,1.25]])
  }
  g.restore()
}

const canvas=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
function glow(color){const[c,g]=canvas(64),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'#fff');r.addColorStop(.18,color);r.addColorStop(.5,color+'44');r.addColorStop(1,color+'00');
  g.fillStyle=r;g.fillRect(0,0,64,64);return c}
function prepare(img,id,T,color){
  const S=400,[art,g]=canvas(S);g.drawImage(img,0,0,S,S);
  let pts=[];
  try{
    const d=g.getImageData(0,0,S,S);
    for(let i=0;i<9000&&pts.length<T.pts;i++){const x=rnd(0,S)|0,y=rnd(0,S)|0;if(d.data[(y*S+x)*4+3]>180)pts.push([x,y])}
  }catch(_){}
  // осколки: клинья вокруг центра отверстия, каждый обрезан по своим границам
  const cx=200,cy=188,shards=[],N=T.n;
  for(let i=0;i<N;i++){
    const a=i/N*TAU-Math.PI/2,b=a+TAU/N+.012,poly=[[cx,cy]];
    for(let j=0;j<=4;j++){const q=a+(b-a)*j/4;poly.push([cx+Math.cos(q)*320,cy+Math.sin(q)*320])}
    const xs=poly.map(p=>Math.max(0,Math.min(S,p[0]))),ys=poly.map(p=>Math.max(0,Math.min(S,p[1])));
    const x=Math.min(...xs)|0,y=Math.min(...ys)|0,w=Math.ceil(Math.max(...xs))-x,h=Math.ceil(Math.max(...ys))-y;
    const[c,k]=canvas(Math.max(1,w),Math.max(1,h));
    k.translate(-x,-y);k.beginPath();poly.forEach((p,n)=>n?k.lineTo(...p):k.moveTo(...p));k.clip();k.drawImage(art,0,0);
    shards.push({c,x,y,a:(a+b)/2,order:((i*7)%N)/N,dist:rnd(150,330),z:rnd(-.45,1.3),rot:rnd(-1.1,1.1)});
  }
  // мягкое свечение по силуэту считается один раз
  const[halo,s]=canvas(472);s.shadowColor=color;s.shadowBlur=34;s.drawImage(art,36,36);s.drawImage(art,36,36);
  return{art,full:img,shards,pts,halo};
}


/* Original stage sets: forge, tidal observatory and eclipse gate. No image assets. */
const sceneOf=(id,tier)=>({aurora:"aurora",titan:"citadel",test:"crown",frost:"glacier",storm:"tempest",neon:"circuit",prism:"prismatic",zombie:"reactor",undead:"crypt",moon:"lunar",royal:"palace",silver:"silverwing",tester:"circuit"})[id]||[null,"forge","tide","eclipse"][tier];
function stage(g,W,H,x,y,R,tier,lo,hi,ms,h,rise,calm,scene,sceneColors){
 const t=calm?0:ms*.001, progress=calm?1:rise;
 g.save();g.translate(x,y);g.scale(R,R);
 const sky=g.createRadialGradient(0,-.12,.06,0,0,Math.max(W,H)/R);
 sky.addColorStop(0,lo);sky.addColorStop(.43,sceneColors.card);sky.addColorStop(1,sceneColors.bg);
 g.fillStyle=sky;g.fillRect(-x/R,-y/R,W/R,H/R);
 const line=(points,color,width)=>{g.beginPath();points.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.strokeStyle=color;g.lineWidth=width;g.stroke()};
 const ground=(tier===1?.37:tier===2?.44:.56);
 for(let layer=0;layer<3;layer++){
  g.beginPath();g.moveTo(-2,3);
  for(let i=0;i<=24;i++){const a=i/6-2;
   const wave=Math.sin(i*(tier===1?1.9:.75)+layer*2+t*(layer+1)*.25);
   g.lineTo(a,ground+.12*layer+wave*(tier===1?.08:.04)+Math.cos(a*7+t*.18)*.07)}
  g.lineTo(2,3);g.closePath();g.fillStyle=[sceneColors.surface,sceneColors.card,sceneColors.bg][layer];g.fill();
 }
 g.globalAlpha=.46;
 if(scene==='aurora'){
  for(let layer=0;layer<5;layer++){
   g.beginPath();
   for(let j=0;j<=32;j++){const a=j/12-1.34,b=-.43+layer*.085+Math.sin(j*.24+t*.8+layer*.35)*.19;
    j?g.lineTo(a,b):g.moveTo(a,b)}
   g.strokeStyle=layer%2?hi:lo;g.lineWidth=.016-layer*.002;g.stroke();
  }
  for(let j=0;j<20;j++){const a=Math.sin(j*79)*1.3,b=-.7+Math.sin(j*27)*.35;g.fillStyle=hi;g.fillRect(a,b,.006,.006)}
 }else if(scene==='citadel'||scene==='crown'){
  const opening=(1-progress)*.3;
  for(const sign of [-1,1]){
   g.save();g.scale(sign,1);g.translate(opening,0);
   for(let j=0;j<4;j++){const a=.39+j*.13;
    line([[a,.43],[a,-.25-j*.1],[a+.08,-.42-j*.1],[a+.15,-.25-j*.1],[a+.15,.43]],j%2?lo:hi,.006)}
   g.restore();
  }
  const arms=scene==='crown'?7:5;
  for(let i=0;i<arms;i++){const a=i/arms*TAU+t*.12;
   g.save();g.rotate(a);line([[0,-.52],[.04,-.61],[0,-.71],[-.04,-.61],[0,-.52]],hi,.006);g.restore()}
  if(scene==='crown'){g.beginPath();g.arc(0,0,.68,0,TAU);g.lineWidth=.005;g.strokeStyle=lo;g.stroke()}
 }else if(scene==='glacier'||scene==='prismatic'||scene==='silverwing'){
  for(const sign of [-1,1]){g.save();g.scale(sign,1);
   for(let j=0;j<7;j++){const a=.32+j*.15,b=-.8+Math.sin(j*1.7)*.16,shift=(1-progress)*.38;
    g.beginPath();g.moveTo(a+shift,.8);g.lineTo(a+.08+shift,b);g.lineTo(a+.25+shift,b+.24);g.lineTo(a+.32+shift,.8);g.closePath();
    g.fillStyle=(j%2?lo:hi)+'19';g.fill();g.strokeStyle=j%2?lo:hi;g.lineWidth=.004;g.stroke();
    line([[a+.08+shift,b],[a+.15+shift,.8]],hi,.002);
   }g.restore();}
 }else if(scene==='tempest'||scene==='circuit'){
  for(const sign of [-1,1]){g.save();g.scale(sign,1);
   for(let j=0;j<6;j++){const a=.38+j*.13,k=.12*Math.sin(j*4);
    line([[a,.9],[a,k-.14],[a+.14,k-.26],[a+.14,-.69],[a+.24,-.79]],j%2?hi:lo,.006);
    g.fillStyle=hi;g.fillRect(a+.23,-.8,.02,.02);
   }g.restore();}
  if(scene==='tempest'){g.globalAlpha=.18+.22*(1+Math.sin(t*5))/2;
    for(let j=0;j<3;j++){const a=.67+j*.21;line([[-a,-.9],[-a+.11,-.51],[-a-.04,-.31],[-a+.18,.01]],hi,.008);line([[a,-.85],[a-.13,-.45],[a+.02,-.26],[a-.12,.04]],hi,.008)}}
 }else if(scene==='reactor'||scene==='crypt'){
  for(const sign of [-1,1]){g.save();g.scale(sign,1);
   for(let j=0;j<5;j++){const a=.42+j*.17;line([[a,.78],[a,-.32],[a+.04,-.49],[a+.15,-.6],[a+.2,-.48],[a+.2,.78]],j%2?hi:lo,.006)}
   g.restore();}
  for(let j=0;j<7;j++){g.beginPath();g.ellipse(0,.35+j*.055,.7+j*.14,.12+j*.026,0,0,TAU);g.strokeStyle=lo;g.lineWidth=.004;g.stroke()}
 }else if(scene==='lunar'||scene==='palace'){
  for(let j=0;j<5;j++){g.beginPath();g.arc(0,-.07,.62+j*.16,Math.PI,TAU);g.strokeStyle=j%2?hi:lo;g.lineWidth=.005;g.stroke()}
  for(const sign of [-1,1]){g.save();g.scale(sign,1);
   for(let j=0;j<4;j++){const a=.58+j*.18;line([[a,.8],[a,-.08],[a+.07,-.15],[a+.14,-.08],[a+.14,.8]],hi,.004)}
   g.restore();}
  for(let j=0;j<12;j++){const a=Math.sin(j*71)*1.3,b=-.65+Math.cos(j*47)*.3;g.fillStyle=hi;g.fillRect(a,b,.006,.006)}
 }else if(tier===1){
  for(let i=-5;i<=5;i++){line([[i*.047,.36],[i*.33,1.3]],lo,.003)}
  for(let i=0;i<6;i++){const k=((i/6+t*.24)%1)**2;line([[-1.8,.36+k*.94],[1.8,.36+k*.94]],hi,.002)}
  for(let i=0;i<14;i++){const k=(i*.307+t*.8)%1,a=Math.sin(i*81)*.85;
   line([[a,.65-k*.78],[a+.018,.71-k*.78]],i%2?lo:hi,.003)}
 }else if(tier===2){
  for(let i=0;i<5;i++){
   g.beginPath();for(let j=0;j<=32;j++){const a=j/12-1.34,b=.12+i*.07+Math.sin(j*.24+t+i*.45)*(.08+i*.012);j?g.lineTo(a,b):g.moveTo(a,b)}
   g.strokeStyle=i%2?lo:hi;g.lineWidth=.004;g.stroke();
  }
  g.rotate(-.27+Math.sin(t*.6)*.16);
  for(let i=0;i<3;i++){g.beginPath();g.ellipse(0,0,.52+i*.1,.19+i*.04,0,0,TAU);g.lineWidth=.003;g.strokeStyle=i===1?hi:lo;g.stroke()}
 }else{
  const open=(1-progress)*.38;
  for(const side of [-1,1]){
   g.save();g.scale(side,1);g.translate(open,0);
   for(let i=0;i<4;i++){const k=i*.10;
    line([[.15+k,-.86],[.48+k,-.52],[.55+k,.06],[.35+k,.49],[.15+k,.64]],i===0?hi:lo,i===0?.010:.005)}
   g.restore();
  }
  g.beginPath();g.arc(0,-.04,.47+.10*progress,0,TAU);g.strokeStyle=hi;g.lineWidth=.003;g.stroke();
  if(!calm&&h>0&&h<1000){const k=h/1000;g.globalAlpha=(1-k)*.65;line([[-1.8,k*.7],[1.8,k*.7]],hi,.007)}
 }
 g.restore();
}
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
#frameReveal{position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:transparent;color:#fff;z-index:2147483601;touch-action:none;overscroll-behavior:contain;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#frameReveal::backdrop{background:transparent}
#frameReveal canvas{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
#frameReveal .fr-world{inset:auto}
#frameReveal.is-spatial{background:radial-gradient(ellipse at 50% 40%,#141d34,#060911 73%)}
#frameReveal.is-spatial canvas:not(.fr-world){visibility:hidden}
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
  const[tier,element,lo,hi]=STYLE[item.id]||[1,'dust','#8fb8ff','#fff'],T=TIER[tier];
  const me=active={item};
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const spatial=motion.matches?null:import('./frame-ceremony-scene.js?v=1').catch(()=>null);
  let assets=null;
  try{assets=prepare(await load(artUrl(item.id)),item.id,T,lo)}catch(_){}
  if(active!==me)return;
  if(!assets)assets=prepare(medal(lo,hi),item.id,T,lo);
  if(!item.preview&&busy()){active=null;queue.unshift(item);return pump()}
  if(!document.getElementById('frameRevealCss')){const s=node('style','',CSS);s.id='frameRevealCss';document.head.append(s)}
  const root=node('dialog','');root.id='frameReveal';root.style.setProperty('--lo',lo);root.style.setProperty('--hi',hi);
  root.setAttribute('aria-label',tr(T.name)+': '+tr(item.name));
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
  if(!item.preview){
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

  const css=getComputedStyle(document.documentElement);
  const sceneColors={bg:css.getPropertyValue('--bg').trim()||'#10151d',card:css.getPropertyValue('--card').trim()||'#1b232e',surface:css.getPropertyValue('--surface2').trim()||'#273341'};
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const lite=(navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory||8)<=4;
  let W,H,R,CX,CY,dpr,world,disposeWorld,worldToken=0;
  function stopWorld(){
    worldToken++;
    disposeWorld?.();disposeWorld=null;
    world?.remove();world=null;
    root.classList.remove('is-spatial');
  }
  function sizeWorld(){
    if(!world)return;
    const wide=W>H&&H<=560;
    const size=Math.min(R*1.4,W*(wide?.54:.97),H*.94);
    Object.assign(world.style,{left:(CX-size/2)+'px',top:(CY-size/2)+'px',width:size+'px',height:size+'px'});
  }
  function startWorld(){
    const token=++worldToken;
    spatial?.then(mod=>{
      if(!mod||token!==worldToken||done||closing||motion.matches||performance.now()-start>450)return;
      world=node('canvas','fr-world');world.setAttribute('aria-hidden','true');
      cv.after(world);sizeWorld();
      world.addEventListener('webglcontextlost',()=>{if(token===worldToken)stopWorld()},{once:true});
      disposeWorld=mod.mountFrameCeremonyScene(world,{tier,scene:root.dataset.scene,hi,lo,duration:T.end,hit:T.hit});
      if(!disposeWorld){stopWorld();return}
      root.classList.add('is-spatial');
    }).catch(()=>{if(token===worldToken)stopWorld()});
  }
  const resize=()=>{dpr=Math.min(devicePixelRatio||1,lite?1.5:2);W=root.clientWidth||innerWidth;H=root.clientHeight||innerHeight;
    cv.width=W*dpr;cv.height=H*dpr;
    const wide=W>H&&H<=560,room=wide?H-60:Math.max(110,info.offsetTop-top.offsetHeight-36);
    R=Math.min(W*(wide?.42:tier===3?.79:.86),room*.89,490);CX=wide?W*.27:W/2;CY=wide?H*.54:info.offsetTop-room*.51;sizeWorld()};
  resize();const fit=()=>{resize();if(calm||done){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}};addEventListener('resize',fit);

  const spr=glow(lo),spr2=glow(hi),white=glow('#ffffff');
  const P=(n)=>Array.from({length:Math.round(n*(lite?.6:1))},()=>({a:rnd(0,TAU),r:Math.random(),v:rnd(.3,1),s:rnd(.4,1),z:rnd(.4,1.6),p:rnd(0,1)}));
  const dust=P(T.dust),burst=P(T.dust*1.3),motes=P(T.pts);
  // лучи рисуются один раз
  const[rays,q]=canvas(512);q.translate(256,256);
  for(let i=0;i<22;i++){const a=rnd(0,TAU),w=rnd(.015,.075),gr=q.createRadialGradient(0,0,30,0,0,256);
    gr.addColorStop(0,(i%2?lo:hi)+'88');gr.addColorStop(1,lo+'00');q.fillStyle=gr;q.beginPath();q.moveTo(0,0);q.arc(0,0,256,a-w,a+w);q.fill()}
  const[lit,l]=canvas(400); // слой для скользящего блика
  const avatar=document.querySelector('#ava img');

  let start=performance.now(),raf=0,snd=calm?null:sound(tier,T.hit),named=false,done=false,hitDone=false;
  if(calm)start-=T.end+4000;
  const dot=(img,x,y,s,a)=>{if(a<=0||s<=0)return;g.globalAlpha=a>1?1:a;g.drawImage(img,x-s/2,y-s/2,s,s)};
  const bolt=(x0,y0,x1,y1,a)=>{g.globalAlpha=a;g.beginPath();g.moveTo(x0,y0);
    for(let i=1;i<9;i++){const k=i/9;g.lineTo(x0+(x1-x0)*k+rnd(-14,14),y0+(y1-y0)*k+rnd(-14,14))}g.lineTo(x1,y1);
    g.strokeStyle=lo;g.lineWidth=5;g.stroke();g.strokeStyle='#fff';g.lineWidth=1.5;g.stroke()};

  let lastFrame=-100,pausedAt=0,deadline=0,stillMesh=null;
  function showActions(){
    if(done||closing||document.hidden)return;
    clearTimeout(deadline);
    named=done=true;
    stopWorld();
    root.classList.add('is-named','is-done');
    (item.preview?close:use).focus({preventScroll:true});
  }
  function arm(){
    clearTimeout(deadline);
    if(!done&&!document.hidden)deadline=setTimeout(showActions,Math.max(0,T.end-(performance.now()-start)));
  }
  function draw(now){
    if(closing||document.hidden)return;
    if(!calm&&now-lastFrame<(lite?31:14)){raf=requestAnimationFrame(draw);return}
    lastFrame=now;
    raf=requestAnimationFrame(draw);
    const ms=Math.max(done?T.end:0,performance.now()-start),h=ms-T.hit; // h: время от кульминации
    const rise=seg(ms,T.hit*.12,T.hit),after=seg(h,0,900);
    g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,W,H);
    if(!done)fill.style.transform="scaleX("+seg(ms,0,T.end)+")";
    if(world)return;
    stage(g,W,H,CX,CY,R,tier,lo,hi,ms,h,rise,calm,root.dataset.scene,sceneColors);
    // мягкая вуаль над декорациями
    const veil=out(seg(ms,0,900));
    g.fillStyle=`rgba(3,4,10,${.55-.35*veil})`;g.fillRect(0,0,W,H);
    // камера: медленный наезд, отдача и тряска на ударе
    const push=.84+.16*inOut(seg(ms,0,T.hit))+(h>0?.11*Math.exp(-h/260)+.025*seg(h,0,3000):0);
    const shake=h>0&&h<520&&tier>1?(1-h/520)**2*(tier===3?1.8:1):0;
    g.save();g.translate(CX+Math.sin(ms/1700)*5*rise+rnd(-shake,shake),CY+Math.cos(ms/2100)*4*rise+rnd(-shake,shake));g.scale(push,push);
    g.globalCompositeOperation='lighter';
    // объёмный свет: сердцебиение в завязке, лучи после раскрытия
    const beat=ms<T.hit?Math.pow(Math.max(0,Math.sin(ms/(tier===3?170:210)*(1+rise*.6))),6):0;
    dot(spr,0,0,R*(.25+rise*1.15+beat*.3+after*.35),veil*(.18+rise*.35+beat*.3));
    const rayA=h>0?.75*Math.exp(-h/2600)+.25:seg(ms,T.hit*.55,T.hit)*.3;
    if(tier>1||h>0){const s=R*(tier===3?2.7:2.1);
      for(let i=0;i<(tier===3?2:1);i++){g.save();g.rotate((i?-1:1)*ms/(9000+i*4000));g.globalAlpha=rayA*(tier===1?.28:.49);g.drawImage(rays,-s/2,-s/2,s,s);g.restore()}}
    const yaw=calm?0:1.4*(1-inOut(seg(ms,0,T.hit*.92)))+.15*Math.sin(rise*Math.PI*2);
    if(window.FrameMesh){
      g.save();g.globalAlpha=out(seg(ms,0,320));
      if(h>=0){
        if(!stillMesh){
          const [image,ctx]=canvas(640);
          ctx.translate(320,320);FrameMesh.draw(ctx,560,tier,0,0,0,hi,lo,T.hit*.002);
          stillMesh=image;
        }
        const side=R*640/560;
        g.drawImage(stillMesh,-side/2,-side/2,side,side);
      }else FrameMesh.draw(g,R,tier,yaw,.38*Math.sin(rise*Math.PI),2.1*(1-rise),hi,lo,ms*.002);
      g.restore();
    }
    if(!window.FrameMesh||h>0)insignia(g,R,ms,h,tier,lo,hi,rise);
    if(!calm)orbits(g,R,ms,h,tier,lo,hi,rise);
    // пылинки с глубиной
    for(const p of dust){const y=((p.r-ms*.000035*p.v*p.z)%1+1)%1-.5;
      dot(spr2,Math.cos(p.a)*W*.55*p.s+Math.sin(ms/900+p.a)*8,y*H*1.1,4+9*p.z*p.z*p.s,veil*.5*(.5+.5*Math.sin(ms/300+p.a*9)))}
    // световые линии, стягивающиеся в центр
    if(ms<T.hit){g.lineCap='round';
      for(let i=0;i<tier*7;i++){const p=burst[i],k=(ms/(1100-rise*500)+p.p)%1,r=R*(1.5-1.35*k*k),r2=r+R*(.05+.3*k*rise);
        g.globalAlpha=rise*k*(1-k)*2.6;g.strokeStyle=i%2?lo:hi;g.lineWidth=1+p.s;g.beginPath();g.moveTo(Math.cos(p.a)*r,Math.sin(p.a)*r);g.lineTo(Math.cos(p.a)*r2,Math.sin(p.a)*r2);g.stroke()}}
    const u=R/400; // пиксели исходной картинки -> экран
    // искры собираются в силуэт
    if(h<250){const pts=assets.pts;
      for(let i=0;i<pts.length&&i<motes.length;i++){const p=motes[i],k=inOut(seg(ms,T.hit*(.18+p.p*.35),T.hit*(.62+p.p*.33)));
        if(!k&&ms<T.hit*.18)continue;
        const tx=(pts[i][0]-200)*u,ty=(pts[i][1]-188)*u,sw=(1-k)*(1-k),r=R*(.5+p.r*.8),a=p.a+sw*3+ms/2600;
        dot(i%3?spr:spr2,tx+(Math.cos(a)*r-tx)*(1-k),ty+(Math.sin(a)*r-ty)*(1-k),(5+p.s*7)*(1+sw),seg(ms,T.hit*.15,T.hit*.4)*(1-seg(h,0,250))*(.35+.55*k))}}
    // осколки прилетают из глубины
    if(h<0){for(const s of assets.shards){
        const from=T.hit*(.42+s.order*.34),k=seg(ms,from,from+T.hit*.24);if(!k)continue;
        const e=k*k*(3-2*k),f=1-e,z=1/(1+s.z*f),scene=root.dataset.scene;
        const angle=s.a+f*(scene==='prismatic'||scene==='lunar'?1.7:scene==='tempest'?-1.35:0);
        const dx=Math.cos(angle)*s.dist*f*(scene==='glacier'?.35:1),dy=Math.sin(angle)*s.dist*f+(scene==='glacier'?-180*f:scene==='reactor'?100*f:0);
        const mx=s.x+s.c.width/2-200,my=s.y+s.c.height/2-188;
        g.save();g.translate((mx+dx)*u*z,(my+dy)*u*z);g.rotate(s.rot*f);g.scale(u*z,u*z);
        g.globalCompositeOperation='source-over';g.globalAlpha=clamp(k*2.2);g.drawImage(s.c,-s.c.width/2,-s.c.height/2);
        const flare=seg(k,.7,1)*(1-seg(ms,from+T.hit*.24,from+T.hit*.36)); // вспышка при стыковке
        g.globalCompositeOperation='lighter';g.globalAlpha=Math.max(f*.6,flare*.8);g.drawImage(s.c,-s.c.width/2,-s.c.height/2);g.restore()}}
    else{ // готовая рамка
      const float=Math.sin(h/1100)*4,pop=1+.09*Math.exp(-h/220)*Math.cos(h/95);
      g.save();g.translate(0,float);g.scale(pop,pop);
      g.globalAlpha=.55+.4*Math.exp(-h/500)+.08*Math.sin(h/600);g.imageSmoothingEnabled=true;g.drawImage(assets.halo,-236*u,-224*u,472*u,472*u);
      g.globalCompositeOperation='source-over';
      { // тёмная глубина внутри кольца, чтобы лучи не выжигали центр
        const hole=g.createRadialGradient(0,0,0,0,0,104*u);hole.addColorStop(0,'#05060cf2');hole.addColorStop(.75,'#080a14d9');hole.addColorStop(1,'#080a1400');
        g.globalAlpha=seg(h,100,800);g.fillStyle=hole;g.beginPath();g.arc(0,0,104*u,0,TAU);g.fill()}
      if(avatar&&avatar.complete&&avatar.naturalWidth){const r=102*u,m=Math.min(avatar.naturalWidth,avatar.naturalHeight);
        g.save();g.globalAlpha=out(seg(h,60,780));g.beginPath();g.arc(0,0,r,0,TAU);g.clip();
        g.drawImage(avatar,(avatar.naturalWidth-m)/2,(avatar.naturalHeight-m)/2,m,m,-r,-r,r*2,r*2);g.restore()}
      if(!avatar?.naturalWidth){
        const initial=Array.from(document.querySelector('#profileNick')?.textContent?.trim()||'✦')[0];
        g.globalAlpha=seg(h,150,720);g.fillStyle=hi;g.font='800 '+(R*.18)+'px system-ui';g.textAlign='center';g.textBaseline='middle';g.fillText(initial,0,0);
      }
      g.globalAlpha=1;g.drawImage(assets.full,-200*u,-188*u,R,R);
      // раскалённый металл остывает, затем по нему проходит блик
      g.globalCompositeOperation='lighter';g.globalAlpha=Math.exp(-h/240);g.drawImage(assets.full,-200*u,-188*u,R,R);
      const sweep=(h-450)/980;
      if(sweep>0&&sweep<1){l.globalCompositeOperation='source-over';l.clearRect(0,0,400,400);l.drawImage(assets.art,0,0);
        l.globalCompositeOperation='source-in';const x=-200+sweep*800,gr=l.createLinearGradient(x-90,0,x+90,140);
        gr.addColorStop(0,'#fff0');gr.addColorStop(.5,'#ffffffcc');gr.addColorStop(1,'#fff0');l.fillStyle=gr;l.fillRect(0,0,400,400);
        g.globalAlpha=1;g.drawImage(lit,-200*u,-188*u,R,R)}
      g.restore();g.globalCompositeOperation='lighter';
    }
    g.save();
    if(h>140){
      g.beginPath();g.rect(-W*2,-H*2,W*4,H*4);g.moveTo(99*u,0);g.arc(0,0,99*u,0,TAU,true);g.clip('evenodd');
    }
    // характер конкретной рамки
    const power=h>0?1:seg(ms,T.hit*.4,T.hit)*.7;
    for(let i=0;i<14*tier&&power>0;i++){const p=motes[i],k=(ms/(1500+p.v*1500)+p.p)%1,a=p.a,r=R*.4,fade=power*Math.sin(k*Math.PI);
      const x=Math.cos(a)*r,y=Math.sin(a)*r;
      if(element==='fire')dot(spr,x+Math.sin(k*7+a)*12,y-k*R*.4,(1-k)*26*p.s+4,fade);
      else if(element==='snow')dot(white,x*1.4+Math.sin(k*5+a)*18,y-R*.2+k*R*.5,4+9*p.s,fade*.8);
      else if(element==='smoke')dot(spr,x*(1+k*.3),R*.34-k*R*.55,R*.16*(.5+k),fade*.22);
      else if(element==='stars'||element==='prism'){const s=8+22*p.s*fade,px=x*(1+p.r*.6),py=y*(1+p.r*.6);
        g.globalAlpha=fade;g.fillStyle=element==='prism'?`hsl(${a*57+ms/20},100%,75%)`:hi;g.fillRect(px-s/2,py-.6,s,1.2);g.fillRect(px-.6,py-s/2,1.2,s);dot(spr2,px,py,s*.6,fade)}
      else if(element==='volt')dot(i%2?spr:spr2,Math.cos(a+ms/500)*r*1.12,Math.sin(a+ms/500)*r*1.12,6+12*p.s,fade);
      else dot(spr2,x*(1+k*.5),y*(1+k*.5),4+10*p.s,fade)}
    if(element==='bolt'&&power>0&&(ms%520<160||Math.abs(h)<300))
      for(let i=0;i<tier+1;i++){const a=rnd(0,TAU),b=a+rnd(.5,1.4),r=R*.39;bolt(Math.cos(a)*r,Math.sin(a)*r,Math.cos(b)*r*1.15,Math.sin(b)*r*1.15,power)}
    // кульминация
    if(h>0){
      if(!hitDone){hitDone=true;if(!calm)try{navigator.vibrate?.(tier===3?[60,50,140]:tier===2?[40,40,60]:35)}catch(_){}}
      for(let w=0;w<tier;w++){const k=seg(h,w*260,w*260+1100);if(k&&k<1){g.globalAlpha=(1-k)**2;g.strokeStyle=w%2?lo:hi;g.lineWidth=14*(1-k)+1;g.beginPath();g.arc(0,0,R*(.3+out(k)*(1+w*.25)),0,TAU);g.stroke()}}
      // осколки света: быстрый разлёт, замедление, оседание
      const s=h/1000;
      for(const p of burst){const d=R*(.3+(1-Math.exp(-s*3))*(.3+p.v*p.v*1.2)*(.6+tier*.2)),x=Math.cos(p.a)*d,y=Math.sin(p.a)*d+s*s*16*p.z;
        dot(p.r>.5?spr:spr2,x,y,(4+14*p.s*p.z)*Math.exp(-s*.25),Math.exp(-s*(.55+p.p)))}
      // анаморфный блик
      const a=Math.exp(-h/(230*tier))+.07;g.globalAlpha=clamp(a);
      g.drawImage(spr2,-W*.9,-R*.022,W*1.8,R*.044);g.globalAlpha=clamp(a*.6);g.drawImage(white,-W*.6,-R*.008,W*1.2,R*.016);
      if(tier===3){g.globalAlpha=clamp(Math.exp(-h/600));g.drawImage(spr,-R*.03,-H*.7,R*.06,H*1.4)}
    }
    g.restore();
    g.restore();
    // Виньетка и вспышка
    g.globalCompositeOperation='source-over';g.globalAlpha=veil;
    const v=g.createRadialGradient(CX,CY,R*.5,CX,CY,Math.max(W,H)*.85);v.addColorStop(0,'#0000');v.addColorStop(1,'#000d');g.fillStyle=v;g.fillRect(0,0,W,H);
    if(h>-70&&h<600&&!calm){g.globalAlpha=(h<0?1+h/70:Math.exp(-h/(90+tier*25)))*(.16+tier*.045);g.fillStyle=tier===1?hi:'#fff';g.fillRect(0,0,W,H)}
    g.globalAlpha=1;
    if(!named&&h>340){named=true;root.classList.add('is-named')}
    if(ms>=T.end)showActions()
    if(calm||done){cancelAnimationFrame(raf)}
  }
  raf=requestAnimationFrame(draw);

  let closing=false;me.dismiss=finish;arm();startWorld();
  skipBtn.onclick=()=>{start=performance.now()-T.end-1;snd?.disconnect();snd=null;showActions()};
  if(calm)replay.remove();
  replay.onclick=()=>{
    if(use.disabled||closing)return;
    cancelAnimationFrame(raf);snd?.disconnect();snd=sound(tier,T.hit);
    named=done=hitDone=false;root.classList.remove('is-named','is-done');
    start=performance.now();lastFrame=-100;arm();startWorld();skipBtn.focus({preventScroll:true});raf=requestAnimationFrame(draw);
  };
  const visibility=()=>{
    if(document.hidden){clearTimeout(deadline);pausedAt=performance.now();cancelAnimationFrame(raf);snd?.disconnect();snd=null}
    else if(!closing){if(pausedAt)start+=performance.now()-pausedAt;pausedAt=0;arm();cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
  };
  document.addEventListener('visibilitychange',visibility);
  const reduce=()=>{if(motion.matches&&!done)skipBtn.click()};
  motion.addEventListener?.('change',reduce);
  function finish(){
    if(closing)return;closing=true;
    stopWorld();snd?.disconnect();snd=null;
    motion.removeEventListener?.('change',reduce);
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
