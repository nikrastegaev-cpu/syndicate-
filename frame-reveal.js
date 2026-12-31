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
const TIER={1:{name:'Обычная рамка',hit:1950,end:3150,n:12,dust:70,pts:260},
            2:{name:'Редкая рамка',hit:2400,end:3800,n:18,dust:130,pts:460},
            3:{name:'Легендарная рамка',hit:2950,end:4550,n:26,dust:200,pts:700}};
const queue=[];let active=null,waitTimer=0;
let app={}; // api и перевод из app-4.js: там они объявлены внутри блока и снаружи не видны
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
  if(!user)return;
  let seen=mem[user]||read(user);
  if(!seen){mem[user]=[...got];write(user,mem[user]);return} // первый запуск: старые награды не проигрываем
  mem[user]=seen;
  for(const id of got){
    if(seen.includes(id)||queue.some(q=>q.id===id&&q.user===user)||(active&&active.item.id===id))continue;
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
const canvas=(w,h=w)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return[c,c.getContext('2d')]};
function glow(color){const[c,g]=canvas(64),r=g.createRadialGradient(32,32,0,32,32,32);
  r.addColorStop(0,'#fff');r.addColorStop(.18,color);r.addColorStop(.5,color+'44');r.addColorStop(1,color+'00');
  g.fillStyle=r;g.fillRect(0,0,64,64);return c}
const sceneOf=(id,tier)=>({aurora:"aurora",titan:"citadel",test:"crown",frost:"glacier",storm:"tempest",neon:"circuit",prism:"prismatic",zombie:"reactor",undead:"crypt",moon:"lunar",royal:"palace",silver:"silverwing",tester:"circuit"})[id]||[null,"forge","tide","eclipse"][tier];
const GUIDE_SVG='<svg viewBox="0 0 64 64" aria-hidden="true"><path fill="none" stroke="#8c979e" stroke-width="2.5" stroke-linecap="round" d="M37 9V5q0-3 5-3"/><circle cx="43" cy="3" r="2" fill="#ff7148"/><rect x="17" y="39" width="30" height="22" rx="6" fill="#21262d" stroke="#68727b"/><path d="M13 44l-5 9 5 5m38-14 5 9-5 5" fill="none" stroke="#3b424d" stroke-width="6" stroke-linecap="round"/><rect x="8" y="9" width="48" height="34" rx="7" fill="#272c33" stroke="#939ba2" stroke-width="2"/><rect x="13" y="14" width="38" height="24" rx="4" fill="#0b1014" stroke="#090b0d" stroke-width="1.5"/><path class="fr-eyes" fill="#ff6943" d="M21 23h7v4h-7zm15 0h7v4h-7z"/><path fill="none" stroke="#f55c36" stroke-width="1.5" stroke-linecap="round" d="M28 31h8"/><circle cx="32" cy="51" r="5" fill="none" stroke="#b8c2c8" stroke-width="1.8"/><path stroke="#b8c2c8" stroke-width="1.8" d="M28 56l8-10"/></svg>';

/* ---------- звук ---------- */
// Polar patches share their boundary vertices at lock. The alpha contour also
// forms the walls of each relief, including the cutout around the portrait.
function relief(surface,image){
 const gl=surface.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true});
 if(!gl)return null;
 const program=gl.createProgram();
 function compile(type,src){
  const shader=gl.createShader(type);gl.shaderSource(shader,src);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);gl.deleteShader(shader);
 }
 compile(gl.VERTEX_SHADER,`
 attribute vec4 point;
 uniform mediump float time;
 uniform vec4 view;
  uniform float tilt;
 varying vec2 uv;
 varying float shade;
 void main(){
  uv=point.xy*.5+.5;
  float slot=point.w;
  float angle=(slot+.5)*.52359878;
  vec2 axis=vec2(cos(angle),sin(angle));
  float delay=abs(slot-5.5)*.05;
  float k=1.-smoothstep(.10+delay,.725+delay,time);
  float turn=k*(1.32+.25*sin(slot*13.));
  vec2 q=point.xy-axis*.65;
  float x=dot(q,axis);
  float z=point.z*cos(turn)-x*sin(turn);
  vec2 p=point.xy+axis*(x*(cos(turn)-1.)+point.z*sin(turn)+k*(.32+.1*cos(slot)));
  float spin=k*1.04+.3*(1.-smoothstep(0.,1.,time));
  p=mat2(cos(spin),sin(spin),-sin(spin),cos(spin))*p;
  z+=k*(.7+1.6*sin(slot*7.));
  float yaw=tilt+.78*(1.-smoothstep(0.,1.,time));
  vec3 world=vec3(p.x*cos(yaw)+z*sin(yaw),p.y,z*cos(yaw)-p.x*sin(yaw));
  float w=1.-world.z*.23;
  gl_Position=vec4(view.xy*w+world.xy*view.zw,-world.z*.18,w);
  shade=point.z<0.? .24 : .68+.32*cos(turn+yaw)+abs(tilt)*.48*pow(max(0.,cos(p.x*4.+tilt*7.)),8.);
 }`);
 compile(gl.FRAGMENT_SHADER,`
 precision mediump float;
 uniform sampler2D art;
 uniform mediump float time;
 varying vec2 uv;
 varying float shade;
 void main(){
  vec4 c=texture2D(art,uv);
  if(c.a<.05)discard;
  float sweep=1.-smoothstep(.0,.105,abs(uv.x+.38*uv.y-(time-1.)*3.2));
  gl_FragColor=vec4(c.rgb*shade+sweep*vec3(.39,.46,.54),c.a);
 }`);
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const [map,ctx]=canvas(256);ctx.drawImage(image,0,0,256,256);
 const pixels=ctx.getImageData(0,0,256,256).data,vertices=[];
 const steps=24,rows=56;
 for(let s=0;s<12;s++){
  const sample=(a,b)=>{
   const angle=(s+a/steps)*TAU/12,r=b/rows,x=r*Math.cos(angle),y=r*Math.sin(angle);
   const i=4*(Math.floor((x+1)*128)+256*Math.floor((y+1)*128));
   return [x,y,.024+(pixels[i+1]||0)*.00011,s,(pixels[i+3]||0)>52];
  };
  const emit=(a,b,c)=>{for(const p of [a,b,c])vertices.push(p[0],p[1],p[2],p[3])};
  const wall=(a,b)=>{const u=[a[0],a[1],-.085,s],v=[b[0],b[1],-.085,s];emit(a,b,u);emit(u,b,v)};
  for(let a=0;a<steps;a++)for(let b=0;b<rows;b++){
   const p=sample(a,b),q=sample(a+1,b),r=sample(a+1,b+1),t=sample(a,b+1);
   if(p[4]!==t[4])wall(p,q);
   if(p[4]!==q[4]||a===0)wall(p,t);if(a===steps-1)wall(q,r);
   emit(p,q,r);emit(r,t,p);
  }
 }
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'point');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,4,gl.FLOAT,false,0,0);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
 for(const key of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,key,gl.CLAMP_TO_EDGE);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
 gl.enable(gl.DEPTH_TEST);gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 const tilt=gl.getUniformLocation(program,'tilt'),time=gl.getUniformLocation(program,'time'),view=gl.getUniformLocation(program,'view'),count=vertices.length/4;
 return {draw(t,x,y,size,w,h,angle){
  gl.uniform1f(tilt,angle);
  gl.viewport(0,0,surface.width,surface.height);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform1f(time,t);gl.uniform4f(view,2*x/w-1,1-2*y/h,size/w,-size/h);
  gl.drawArrays(gl.TRIANGLES,0,count);
 },dispose(){gl.deleteTexture(tex);gl.deleteBuffer(buffer);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext()}};
}
let audio;
function unlock(){
 try{
  if(localStorage.getItem('sound')==='off')return;
  audio=(typeof ac!=='undefined'&&ac)||audio||new (window.AudioContext||window.webkitAudioContext)();
  if(audio.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
document.addEventListener('click',e=>{if(e.target.closest?.('button')&&!audio&&typeof ac==='undefined')unlock()},{capture:true});
function sound(tier,hit){
  try{
    unlock();const ac=audio;if(!ac||localStorage.getItem('sound')==='off'||ac.state!=='running')return null;
    ac.resume();const bus=ac.createGain();bus.gain.value=.5;bus.connect(ac.destination);const n=ac.currentTime;
    const tone=(type,f0,f1,at,len,vol,attack=.02)=>{const o=ac.createOscillator(),v=ac.createGain();o.type=type;
      o.frequency.setValueAtTime(f0,n+at);o.frequency.exponentialRampToValueAtTime(f1,n+at+len);
      v.gain.setValueAtTime(.001,n+at);v.gain.exponentialRampToValueAtTime(vol,n+at+attack);v.gain.exponentialRampToValueAtTime(.001,n+at+len);
      o.connect(v).connect(bus);o.start(n+at);o.stop(n+at+len+.05)};
    const h=hit/1000;

    const rush=(at,len,from,to,vol)=>{
      const src=ac.createBufferSource(),filter=ac.createBiquadFilter(),v=ac.createGain();
      const buf=ac.createBuffer(1,Math.ceil(ac.sampleRate*len),ac.sampleRate),data=buf.getChannelData(0);
      for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;
      src.buffer=buf;filter.type='bandpass';filter.frequency.setValueAtTime(from,n+at);filter.frequency.exponentialRampToValueAtTime(to,n+at+len);
      v.gain.setValueAtTime(0,n+at);v.gain.linearRampToValueAtTime(vol,n+at+len*.28);v.gain.exponentialRampToValueAtTime(.001,n+at+len);
      src.connect(filter).connect(v).connect(bus);src.start(n+at)
    };
    rush(0,h*.53,130,3200,.42);tone('sine',96,42,0,h*.5,.35);
    rush(h*.44,h*.56,5200,250,.26);
    for(let i=0;i<6;i++){
      const at=h*(.75+i*.05);rush(at,.09,2200,360,.32);
      tone('triangle',960+i*71,240,at,.075,.075,.003)
    }
    tone('sine',165,40,h,.76,.62);rush(h,.96,620,74,.64);
    for(const f of [883,1930,3125])tone('sine',f,f*.994,h+.03,1+tier*.53,.055,.008);
    return bus;
  }catch(_){return null}
}

/* ---------- оболочка ---------- */
const CSS=`
#frameReveal{position:fixed;inset:0;width:100%;height:100%;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;overflow:hidden;background:transparent;color:#fff;z-index:2147483601;touch-action:none;overscroll-behavior:contain;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent}
#frameReveal::backdrop{background:transparent}
#frameReveal canvas{position:absolute;inset:0;width:100%;height:100%}
#frameReveal .fr-guide{position:absolute;top:calc(-35px - 8px);left:50%;translate:-50% 0;display:flex;align-items:center;gap:6px;max-width:100%;padding:0 10px 0 3px;border:1px solid #b5d5fc44;border-radius:22px;background:#0b1528;color:#eff6ff;white-space:nowrap;font-size:12px;line-height:1.2}
#frameReveal .fr-guide svg{display:block;width:34px;height:34px;flex:none}
#frameReveal.is-done .fr-guide{opacity:1;transform:none}
@media(prefers-reduced-motion:no-preference){#frameReveal.is-done .fr-guide svg{animation:fr-salute .54s cubic-bezier(.16,1,.3,1) .18s both}#frameReveal.is-done .fr-eyes{transform-origin:32px 33px;animation:fr-blink .22s ease .9s both}}
@keyframes fr-salute{0%{transform:translateY(4px) rotate(-13deg)}55%{transform:translateY(-3px) rotate(7deg)}100%{transform:none}}
@keyframes fr-blink{50%{transform:scaleY(.12)}}
@media(max-height:650px){#frameReveal .fr-guide{top:-29px}#frameReveal .fr-guide svg{width:24px;height:24px}}
@media(orientation:landscape) and (max-height:560px){#frameReveal .fr-guide{position:static;translate:none;width:max-content;margin:0 auto 4px}}
#frameReveal .fr-info{position:absolute;left:0;right:0;bottom:calc(20px + env(safe-area-inset-bottom,0px));margin:auto;width:min(360px,calc(100% - 36px));text-align:center;text-shadow:0 2px 14px #000}
#frameReveal .fr-info>*{opacity:0;transform:translateY(14px);transition:opacity .7s,transform .9s cubic-bezier(.16,1,.3,1)}
#frameReveal.is-named .fr-tier,#frameReveal.is-named .fr-name,#frameReveal.is-named .fr-goal,#frameReveal.is-done .fr-actions{opacity:1;transform:none}
#frameReveal .fr-tier{font-size:13px;font-weight:700;color:var(--hi)}
#frameReveal .fr-name{margin:6px 0 8px;font-size:clamp(26px,8vw,36px);line-height:1.1;font-weight:900;color:#fff;transition-delay:.12s}
#frameReveal .fr-goal{font-size:14px;line-height:1.4;color:#c9d2e3;transition-delay:.3s}
#frameReveal .fr-actions{display:grid;gap:8px;margin-top:18px;visibility:hidden}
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
  let assets=null;
  try{assets=await load(artUrl(item.id))}catch(_){}
  if(active!==me)return;
  if(!assets)assets=medal(lo,hi);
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
  
  goal.setAttribute('aria-live','polite');
  root.append(cv,top,info);document.body.append(root);
  const back=document.activeElement;back?.blur?.();
  if(root.showModal){root.showModal();root.focus()}else root.setAttribute('open','');
  if(!item.preview){const s=mem[item.user];if(s&&!s.includes(item.id)){s.push(item.id);write(item.user,s)}}

  const css=getComputedStyle(document.documentElement);
  const sceneColors={bg:css.getPropertyValue('--bg').trim()||'#10151d',card:css.getPropertyValue('--card').trim()||'#1b232e',surface:css.getPropertyValue('--surface2').trim()||'#273341'};
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const lite=(navigator.hardwareConcurrency||4)<=4||(navigator.deviceMemory||8)<=4;
  let W,H,R,CX,CY,dpr;
  const resize=()=>{dpr=Math.min(devicePixelRatio||1,lite?1.5:2);W=root.clientWidth||innerWidth;H=root.clientHeight||innerHeight;
    cv.width=W*dpr;cv.height=H*dpr;
    const wide=W>H&&H<=560,room=wide?H-60:Math.max(110,info.offsetTop-top.offsetHeight-36);
    R=Math.min(W*(wide?.42:tier===3?.91:.88),room*.89,490);CX=wide?W*.27:W/2;CY=wide?H*.54:info.offsetTop-room*.51};
  resize();const fit=()=>{resize();if(calm||done){cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}};addEventListener('resize',fit);
  const layer=node('canvas','fr-relief');layer.setAttribute('aria-hidden','true');
  let mesh=null;
  if(!calm)try{mesh=relief(layer,assets)}catch(e){root.dataset.reliefError='1';console.warn('Frame relief',e)}
  if(mesh){
   cv.after(layer);
   layer.addEventListener('webglcontextlost',()=>{layer.hidden=true;mesh=null;root.dataset.renderer='canvas'},{once:true});
  }
  root.dataset.renderer=mesh?'webgl':'canvas';
  const spr=glow(lo),ice=glow(hi);
  const dust=Array.from({length:lite?75:150},()=>[rnd(-1,1),rnd(-1,1),rnd(.1,1),rnd(0,TAU)]);
  const avatar=document.querySelector('#ava img');
  const {bg,card,surface}=sceneColors;
  const seed=[...item.id].reduce((a,c)=>a+c.charCodeAt(0),0);
  // Cache the cut brass leaves of the shutter. Their hub slides along
  // a spiral track while the camera passes through the aperture.
  const [leaf,b]=canvas(640,384);
  b.translate(4,4);
  const metal=b.createLinearGradient(0,0,50,300);
  [surface,card,bg,surface,bg].forEach((c,i)=>metal.addColorStop(i/4,c));
  b.fillStyle=metal;b.beginPath();b.moveTo(0,0);b.lineTo(630,0);b.lineTo(630,380);b.lineTo(480,380);b.closePath();b.fill();
  b.strokeStyle=hi;b.lineWidth=2;b.stroke();b.fillStyle=lo;b.fillRect(45,5,320,4);
  for(let i=0;i<38;i++){b.globalAlpha=i%4?.28:.78;b.fillRect(100+12*i,18,3,i%4?7:22)}
  for(const r of [90,100,188,270,275,302,415,420,426]){
   b.beginPath();b.arc(0,0,r,.12,.65);b.strokeStyle=r===275?hi:surface;b.lineWidth=r===275?5:3;b.stroke()
  }
  function paint(ms,h){
   const t=ms/T.hit,open=out(seg(t,.08,.54)),lock=out(seg(t,.55,1)),hit=Math.exp(-Math.abs(h)/190);
   const size=R*(.91+.09*lock+.055*hit),radius=size*.5;
   g.save();g.fillStyle=bg;g.fillRect(0,0,W,H);g.translate(CX,CY);
   const ring=(r,color,width,alpha=1,a=0,z=TAU)=>{
    g.globalAlpha=clamp(alpha);g.beginPath();g.arc(0,0,r,a,z);g.strokeStyle=color;g.lineWidth=width;g.stroke()
   };
   const halo=(im,x,y,w,height,alpha)=>{g.globalAlpha=clamp(alpha);g.drawImage(im,x-w/2,y-height/2,w,height)};
   halo(ice,0,-radius*.6,R*3,R*2.7,.32);halo(spr,0,radius*.7,R*2.2,R*1.1,.4);
   g.save();g.scale(radius,radius);
   // Vanishing points and reflected light in the gallery.
   for(const side of [-1,1]){
    g.save();g.scale(side,1);
    for(let i=7;i>=0;i--){
     const x=.66+Math.pow(.86,i)*(.95-.23*open),y=1.08+2*(x-1);
     g.globalAlpha=.68;g.fillStyle=card;g.fillRect(x,-5,.08,y+5);
     g.fillStyle=surface;g.fillRect(x+.03,-5,.028,y+5);
     g.fillStyle=hi;g.fillRect(x,-5,.006,y+5);
     g.globalAlpha=.28;g.save();g.translate(x,y);g.rotate(-.64);g.fillRect(0,0,.009,3);g.restore()
    }
    g.restore()
   }
   for(let j=0;j<4;j++){
    const r=1.14+j*.113;
    ring(r,surface,.058,.8);ring(r-.03,hi,.004,.52);
    for(let i=0;i<12;i++){
     const a=i*TAU/12+seed+j+ms*.00009*(j%2?1:-1);
     ring(r,j%2?hi:lo,.012,.52,a,a+.12)
    }
   }
   g.save();g.translate(0,1.12);g.scale(1,.17);
   for(let i=0;i<5;i++){ring(1.09-i*.12,card,.105);ring(1.1-i*.12,i%2?surface:hi,.018,.77)}
   if(h>0)ring(.4+h*.002,hi,.032,1-h/700);
   g.restore();g.restore();
   halo(spr,0,radius*1.12,R,.14*R,.8);
   for(const [x,y,z,a] of dust){
    const p=(z+ms*.00009)%1;
    halo(a<3?ice:spr,x*W*p,y*H*p,1+6*p,1+6*p,p*(1-p)*3);
    if(h>0&&h<1000){
     const u=out(h/1000)*z*R;halo(ice,Math.cos(a)*u,Math.sin(a)*u,5,5,1-h/1000)
    }
   }
   g.save();g.scale(radius,radius);g.rotate(open*.6);
   for(let i=0;i<10&&open<1;i++){
    g.rotate(TAU/10);g.globalAlpha=1;
    g.drawImage(leaf,open*2.4-.028,-.026,3.8,2.28)
   }
   g.restore();
   halo(ice,0,0,W*2,8+hit*85,hit+.8*Math.sin(open*Math.PI));
   const face=radius*.532*lock;
   if(face>0){
    g.save();g.scale(Math.cos(tilt),1);g.globalAlpha=lock;g.beginPath();g.arc(0,0,face,0,TAU);g.clip();
    g.fillStyle=bg;g.fillRect(-face,-face,face*2,face*2);
    if(avatar?.naturalWidth){
     const w=avatar.naturalWidth,h=avatar.naturalHeight,d=Math.min(w,h);
     g.drawImage(avatar,(w-d)/2,(h-d)/2,d,d,-face,-face,face*2,face*2)
    }else{
     halo(ice,0,0,face*3,face*3,.32);g.fillStyle=css.getPropertyValue('--text').trim()||hi;g.globalAlpha=lock;
     g.font='900 '+face+'px Georgia';g.textAlign='center';g.fillText(document.querySelector('#ava i')?.textContent?.trim().slice(0,1)||'S',0,face*.34)
    }
    g.restore()
   }
   // The final pose always uses the unmodified high-resolution artwork.
   const gpu=mesh&&((t<1.53&&!done)||tilt!==0);
   layer.hidden=!gpu;
   if(gpu){
    if(layer.width!==cv.width||layer.height!==cv.height){layer.width=cv.width;layer.height=cv.height}
    mesh.draw(t,CX,CY,size,W,H,tilt)
   }else if(t<1){
    for(let i=0;i<12;i++){
     const angle=i*TAU/12,k=1-out(seg(t,.1+Math.abs(i-5.5)*.05,1));
     g.save();g.globalAlpha=1-k;g.rotate(k*.85);g.translate(radius*k*Math.cos(angle),radius*k*Math.sin(angle));
     g.beginPath();g.moveTo(0,0);g.arc(0,0,size,angle,angle+TAU/12+.006);g.clip();
     g.drawImage(assets,-radius,-radius,size,size);g.restore()
    }
   }else{g.globalAlpha=1;g.drawImage(assets,-radius,-radius,size,size)}
   g.restore()
  }
  let start=performance.now(),raf=0,snd=calm?null:sound(tier,T.hit),named=false,done=false;
  if(calm)start-=T.end+4000;
  let lastFrame=-100,pausedAt=0,deadline=0,tilt=0,drag=null;
  if(mesh){
   const hint=node('small','fr-inspect',localStorage.getItem('lang')==='en'?'Drag to rotate':'Проведи по рамке, чтобы повернуть');
   root.append(hint);
   const redraw=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)};
   root.addEventListener('pointerdown',e=>{
    if(!mesh||!done||closing||drag||e.target.tagName!=='CANVAS'||Math.abs(e.clientY-CY)>R*.55)return;
    drag={id:e.pointerId,x:e.clientX};root.setPointerCapture(e.pointerId)
   });
   root.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    tilt=Math.max(-.84,Math.min(.84,(e.clientX-drag.x)*3/R));redraw()
   });
   root.addEventListener('lostpointercapture',e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;if(!closing)redraw()
   });
   layer.addEventListener('webglcontextlost',()=>hint.remove(),{once:true});
  }
  function showActions(){
    if(done||closing||document.hidden)return;
    clearTimeout(deadline);
    named=done=true;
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

    g.setTransform(dpr,0,0,dpr,0,0);g.globalCompositeOperation='source-over';g.globalAlpha=1;g.clearRect(0,0,W,H);

    if(!drag&&tilt){tilt*=.78;if(Math.abs(tilt)<.005)tilt=0}
    paint(ms,h);
    if(!named&&h>340){named=true;root.classList.add('is-named')}
    if(ms>=T.end)showActions()
    if(calm||(ms>T.end+1750&&(drag||!tilt))){cancelAnimationFrame(raf)}
  }
  raf=requestAnimationFrame(draw);

  // пропуск: сразу к кульминации, звук завязки глушим
  const skip=()=>{const at=performance.now()-start;if(at<T.hit-80){start=performance.now()-T.hit+80;snd?.disconnect();snd=null}
    else if(!done&&at>T.hit+900)start=performance.now()-T.end};
  let closing=false;arm();
  skipBtn.onclick=()=>{start=performance.now()-T.end-1;snd?.disconnect();snd=null;showActions()};
  if(calm)replay.remove();
  replay.onclick=()=>{
    if(use.disabled||closing)return;
    cancelAnimationFrame(raf);snd?.disconnect();snd=sound(tier,T.hit);
    drag=null;tilt=0;named=done=false;root.classList.remove('is-named','is-done');
    start=performance.now();lastFrame=-100;arm();skipBtn.focus({preventScroll:true});raf=requestAnimationFrame(draw);
  };
  const visibility=()=>{
    if(document.hidden){clearTimeout(deadline);pausedAt=performance.now();cancelAnimationFrame(raf);snd?.disconnect();snd=null}
    else if(!closing){if(pausedAt)start+=performance.now()-pausedAt;pausedAt=0;arm();cancelAnimationFrame(raf);raf=requestAnimationFrame(draw)}
  };
  document.addEventListener('visibilitychange',visibility);
  function finish(){
    if(closing)return;closing=true;
    mesh?.dispose();cancelAnimationFrame(raf);clearInterval(guard);clearTimeout(deadline);removeEventListener('resize',fit);document.removeEventListener('visibilitychange',visibility);removeEventListener('popstate',finish);
    root.style.transition=calm?'none':'opacity .25s';root.style.opacity='0';root.style.pointerEvents='none';
    setTimeout(()=>{snd?.disconnect();try{root.close()}catch(_){}root.remove();try{back?.focus?.({preventScroll:true})}catch(_){}active=null;pump()},calm?0:260);
  }
  // выход из аккаунта: сцену убираем
  const guard=setInterval(()=>{if(!item.preview&&!localStorage.getItem('code')&&!sessionStorage.getItem('code')){queue.length=0;finish()}},1000);
  addEventListener('popstate',finish);
  root.addEventListener('pointerup',e=>{if(!e.target.closest('button'))skip()});
  root.addEventListener('cancel',e=>{e.preventDefault();done?finish():skip()});
  root.addEventListener('close',finish);
  root.addEventListener('click',e=>e.stopPropagation());
  close.onclick=finish;
  use.onclick=async()=>{
    if(item.preview)return finish();
    replay.disabled=true;use.disabled=true;use.textContent=tr('Устанавливаем…');
    try{await app.use(item.id);use.textContent=tr('Рамка установлена');setTimeout(finish,800)}
    catch(_){replay.disabled=false;use.disabled=false;use.textContent=tr('Повторить');goal.textContent=tr('Не удалось установить рамку. Проверьте связь и попробуйте снова.')}
  };
}
addEventListener('visibilitychange',()=>{if(!document.hidden)pump()});
window.FrameReveal={sync,describe(id){const tier=(STYLE[id]||[1])[0];return {tier,scene:sceneOf(id,tier)}},preview(id,name,goal){if(active)return;queue.push({id,name,goal,preview:true});open(queue.pop())}};
})();
