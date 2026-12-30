
/* Карточка награды за новую рамку */
(()=>{
const F={'Искра':['spark','#ff7a2a','Первое сообщение в чате'],'Серебряный знак':['silver','#c4d6ee','50 сообщений в чате'],'Золотая корона':['gold','#ffc933','100 сообщений в чате'],'Королевская печать':['royal','#ff6b57','250 сообщений в чате'],'Легенда союза':['legend','#ffa23a','500 сообщений в чате'],'Неоновый импульс':['neon','#3dffa6','10 изображений'],'Призма':['prism','#c58bff','25 изображений'],'Северное сияние':['aurora','#6fffd2','50 изображений'],'Зомби-режим':['zombie','#7ddc55',''],'Повелитель нежити':['undead','#a070ff',''],'Ночной дозор':['moon','#8fa8ff',''],'Ледяной боец':['frost','#9fe4ff','Участие в 5 событиях'],'Гроза событий':['storm','#7fb6ff','Участие в 10 событиях'],'Титан союза':['titan','#ff8a4a','Участие в 20 событиях'],'Божественная':['test','#b04dff','Только для владельца'],'Лучшему тестировщику':['tester','#e9b23c','Лучшему тестировщику']};
const RE=/Поздравляем, «(.+)» открыл\S* рамку «([^»]+)»/;
const mk=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!==undefined)e.textContent=x;return e};
function show(card,title,nick,done){
  if(document.querySelector('.awx,#frameReveal,dialog[open]'))return;
  const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  const color=card.style.getPropertyValue('--aw');
  const o=mk('div','awx'),cv=mk('canvas'),box=mk('div','awx-box'),hero=mk('div','awx-hero');
  o.dataset.tier=card.dataset.tier;o.dataset.scene=card.dataset.scene;
  o.style.setProperty('--aw',color);o.setAttribute('role','dialog');o.setAttribute('aria-label',tx('Новая рамка')+': '+title);
  const slam=mk('div','awx-slam');slam.append(card.querySelector('.ava').cloneNode(true));
  hero.append(mk('span','awx-rays'),mk('span','awx-ring'),mk('span','awx-ring two'),slam);
  const name=mk('h2','awx-name');Array.from(title).forEach((c,i)=>{const l=mk('span','',c===' '?'\u00a0':c);l.style.setProperty('--letter-delay',1050+i*29+'ms');name.append(l)});
  const hail=mk('button','awx-hail',tx('🎉 Поздравить').replace(/🎉/gu,'').trim()),close=mk('button','awx-close',tx('Закрыть'));hail.type=close.type='button';
  box.append(mk('p','awx-kicker',tx('Новая рамка')),hero,name,mk('p','awx-nick',nick));
  for(const c of ['em','.aw-next']){const x=card.querySelector(c);if(x)box.append(mk('p',c==='em'?'awx-why':'awx-goal',x.textContent))}
  box.append(hail,close);o.append(cv,mk('span','awx-flash'),box);document.body.append(o);
  let raf=0,ended=false,ac;const trigger=card.querySelector('.aw-stage');
  const escape=e=>{if(e.key==='Escape')end()};
  function end(){if(ended)return;ended=true;cancelAnimationFrame(raf);document.removeEventListener('keydown',escape);ac?.close?.().catch(()=>{});o.remove();trigger?.focus({preventScroll:true});done&&done()}
  document.addEventListener('keydown',escape);close.focus({preventScroll:true});
  close.onclick=end;o.onclick=e=>{if(e.target===o||e.target===cv||e.target===box)end()};
  hail.onclick=()=>{end();card.querySelector('.aw-hail')?.click()};
  
  if(calm)return;
  const tier=Number(card.dataset.tier)||1;
  const g=cv.getContext('2d'),W=innerWidth,H=innerHeight,D=Math.min(1.5,devicePixelRatio||1),R=Math.random,T=6.2832;
  cv.width=W*D;cv.height=H*D;g.scale(D,D);
  let cx=W/2,cy=H*.4;
  const sparks=[],confetti=[],waves=[];
  const gather=Array.from({length:40+20*tier},()=>({a:R()*T,d:120+R()*320,s:1+R()*2.5,w:R()*.35}));
  const embers=Array.from({length:14+8*tier},()=>({x:R()*W,y:R()*H,v:.6+R()*2,s:.8+R()*2.2,f:R()*9}));
  const boom=(x,y,n,power,col)=>{for(let i=0;i<n;i++){const a=R()*T,v=(.25+R())*power;sparks.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,l:1,f:.009+R()*.015,s:1+R()*2.5,c:R()<.25?'#fff':col})}};
  const COLORS=[color,'#ffffff','#ffd45e','#ff4d8d','#4de1ff'];

  const tone=(type,a,b,len,vol,d=0)=>{try{if(localStorage.getItem('sound')==='off')return;ac||=new(window.AudioContext||window.webkitAudioContext)();ac.resume();const t=ac.currentTime+d,o=ac.createOscillator(),v=ac.createGain();o.type=type;o.frequency.setValueAtTime(a,t);o.frequency.exponentialRampToValueAtTime(b,t+len);v.gain.setValueAtTime(vol,t);v.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(v).connect(ac.destination);o.start(t);o.stop(t+len)}catch(e){}};
  tone('sawtooth',60,900,.9,.06);tone('sine',120,35,.9,.5,.95);[523,659,784,1047,1319].forEach((f,i)=>tone('triangle',f,f,.6,.14,1.2+i*.09));
  const orb=(x,y,r,col,al)=>{g.globalAlpha=al;const q=g.createRadialGradient(x,y,0,x,y,r);q.addColorStop(0,'#fff');q.addColorStop(.3,col);q.addColorStop(1,'transparent');g.fillStyle=q;g.beginPath();g.arc(x,y,r,0,T);g.fill()};
  const bolt=(a,r1,r2)=>{g.beginPath();for(let i=0;i<=7;i++){const r=r1+(r2-r1)*i/7,an=a+(i%7?(R()-.5)*.3:0);i?g.lineTo(cx+Math.cos(an)*r,cy+Math.sin(an)*r):g.moveTo(cx+Math.cos(an)*r,cy+Math.sin(an)*r)}
    g.globalAlpha=.45;g.strokeStyle=color;g.lineWidth=7;g.stroke();g.globalAlpha=1;g.strokeStyle='#fff';g.lineWidth=1.6;g.stroke()};
  const t0=performance.now();let prev=t0,hit=false,nextFire=1900,nextBolt=0;
  cv.parentNode.querySelector('.awx-hero').onclick=()=>{boom(cx,cy,90,10,color);waves.push({t:performance.now()-t0});tone('triangle',500,1500,.25,.15);navigator.vibrate?.(30)};
  const frame=now=>{
    if(!o.isConnected||ended)return;
    if(now-t0>4200){g.clearRect(0,0,W,H);return}
    const t=now-t0,k=Math.min(3,(now-prev)/16.7);prev=now;
    const r=hero.getBoundingClientRect();cx=r.left+r.width/2;cy=r.top+r.height/2;
    g.globalCompositeOperation='source-over';g.clearRect(0,0,W,H);g.globalCompositeOperation='lighter';
    if(t<950){
      const p=t/950;orb(cx,cy,20+p*p*90+R()*8,color,.3+p*.7);
      for(const q of gather){const e=Math.max(0,Math.min(1,(p-q.w)/(1-q.w))),d=q.d*(1-e*e*e),a=q.a+e*3.5;g.globalAlpha=e;g.strokeStyle=color;g.lineWidth=q.s;g.beginPath();g.moveTo(cx+Math.cos(a)*d,cy+Math.sin(a)*d);g.lineTo(cx+Math.cos(a-.12)*(d+18*e),cy+Math.sin(a-.12)*(d+18*e));g.stroke()}
      if(p>.45)for(let i=0;i<3;i++)bolt(R()*T,10,60+p*120);
    }else{
      if(!hit){hit=true;boom(cx,cy,45+25*tier,12,color);waves.push({t},{t:t+130},{t:t+280});for(let i=0;i<12+12*tier;i++)confetti.push({x:cx,y:cy,vx:(R()-.5)*17,vy:-R()*15-2,a:R()*T,s:4+R()*6,c:COLORS[i%5]});
        navigator.vibrate?.([80,40,160]);box.animate([0,1,-1,.7,-.5,.3,0].map(n=>({transform:'translate('+n*14+'px,'+(-n*9)+'px)'})),{duration:550})}
      for(const w of waves){const z=(t-w.t)/800;if(z<0||z>1)continue;const e=1-(1-z)**3;g.globalAlpha=1-z;g.strokeStyle=color;g.lineWidth=18*(1-z)+1;g.beginPath();g.arc(cx,cy,60+e*Math.max(W,H)*.6,0,T);g.stroke()}
      orb(cx,cy,130+Math.sin(t/260)*14,color,.2);
      if(t<1500)orb(cx,cy,320*(1.5-t/1000),color,(1500-t)/600);
      for(let c=0;c<tier;c++)for(let i=8;i>=0;i--){const a=(t-i*22)/(420+c*90)*(c%2?-1:1)+c*2.1,rx=104+c*14,x=cx+Math.cos(a)*rx,y=cy+Math.sin(a)*rx*(.45+c*.2);orb(x,y,11-i*.55,c===1?'#ffd45e':color,(1-i/17)*.9)}
      if(t>nextBolt){for(let i=0;i<3;i++)bolt(R()*T,72,115+R()*45);if(R()<.2)nextBolt=t+500+R()*600}
      if(tier===3&&t>nextFire){nextFire=t+550+R()*500;const col=COLORS[1+(R()*4|0)];boom(W*(.1+R()*.8),H*(.08+R()*.3),60,6,R()<.5?color:col);tone('sine',900+R()*600,200,.18,.05)}
    }
    for(const e of embers){e.y-=e.v*k;if(e.y<-5)e.y=H+5;g.globalAlpha=.35+.35*Math.sin(t/200+e.f);g.fillStyle=color;g.beginPath();g.arc(e.x+Math.sin(e.y/45+e.f)*12,e.y,e.s,0,T);g.fill()}
    for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.x+=p.vx*k;p.y+=p.vy*k;p.vx*=.955;p.vy=p.vy*.955+.11*k;p.l-=p.f*k;if(p.l<=0){sparks.splice(i,1);continue}g.globalAlpha=p.l;g.strokeStyle=p.c;g.lineWidth=p.s;g.lineCap='round';g.beginPath();g.moveTo(p.x,p.y);g.lineTo(p.x-p.vx*2.6,p.y-p.vy*2.6);g.stroke()}
    g.globalCompositeOperation='source-over';g.globalAlpha=1;
    for(const c of confetti){c.x+=c.vx*k;c.y+=c.vy*k;c.vx*=.97;c.vy=Math.min(2.6,c.vy+.3*k);c.a+=.13*k;if(t>2600&&c.y>H){c.y=-10;c.x=R()*W}g.save();g.translate(c.x+Math.sin(c.a)*4,c.y);g.rotate(c.a);g.scale(1,Math.abs(Math.cos(c.a*1.7))+.1);g.fillStyle=c.c;g.fillRect(-c.s/2,-c.s/4,c.s,c.s/2);g.restore()}
    raf=requestAnimationFrame(frame);
  };
  raf=requestAnimationFrame(frame);
}
let awardSeen;try{awardSeen=JSON.parse(localStorage.getItem('awShow'));if(!Array.isArray(awardSeen))awardSeen=[]}catch(_){awardSeen=[]}
const awardIds=new WeakMap();
const awardWatch=window.IntersectionObserver?new IntersectionObserver((entries,ob)=>{
  for(const entry of entries){
    const stage=entry.target,card=stage.closest('.award'),id=awardIds.get(stage);
    if(!card?.isConnected){ob.unobserve(stage);continue}
    if(!entry.isIntersecting||document.hidden)continue;
    ob.unobserve(stage);if(awardSeen.includes(id))continue;
    awardSeen=[...awardSeen,id].slice(-100);
    try{localStorage.setItem('awShow',JSON.stringify(awardSeen))}catch(_){}
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)card.classList.add('aw-arrived');
  }
},{threshold:.6}):null;
function ceremony(a,card,ava,nick){
  const id=a.closest('.msg')?.dataset.id||nick,title=card.querySelector('strong').textContent;
  const stage=mk('div','aw-stage');ava.before(stage);stage.append(ava);
  const hail=mk('button','aw-hail',tx('🎉 Поздравить').replace(/🎉/gu,'').trim());hail.type='button';
  hail.onclick=()=>{const i=document.querySelector('#cf [name=body]');if(!i)return;const text='@'+nick+' '+tx('поздравляю с новой рамкой! 🎉');if(!i.value.includes(text))i.value=(i.value?i.value+' ':'')+text;i.dispatchEvent(new Event('input',{bubbles:true}));i.focus()};
  const share=mk('button','aw-share','Поделиться в личку');share.type='button';
  share.onclick=e=>{e.stopPropagation();if(window.openForwardSheet)window.openForwardSheet('Карточка награды Syndicate · '+title+'\nУчастник: '+nick+'\n'+(card.querySelector('em')?.textContent||'Рамка открыта'))};
  card.append(hail,share);
  stage.onclick=e=>{e.stopPropagation();show(card,title,nick)};
  stage.tabIndex=0;stage.setAttribute('role','button');stage.setAttribute('aria-label',tx('Повторить')+' · '+title);
  stage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();stage.click()}};
  if(awardSeen.includes(id)||window.chatCtx?.data()?.nick===nick||!awardWatch)return;
  awardIds.set(stage,id);awardWatch.observe(stage);
}
function dress(a){
  if(a.querySelector(':scope>.award'))return;
  const node=[...a.childNodes].find(n=>RE.test(n.textContent));if(!node)return;
  const [,nick,title]=node.textContent.match(RE),f=F[title];if(!f)return;
  const card=mk('div','award'),ava=mk('div','ava f-'+f[0]);card.style.setProperty('--aw',f[1]);
  const style=window.FrameReveal?.describe(f[0])||{tier:1,scene:'forge'};card.dataset.tier=style.tier;card.dataset.scene=style.scene;
  const photo=[...document.querySelectorAll('#log .msg:not(.system)')].find(r=>[...(r.querySelector('.who')?.childNodes||[])].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim()===nick)?.querySelector('.ava img');
  ava.append(photo?photo.cloneNode():mk('span','',Array.from(nick)[0].toUpperCase()));
  card.append(mk('small','',tx('Новая рамка')),ava,mk('strong','',tx(title)),mk('span','aw-nick',nick));
  if(f[2])card.append(mk('em','',tx(f[2])));
  const track=[['Искра','Серебряный знак','Золотая корона','Королевская печать','Легенда союза'],['Неоновый импульс','Призма','Северное сияние'],['Ледяной боец','Гроза событий','Титан союза']].find(x=>x.includes(title));
  if(track){const next=track[track.indexOf(title)+1];card.append(mk('span','aw-next',next?tx('Следующая цель')+': «'+tx(next)+'», '+tx(F[next][2]):tx('Это высшая рамка на этом пути 👑')))}
  if(node.nodeType===1)node.classList.add('award-src');else{const s=mk('span','award-src',node.textContent);node.replaceWith(s)}
  a.prepend(card);a.closest('.msg')?.classList.add('has-award');
  ceremony(a,card,ava,nick);
}
const log=document.getElementById('log');
if(log){
  const scan=node=>{
    if(node.nodeType!==1)return;
    if(node.matches('article.frame-announcement'))dress(node);
    else node.querySelectorAll('article.frame-announcement').forEach(dress);
  };
  new MutationObserver(records=>{
    for(const record of records){record.addedNodes.forEach(scan);for(const n of record.removedNodes)if(n.nodeType===1)n.querySelectorAll('.aw-stage').forEach(stage=>awardWatch?.unobserve(stage))}
  }).observe(log,{childList:true});
  scan(log);
}
})();
