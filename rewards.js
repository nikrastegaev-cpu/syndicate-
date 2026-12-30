/* Союз • Искры. Баланс, покупки и результат разведки рассчитывает только сервер. */
(()=>{
'use strict';
const home=document.getElementById('home'),log=document.getElementById('log'),ctx=window.stickerCtx;
if(!home||!ctx?.code||!log||document.getElementById('outpost'))return;
const items={
 northern:['Полярная ночь','skin','✦'],sunset:['Закат','skin','☀'],aurora:['Сияние','skin','✧'],
 fox:['Лис','badge','🦊'],pilot:['Пилот','badge','🚀'],crown:['Монарх','badge','👑']
};
const roles={scout:'Разведка',medic:'Медики',builder:'Инженеры'};
const titles=['Северный рубеж','Затерянный конвой','Маяк в горах'];
const reasons={daily:'Бонус дня',mission:'Вклад в операцию',chest:'Награда союза',scan:'Разведка',buy:'Покупка'};
const elem=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
function btn(label,fn,cls='',disabled=false){
 const b=elem('button',cls,label);b.type='button';b.onclick=fn;b.disabled=disabled;return b;
}
const host=elem('div');host.id='outpost';
home.querySelector('#hNews')?.before(host);
const root=host.attachShadow({mode:'open'}),sheet=elem('link');
sheet.rel='stylesheet';sheet.href=document.querySelector('link[href^="rewards.css"]').href;
const entry=btn('',()=>open('События'),'out-entry');
const modal=elem('dialog','out-modal');modal.setAttribute('aria-label','Центр союза');
const head=elem('div','out-head'),tabs=elem('div','out-tabs'),body=elem('div','out-content'),status=elem('div','out-status');
status.setAttribute('role','status');
modal.append(head,tabs,status,body);root.append(sheet,entry,modal);
let state=null,tab='События',busy=false,last=0,error='',notice='',confirmItem='';
function paintRow(row){
 if(!state||!row.matches?.('.msg:not(.system)'))return;
 const who=row.querySelector('.who');if(!who)return;
 const name=Array.from(who.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
 const icon=items[state.marks[name]]?.[2];
 if(icon)who.dataset.insignia=icon;else delete who.dataset.insignia;
}
new MutationObserver(records=>{if(state)for(const r of records)r.addedNodes.forEach(paintRow)}).observe(log,{childList:true});
function preview(){
 const heading=elem('span','out-stack');
 heading.append(elem('b','','Центр союза'),elem('small','',!state?'События и магазин':!state.claimed?'Забрать бонус дня · +'+state.bonus:state.chest?'Разведка и магазин':titles[state.operation]+' · '+Math.min(7,state.total)+'/7'));
 entry.replaceChildren(heading,elem('span','out-money','✦ '+(state?.balance??'…')),elem('span','out-arrow','›'));
}
async function request(action='load',value=''){
 if(busy)return;
 busy=true;error='';notice='';modal.setAttribute('aria-busy','true');
 const old=state;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  const r=await ctx.db.rpc('syndicate_rewards',{p_code:ctx.code,p_action:action,p_value:String(value),p_day:state?.day||''}).abortSignal(controller.signal);
  if(r.error)throw r.error;
  state=r.data;last=Date.now();
  if(!old||JSON.stringify(old.marks)!==JSON.stringify(state.marks))log.querySelectorAll('.msg').forEach(paintRow);
  if(state.skin)log.dataset.outpost=state.skin;else delete log.dataset.outpost;
  if(action==='buy')notice='Куплено и применено · '+items[value][0];
  else if(action==='equip'||action==='remove')notice=action==='remove'?'Оформление снято':'Применено';
  else if(action==='scan'&&state.feedback==='miss')notice='Тайников в соседних секторах: '+state.clues[value];
  else if(state.delta>0)notice=(action==='scan'&&state.feedback==='complete'?'Все тайники найдены! ':'')+'+'+state.delta+' ✦ на счёт';
 }catch(e){
  error=({low_balance:'Не хватает Искр',already:'Действие уже выполнено',locked:'Цель ещё не достигнута',new_day:'Начался новый день',invite:'Войдите в союз заново'})[e?.message]||'Не удалось обновить данные';
  last=0;
 }finally{
  clearTimeout(timeout);busy=false;modal.removeAttribute('aria-busy');preview();if(modal.open)render();
 }
}
function open(next){tab=next;confirmItem='';notice='';if(!modal.open)modal.showModal();render(true);if(Date.now()-last>30000)request()}
function card(title,hint){
 const box=elem('div','out-card');box.append(elem('h3','',title));if(hint)box.append(elem('p','',hint));body.append(box);return box;
}
function events(){
 const s=state;
 const hero=card(titles[s.operation],'До '+s.weekEnd+' включительно · МСК');hero.classList.add('out-hero');
 const bar=elem('progress');bar.max=7;bar.value=Math.min(s.total,7);
 hero.append(elem('strong','',s.total>=7?'Цель достигнута · выходов: '+s.total:s.total+' из 7 выходов союза'),bar);
 const daily=card('Бонус дня','Серия: '+s.streak+' дн. · От 20 до 50 Искр за ежедневный вход. Забирай каждый день до 00:00 МСК.');
 daily.append(btn(s.claimed?'✓ Сегодня получено':'Забрать +'+s.bonus+' ✦',()=>request('claim'),'out-primary',s.claimed));
 const team=card('Командная операция','Выбери отряд один раз в день и получи 10 Искр. За 7 выходов за неделю каждый участник операции сможет забрать ещё 60 до конца воскресенья.');
 const group=elem('div','out-grid');
 for(const [id,label] of Object.entries(roles)){
  const b=btn('',()=>request('mission',id),s.role===id?'out-active':'',!!s.role);
  b.append(elem('b','',({scout:'🧭',medic:'🩹',builder:'🛠️'})[id]),elem('span','',label),elem('small','',(s.roles[id]||0)+' вых.'));group.append(b);
 }
 team.append(group);
 if(s.role)team.append(elem('p','','Сегодня ваш отряд · '+roles[s.role]));
 team.append(btn(s.chest?'✓ Награда получена':s.total<7?'До награды · '+(7-s.total)+' вых.':s.contributed?'Забрать +60 ✦':'Сначала выберите отряд',()=>request('chest'),'out-primary',s.chest||s.total<7||!s.contributed));
}
function scan(){
 const s=state,end=s.found===3||s.opened.length>=6;
 const box=card('Тайники перевала','В девяти секторах спрятаны три тайника. Открой до шести клеток. Тайник даёт 5 Искр, ещё 15 — за все три.');
 box.append(elem('strong','','Найдено '+s.found+'/3 · Осталось ходов '+(end?0:6-s.opened.length)));
 const grid=elem('div','out-grid out-map');
 for(let i=1;i<=9;i++){
  const hit=s.hits.includes(i),seen=s.opened.includes(i);
  const b=btn(hit?'💎':seen?String(s.clues[i]):'⌖',()=>request('scan',i),hit?'out-hit':seen?'out-miss':'',seen||end);
  b.style.backgroundPosition=((i-1)%3)*50+'% '+Math.floor((i-1)/3)*50+'%';
  b.setAttribute('aria-label','Сектор '+i+(hit?' · тайник':seen?' · рядом тайников: '+s.clues[i]:''));grid.append(b);
 }
 box.append(grid,elem('p','',end?'Разведка окончена. Новая карта в 00:00 МСК.':'Открой сектор. Число покажет, сколько тайников рядом по вертикали и горизонтали, включая уже найденные.'));
}
function shop(){
 const s=state;
 for(const kind of ['skin','badge']){
  const box=card(kind==='skin'?'Фоны общего чата':'Знаки рядом с ником',kind==='skin'?'Видны только тебе. Личные обои не изменятся.':'Видны участникам общего чата после обновления.');
  for(const [id,[title,type,icon]] of Object.entries(items)){
   if(type!==kind)continue;
   const bought=s.owned.includes(id),active=s[kind]===id,price=s.prices[id],short=!bought&&s.balance<price;
   const line=elem('div','out-item'),info=elem('div','out-stack');
   info.append(elem('b','',title),elem('small','',active?'Выбрано':bought?'В коллекции':short?'Не хватает '+(price-s.balance)+' ✦':'Навсегда'));
   const act=btn(active?'Снять':bought?'Надеть':price+' ✦',()=>{
    if(bought)return request(active?'remove':'equip',active?kind:id);
    confirmItem=confirmItem===id?'':id;render();
   },'out-buy',short);
   line.append(elem('span','out-sample '+id,icon),info,act);box.append(line);
   if(confirmItem===id)box.append(btn('Купить «'+title+'» за '+price+' ✦',()=>{confirmItem='';request('buy',id)},'out-primary'));
  }
 }
 body.append(elem('p','','Искры выдаются за активность. Переводить их другим игрокам или обменивать на деньги нельзя.'));
}
function history(){
 const box=card('Последние начисления и покупки','До 15 операций · время по Москве');
 if(!state.history.length)box.append(elem('p','','Здесь появится первая награда.'));
 for(const op of state.history){
  const line=elem('div','out-item'),info=elem('div','out-stack');
  info.append(elem('b','',items[op.detail]?.[0]||roles[op.detail]||reasons[op.reason]),elem('small','',new Date(op.at_time).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})));
  line.append(info,elem('strong',op.amount>0?'out-plus':'',(op.amount>0?'+':'')+op.amount+' ✦'));box.append(line);
 }
}
function render(reset=false){
 const top=reset?0:body.scrollTop;
 const close=btn('×',()=>modal.close(),'out-close');close.setAttribute('aria-label','Закрыть');
 head.replaceChildren(elem('h2','','Центр союза'),btn('✦ '+(state?.balance??'…'),()=>open('История'),'out-money'),close);
 const pages={'События':events,'Разведка':scan,'Магазин':shop,'История':history};
 tabs.replaceChildren(...Object.keys(pages).map(t=>btn(t,()=>open(t),tab===t?'out-active':'')));
 status.replaceChildren();body.replaceChildren();
 if(error){status.append(elem('span','',error),btn('Обновить',()=>request()));return}
 if(notice)status.textContent=notice;
 if(state)pages[tab]();else body.append(elem('p','','Загружаем данные…'));
 body.scrollTop=top;
}
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
preview();
const refresh=()=>{if(!document.hidden&&Date.now()-last>120000&&(modal.open||!home.hidden||document.body.classList.contains('chat')))request()};
document.addEventListener('visibilitychange',refresh);
window.addEventListener('syndicate:app-ready',refresh);
new MutationObserver(refresh).observe(home,{attributes:true,attributeFilter:['hidden']});
if(window.chatCtx?.data())refresh();
})();
