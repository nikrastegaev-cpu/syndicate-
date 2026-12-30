/* Карточки смены ранга в общем чате: только оформление, данные и логика рангов не меняются. */
(()=>{
'use strict';
const COLOR={1:'#9fb0c4',2:'#58d68d',3:'#4fa8ff',4:'#b57bff',5:'#ffc247'},DUR=2800,live=new Map();
let seen;try{seen=JSON.parse(localStorage.getItem('rankSeen'))||[]}catch(_){seen=[]}
const calm=()=>matchMedia("(prefers-reduced-motion: reduce)").matches;
const level=s=>/глав|лидер/i.test(s)?5:+(String(s).match(/[1-5]/)||[1])[0];
const mk=c=>{const e=document.createElement('i');e.className=c;e.setAttribute('aria-hidden','true');return e};
function play(box,at){
  box.style.setProperty('--t',(Date.now()-at)+'ms');
  box.classList.remove('rk-wait');if(!calm())box.classList.add('rk-play');
}
const watch='IntersectionObserver' in window?new IntersectionObserver(list=>{for(const x of list){
  if(!x.isIntersecting||document.hidden)continue;
  const box=x.target,id=box.dataset.rankId;watch.unobserve(box);
  if(!live.has(id)){live.set(id,Date.now());seen=[...seen,id].slice(-300);try{localStorage.setItem('rankSeen',JSON.stringify(seen))}catch(_){}}
  play(box,live.get(id));
}},{threshold:.6}):null;
window.RankCard=(box,{id,promoted,face})=>{
  id=String(id);
  const player=box.querySelector('.rank-event-player'),from=box.querySelector('.rank-event-from'),to=box.querySelector('.rank-event-to');
  box.classList.add('rk');box.dataset.rankId=id;
  box.style.setProperty('--old',COLOR[level(from.textContent)]);box.style.setProperty('--new',COLOR[level(to.textContent)]);
  const ava=document.createElement('div');ava.className='rk-ava';ava.append(face);
  player.before(mk('rk-light'),ava);
  if(promoted){const sparks=mk('rk-sparks');for(let i=0;i<12;i++){const s=document.createElement('b'),r=34+(i%3)*11,g=i*Math.PI/6;
    s.style.cssText=`--dx:${Math.round(Math.cos(g)*r)}px;--dy:${Math.round(Math.sin(g)*r)}px;--k:${(i%4)*60}ms`;sparks.append(s)}box.append(sparks)}
  // фоновые слои: гравировка с новым рангом, стрелки, частицы, уголки
  const mark=mk('rk-mark');mark.textContent=level(to.textContent)===5?'♛':'Р'+level(to.textContent);
  const chevrons=mk('rk-chevrons'),embers=mk('rk-embers'),corners=mk('rk-corners');
  for(let i=0;i<3;i++)chevrons.append(document.createElement('b'));
  for(let i=0;i<4;i++){const s=document.createElement('b');s.style.cssText=`--x:${(i*41+7)%97}%;--s:${2+i%3}px;--d:${-(i*.43).toFixed(2)}s;--l:${(3+(i%4)*.6).toFixed(1)}s`;embers.append(s)}
  box.append(mark,chevrons,embers,corners);
  const at=live.get(id);
  if(at){if(Date.now()-at<DUR)play(box,at)}          // перерисовка посреди анимации: продолжаем
  else if(!seen.includes(id)&&watch&&!calm()){box.classList.add('rk-wait');watch.observe(box)}
};
// вкладка снова видна: проверяем ещё не сыгранные карточки
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&watch)document.querySelectorAll('.rk-wait').forEach(b=>{watch.unobserve(b);watch.observe(b)})});
})();
