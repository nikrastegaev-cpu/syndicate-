(()=>{
const $=(t,p,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;p&&p.append(e);return e};
const get=k=>{try{return +localStorage.getItem(k)||0}catch{return 0}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch{}};
$('style',document.head,`
#gzb{position:fixed;right:12px;bottom:calc(96px + env(safe-area-inset-bottom));z-index:9998;width:52px;height:52px;border-radius:16px;border:2px solid #ffb547;background:#14281f;font-size:26px}
#gz{position:fixed;inset:0;z-index:9999;background:#0f1f19;color:#f2ead3;overflow:auto;padding:calc(16px + env(safe-area-inset-top)) 16px 32px;font:16px system-ui;display:none}
#gz div.w{max-width:420px;margin:auto}#gz h2{font-size:28px;margin:8px 0 16px}
#gz button,#gz a.b{display:block;width:100%;box-sizing:border-box;margin:8px 0;padding:14px;border:0;border-radius:12px;background:#24463a;color:inherit;font:600 16px system-ui;text-align:center;text-decoration:none}
#gz a.b{background:#ffb547;color:#14281f}
#gz .g{display:grid;grid-template-columns:repeat(5,1fr);gap:6px}#gz .g button{margin:0;padding:0;aspect-ratio:1;font-size:28px}
#gz textarea{width:100%;box-sizing:border-box;height:110px;border-radius:12px;padding:10px;font-size:16px}`);
const open=$('button',document.body,'🎮');open.id='gzb';open.ariaLabel='Игровая зона';
const root=$('div',document.body);root.id='gz';const box=$('div',root,null,'w');
let timer;
const screen=title=>{clearInterval(timer);box.textContent='';$('h2',box,title)};
const btn=(t,f,p=box)=>{const b=$('button',p,t);b.type='button';b.onclick=f;return b};
const back=()=>btn('Назад',menu);
function menu(){screen('Лагерь выживших');
 const ios=/iPhone|iPad|Macintosh/.test(navigator.userAgent);
 const a=$('a',box,'Открыть Tiles Survive','b');a.target='_blank';a.rel='noopener';
 a.href=ios?'https://apps.apple.com/app/id6738109752':'https://play.google.com/store/apps/details?id=com.funplus.ts.global';
 if(ios){const store=a.href;a.href='shortcuts://run-shortcut?name=Tiles';a.removeAttribute('target');
  const add=$('a',box,'Добавить запуск на iPhone','b');add.href='https://www.icloud.com/shortcuts/4d09a95d433141beba3335859783b460';add.target='_blank';add.rel='noopener';
  $('p',box,'Один раз нажмите эту кнопку и добавьте команду, не меняя название Tiles.');
  const s=$('a',box,'Скачать игру','b');s.href=store;s.target='_blank';s.rel='noopener'}
 if(/Android/.test(navigator.userAgent)){a.removeAttribute('target');a.href='intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.funplus.ts.global;S.browser_fallback_url='+encodeURIComponent(a.href)+';end'}
 btn('🌲 Вылазка',raid);btn('🐺 Отбей волков',wolves);btn('🎲 Жребий: кто идёт?',lot);
 btn('Вернуться в чат',()=>{clearInterval(timer);root.style.display='none'})}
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
