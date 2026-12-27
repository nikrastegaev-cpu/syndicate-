(()=>{
const $=(t,p,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;p&&p.append(e);return e};
const get=k=>{try{return +localStorage.getItem(k)||0}catch{return 0}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
$('style',document.head,`
#gzb{display:flex;gap:12px;align-items:center;width:100%;box-sizing:border-box;margin:0 0 14px;padding:16px;border:1px solid #ffb547;border-radius:16px;background:#14281f;color:#f2ead3;font:600 17px system-ui;text-align:left}
#gz h3{font-size:14px;opacity:.7;margin:20px 0 4px}#gz .p1{background:#c9791f}#gz .p2{background:#2f6f9f}#gz .pad{height:28vh;font-size:22px}#gz .flip{transform:rotate(180deg)}#gz .mid{text-align:center;font-size:56px;margin:8px 0;min-height:70px}
#gz{position:fixed;inset:0;z-index:9999;background:#0f1f19;color:#f2ead3;overflow:auto;padding:calc(16px + env(safe-area-inset-top)) 16px 32px;font:16px system-ui;display:none}
#gz div.w{max-width:420px;margin:auto}#gz h2{font-size:28px;margin:8px 0 16px}
#gz button,#gz a.b{display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:14px;border:0;border-radius:12px;background:#24463a;color:inherit;font:600 16px system-ui;text-align:center;text-decoration:none}
#gz a.b{background:#ffb547;color:#14281f}
#gz .g{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}#gz .g button{margin:0;padding:0;aspect-ratio:1;font-size:28px}
#gz textarea{width:100%;box-sizing:border-box;height:110px;border-radius:12px;padding:10px;font-size:16px}`);
const open=$('button',null,'🎮 Игровая зона');open.id='gzb';open.type='button';
const home=document.getElementById('profileHome');home&&home.prepend(open);
const root=$('div',document.body);root.id='gz';const box=$('div',root,null,'w');
let timer,wait;
const screen=title=>{clearInterval(timer);clearTimeout(wait);box.textContent='';$('h2',box,title)};
const btn=(t,f,p=box)=>{const b=$('button',p,t);b.type='button';b.onclick=f;return b};
const back=()=>btn('Назад',menu);
function menu(){screen('Лагерь выживших');
 const ios=/iPhone|iPad|Macintosh/.test(navigator.userAgent);
 const a=$('a',box,'Открыть Tiles Survive','b');a.target='_blank';a.rel='noopener';
 a.href=ios?'https://apps.apple.com/app/id6738109752':'https://play.google.com/store/apps/details?id=com.funplus.ts.global';
 if(ios){const store=a.href;a.href='shortcuts://run-shortcut?name=Tiles';a.removeAttribute('target');
  const add=$('a',box,'Добавить запуск на iPhone','b');add.href='https://www.icloud.com/shortcuts/e59f4e70539749f9b9dcad53a5286cc5';add.target='_blank';add.rel='noopener';
  $('p',box,'Один раз нажмите эту кнопку и добавьте команду, не меняя название Tiles.');
  const s=$('a',box,'Скачать игру','b');s.href=store;s.target='_blank';s.rel='noopener'}
 if(/Android/.test(navigator.userAgent)){a.removeAttribute('target');a.href='intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.funplus.ts.global;S.browser_fallback_url='+encodeURIComponent(a.href)+';end'}
 $('h3',box,'Вдвоём на одном телефоне');btn('🗺️ Захват тайлов',capture);btn('⚡ Дуэль на реакцию',duel);
 $('h3',box,'Одному и для компании');btn('🌲 Вылазка',raid);btn('🐺 Отбей волков',wolves);btn('🎲 Жребий: кто идёт?',lot);
 btn('Вернуться в чат',()=>{clearInterval(timer);root.style.display='none'})}
function capture(){screen('Захват тайлов');
 const info=$('p',box),g=$('div',box,null,'g'),own=Array(25).fill(0);let p=1;
 const name=n=>n===1?'Оранжевый':'Синий';
 const count=n=>own.filter(x=>x===n).length;
 const bs=own.map((_,i)=>btn('',()=>{if(own[i])return;own[i]=p;
  const r=i/5|0,c=i%5;[[r-1,c],[r+1,c],[r,c-1],[r,c+1]].forEach(([y,x])=>{if(y>=0&&y<5&&x>=0&&x<5&&own[y*5+x])own[y*5+x]=p});
  p=3-p;draw()},g));
 function draw(){bs.forEach((b,i)=>b.className=own[i]?'p'+own[i]:'');const a=count(1),b=count(2);
  info.textContent=a+b<25?`Ходит ${name(p)}. Счёт ${a} : ${b}`:`Победил ${name(a>b?1:2)}! Счёт ${a} : ${b}`}
 $('p',box,'Занимайте клетки по очереди. Соседние клетки соперника переходят к вам. У кого больше в конце, тот победил.');
 draw();btn('Заново',capture);back()}
function duel(){screen('Дуэль на реакцию');let a=0,b=0,state=0;
 const top=btn('Игрок 2',()=>hit(2));top.className='p2 pad flip';
 const mid=$('div',box,'','mid');
 const bot=btn('Игрок 1',()=>hit(1));bot.className='p1 pad';
 const next=()=>{state=1;mid.textContent='⏳';wait=setTimeout(()=>{state=2;mid.textContent='🐺'},1500+Math.random()*3000)};
 function hit(n){if(!state)return;clearTimeout(wait);const w=state===2?n:3-n;w===1?a++:b++;state=0;
  top.textContent=`Игрок 2: ${b}`;bot.textContent=`Игрок 1: ${a}`;
  if(a===5||b===5){mid.textContent=a===5?'🏆 1':'🏆 2';return}
  mid.textContent='✔️ '+w;wait=setTimeout(next,1200)}
 $('p',box,'Жмите, когда появится волк. Поторопились, и очко уходит сопернику. До 5.');
 btn('Начать',()=>{if(!state&&!a&&!b)next()});btn('Заново',duel);back()}
function raid(){screen('Вылазка');
 const info=$('p',box),g=$('div',box,null,'g');let loot=0,over=false;
 const cells=Array(25).fill('').map((_,i)=>i<5?'🐺':['🪵','🥫','🪨'][i%3]);
 for(let i=24;i>0;i--){const j=Math.random()*(i+1)|0;[cells[i],cells[j]]=[cells[j],cells[i]]}
 const show=m=>info.textContent=`${m} Добыча: ${loot}. Рекорд: ${get('gz_raid')}`;
 const end=m=>{over=true;set('gz_raid',Math.max(loot,get('gz_raid')));show(m)};
 cells.forEach(c=>{const b=btn('❔',()=>{if(over||b.textContent!=='❔')return;b.textContent=c;
  if(c==='🐺'){loot=0;end('Волки! Всё потеряно.')}else{loot+=10;loot===200?end('Всё собрано!'):show('Идём дальше?')}},g)});
 show('Открывай клетки. В лесу 5 волков.');
 btn('Унести добычу',()=>{if(!over)end('Вернулся в лагерь.')});btn('Новая вылазка',raid);back()}
function wolves(){screen('Отбей волков');
 const info=$('p',box),g=$('div',box,null,'g');let score=0,left=30,at=-1;
 const bs=Array(25).fill().map((_,i)=>btn('',()=>{if(i===at&&left>0){score++;bs[i].textContent='💥';at=-1;upd()}},g));
 const upd=()=>info.textContent=`Время: ${left}. Отбито: ${score}. Рекорд: ${get('gz_wolf')}`;
 let tick=0;upd();
 timer=setInterval(()=>{bs.forEach(b=>b.textContent='');at=Math.random()*25|0;bs[at].textContent='🐺';
  if(++tick%2===0&&--left<=0){clearInterval(timer);bs[at].textContent='';set('gz_wolf',Math.max(score,get('gz_wolf')))}upd()},500);
 btn('Заново',wolves);back()}
function lot(){screen('Кто идёт?');
 const t=$('textarea',box);t.placeholder='Имена, каждое с новой строки';
 const r=$('h2',box,'');
 btn('Бросить жребий',()=>{const n=t.value.split('\n').map(s=>s.trim()).filter(Boolean);
  r.textContent=n.length>1?'Идёт '+n[Math.random()*n.length|0]:'Впиши хотя бы два имени'});back()}
open.onclick=()=>{root.style.display='block';menu()};
})();
