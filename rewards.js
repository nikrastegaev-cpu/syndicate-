/* Союз • Искры. Баланс, покупки и результат разведки рассчитывает только сервер. */
(()=>{
'use strict';
const home=document.getElementById('home'),log=document.getElementById('log'),ctx=window.stickerCtx;
if(!home||!ctx?.code||!log||document.getElementById('outpost'))return;
const mascotId='mascot_white';
const items={
 [mascotId]:['Бело-синий облик','mascot'],
 northern:['Полярная ночь','skin'],sunset:['Закат','skin'],aurora:['Сияние','skin'],
 fox:['Лис','badge'],pilot:['Пилот','badge'],crown:['Монарх','badge']
};
/* Catalog expansion is hidden until the server explicitly advertises a price. */
const futureItems={quiet_citadel:['Тихая цитадель','skin'],night_chart:['Ночная карта','skin'],polar_beacon:['Полярный маяк','badge'],iron_lattice:['Железный бастион','badge'],eclipse:['Затмение','badge'],orca:['Касатка','badge'],summit:['Вершина','badge'],sentinel:['Страж','badge'],compass:['Компас','badge'],phoenix:['Феникс','badge']};
Object.assign(items,futureItems);
const roles={scout:'Разведка',medic:'Медики',builder:'Инженеры'};
const titles=['Северный рубеж','Затерянный конвой','Маяк в горах'];
const reasons={season:'Сигнальная цепь',expedition:'Экспедиция',daily:'Бонус дня',mission:'Вклад в операцию',chest:'Награда союза',scan:'Разведка',buy:'Покупка'};
const elem=(tag,cls='',text='')=>{const n=document.createElement(tag);n.className=cls;n.textContent=text;return n};
function btn(label,fn,cls='',disabled=false){
 const b=elem('button',cls,label);b.type='button';b.onclick=fn;b.disabled=disabled;return b;
}
// Shared vector artwork for shop samples, chat badges and activity controls.
const designs={
 polar_beacon:['#aaffed','#12425a','M12 1.5 20 6 21 16 12 22.5 3 16 4 6Z','M7 8.5 10 7M14 7 17 8.5M6 15l3-2 3 2 3-2 3 2M8 18h8','M12 4.4 15 10.2 12 13 9 10.2Z'],
 iron_lattice:['#ffbc80','#492e37','M2.5 4 7 5 12 2 17 5 21.5 4 21.5 15 17 19 12 22.5 7 19 2.5 15Z','M5.5 9.5 9 8 12 10 15 8 18.5 9.5M6 13l6 5 6-5','M12 11 14 13.5 12 16 10 13.5Z'],
 fox:['#ffba65','#eb6524','M3 3 10 7 14 7 21 3 20 15 12 22 4 15Z','M3 3 8 12 4 15M21 3 16 12 20 15M8 12 12 18 16 12','M6 12 10 13 9 15ZM18 12 14 13 15 15ZM10 17H14L12 20Z'],
 pilot:['#89e2ff','#3989ee','M9 9 5 9 2 14 8 14 10 16 10 22 15 19 15 15Q22 11 22 2Q13 2 9 9Z','M9 9 15 15M6 16 3 20 8 18','M18 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0'],
 eclipse:['#ffd795','#3c2057','M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12','M16 4A8 8 0 0 0 17 20M2 14L22 10','M17 3 18 6 21 7 18 8 17 11 16 8 13 7 16 6Z'],
 orca:['#92f3ff','#1a4769','M2 16Q4 9 10 9L11 3L15 9Q18 12 22 7Q22 17 13 18L9 21L8 17Z','M4 15Q12 11 18 15','M7 12L9 11L8 13Z'],
 summit:['#aefbe1','#175552','M2 19L10 4L15 11L18 8L23 19Z','M7 10L10 12L12 9L15 13M4 19H20','M10 4 8 9 12 8Z'],
 sentinel:['#a4e7e2','#27646b','M12 2 21 6V12Q20 18 12 22 4 18 3 12V6Z','M12 5 17 8V13L12 17 7 13V8Z','M8 11 11 14 16 9 15 13 11 17Z'],
 compass:['#c9ddff','#365b99','M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Z','M12 4 13 7 12 9 11 7ZM12 15 13 17 12 20 11 17Z M4 12 7 11 9 12 7 13ZM15 12 17 11 20 12 17 13Z','M8 16 10 10 16 8 14 14Z'],
 phoenix:['#ffce87','#ba4a37','M12 22 8 16 4 14 2 4 8 8 12 4 16 8 22 4 20 14 16 16Z','M12 20V12M4 8 8 12M20 8 16 12','M12 5 15 10 12 14 9 10Z'],
 crown:['#ffe294','#ed941d','M2 6 8 11 12 3 16 11 22 6 19 18H5Z','M6 21H18M5 15H19','M12 8 14 12 12 14 10 12Z'],
 scout:['#91d6ff','#2270bb','M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20','M16.5 7.5 13.5 13.5 7.5 16.5 10.5 10.5Z','M16.5 7.5 13.5 13.5 10.5 10.5Z'],
 medic:['#80efd5','#128d83','M3 5 12 2 21 5V12Q20 18 12 22Q4 18 3 12Z','M12 7V16M7.5 11.5H16.5'],
 builder:['#ffc580','#bd6826','M4 3 9 7 12 4 8 1Q16 0 16 9L22 16 16 22 9 15Q1 15 4 3Z','M16 16 18 18'],
 gem:['#98fff8','#159da6','M2 9 7 3H17L22 9 12 22Z','M2 9H22M7 3 9 9 12 22 15 9 17 3','M12 3 15 9H9Z'],
 spark:['#ffecab','#e99622','M12 1 15 9 23 12 15 15 12 23 9 15 1 12 9 9Z','M12 6V18M6 12H18'],
 event:['#a5d3ff','none','M4 5H20V21H4ZM4 10H20M8 3V7M16 3V7','M8 14H10M14 14H16M8 17H10'],
 target:['#a5d3ff','none','M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 2V7M12 17V22M2 12H7M17 12H22','M11.5 12H12.5'],
 guide:['#a5d3ff','none','M5 8H19V19H5ZM12 8V4M9 13H9.2M14.8 13H15M9 16H15M2 11V16M22 11V16'],
 bag:['#a5d3ff','none','M4 8H20L21 21H3ZM8 10V6a4 4 0 0 1 8 0V10','M9 14Q12 18 15 14'],
 history:['#a5d3ff','none','M3 4V10H9M3 10A9 9 0 1 1 4 17','M12 7V12L16 14'],
 arrow:['currentColor','none','M5 12H19M13 6L19 12L13 18'],
 expand:['#fff','none','M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15'],
 close:['#fff','none','M6 6 18 18M6 18 18 6'],
 check:['#8bffe4','none','M3 12 9 18 21 5']
};
function glyph(id,size=22){
 const [rim,base,shape,detail,shine]=designs[id];
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,'aria-hidden':'true','stroke-linejoin':'round','stroke-linecap':'round',class:'out-glyph'}))svg.setAttribute(k,v);
 for(const [d,fill,stroke,width] of [[shape,base,rim,1.7],[detail,'none',base==='none'?rim:'#fff5de',1.7],[shine,'#fffbe3','none',0]]){
  if(!d)continue;
  const path=document.createElementNS(svg.namespaceURI,'path');
  path.setAttribute('d',d);path.setAttribute('fill',fill);path.setAttribute('stroke',stroke);path.setAttribute('stroke-width',width);svg.append(path);
 }
 return svg;
}
function money(amount,action){
 const out=action?btn('',action,'out-money'):elem('span','out-money');
 out.append(glyph('spark',17),String(amount??'…'));out.setAttribute('aria-label',(action?'История · ':'')+(amount??0)+' Искр');return out;
}
const host=elem('div');host.id='outpost';
home.querySelector('#hNews')?.before(host);
const root=host.attachShadow({mode:'open'}),sheet=elem('link'),layout=elem('link');
sheet.rel='stylesheet';sheet.href=document.querySelector('link[href^="rewards.css"]').href;
layout.rel='stylesheet';layout.href=document.querySelector('link[href^="alliance-home.css"]').href;
const entry=btn('',()=>open('События'),'out-entry');
const command=elem('div','field-command'),main=elem('div','field-main');
const routes=elem('div','field-routes');
function shortcut(title,action,className,icon,detail){
 const button=btn('',action,className);
 const copy=elem('span','field-route-copy');
 copy.append(elem('strong','field-route-title',title),detail);
 button.append(glyph(icon,21),copy);
 return button;
}
const profileDetail=elem('small','field-route-detail','Полевой уровень');
const progress=shortcut('Развитие',()=>document.querySelector('nav [data-t="profile"]')?.click(),'field-progress','target',profileDetail);
const shopDetail=elem('small','field-route-detail','Предметы и облики');
const store=shortcut('Магазин',()=>open('Магазин'),'field-shop','bag',shopDetail);
const guide=shortcut('Синдикаша',()=>window.Sindikasha?.open(guide,'home'),'field-guide','guide',elem('small','field-route-detail','Помощник'));
routes.append(progress,store,guide);
window.addEventListener('syndicate:player-progress',({detail})=>{
 profileDetail.textContent='Ур. '+detail.level+' · '+(detail.level_size-detail.level_xp)+' XP до цели';
});
main.append(entry);command.append(main,routes);
const modal=elem('dialog','out-modal');modal.setAttribute('aria-label','Центр союза');
const head=elem('div','out-head'),tabs=elem('div','out-tabs'),body=elem('div','out-content'),status=elem('div','out-status');
status.setAttribute('role','status');
modal.append(head,tabs,status,body);root.append(sheet,layout,command,modal);
let season=null,seasonAt=0,seasonRequest=null,seasonSequence=0;
let state=null,tab='События',busy=false,last=0,error='',notice='',confirmItem='',rewardMoment=null;
function paintRow(row){
 if(!state||!row.matches?.('.msg:not(.system)'))return;
 const who=row.querySelector('.who');if(!who)return;
 const name=Array.from(who.childNodes).filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim();
 const id=state.marks[name],old=who.querySelector('.out-insignia');
 if(old&&old.dataset.item===id)return;
 old?.remove();
 if(items[id]?.[1]==='badge'){
  const emblem=elem('span','out-insignia');emblem.dataset.item=id;
  emblem.setAttribute('role','img');emblem.setAttribute('aria-label',items[id][0]);
  emblem.append(glyph(id,17));who.append(emblem);
 }
}
new MutationObserver(records=>{if(state)for(const r of records)r.addedNodes.forEach(paintRow)}).observe(log,{childList:true});
function expeditionAdvice(){
 if(!state)return '';
 if(!state.claimed&&state.bonus>0)return 'bonus';
 const route=routesOfDay[state.route];
 if(!route||state.completed||!state.claimed)return '';
 if(!state.role)return 'squad';
 return state.found===3||state.opened.length>=[3,5,6][state.route]?'reward':'';
}
function preview(){
 const heading=elem('span','field-copy');
 const title=state?titles[state.operation]||'Операция':'Операция союза';
 const route=state&&routesOfDay[state.route];
 const routeTarget=route?[3,5,6][state.route]:0;
 const routeState=route?(state.completed?'Завершена':!state.claimed?'Забери снабжение':!state.role?'Выбери отряд':state.found===3||state.opened.length>=routeTarget?'Награда доступна':state.opened.length+'/'+routeTarget+' секторов'):'';
 const update=route?route[0]+' · '+routeState:state&&!state.claimed?'Бонус дня · +'+state.bonus+' Искр':'Экспедиции и награды';
 heading.append(elem('small','field-kicker','Операция союза'),elem('strong','field-operation',title),elem('small','field-hint',update));
 const side=elem('span','field-side'),meter=elem('span','field-meter');
 if(state){for(let i=0;i<7;i++){const tick=elem('i',i<state.total?'on':'');tick.setAttribute('aria-hidden','true');meter.append(tick)}}
 const openLabel=elem('span','field-go','Открыть');
 openLabel.append(glyph('arrow',16));
 side.append(money(state?.balance),meter,elem('small','',state?Math.min(7,state.total)+'/7 выходов':'…'),openLabel);
 entry.setAttribute('aria-label','Открыть операцию «'+title+'»');
 entry.replaceChildren(heading,side);
}
async function request(action='load',value=''){
 if(busy)return;
 busy=true;error='';notice='';rewardMoment=null;modal.setAttribute('aria-busy','true');
 const old=state;
 const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
 try{
  if(action==='season'){
   const receipt=await ctx.db.rpc('syndicate_claim_season',{p_code:ctx.code,p_season:value}).abortSignal(controller.signal);
   if(receipt.error)throw receipt.error;
   const {balance,delta,at_time,season:updated}=receipt.data;
   ++seasonSequence;seasonRequest?.abort();seasonRequest=null;
   season=updated;seasonAt=Date.now();
   state={...state,balance,delta};
   if(delta>0){
    state.history=[{reason:'season',amount:delta,at_time},...(state.history||[])].slice(0,15);
    rewardMoment={amount:delta,balance,kind:'season'};
   }
   notice=delta>0?'+'+delta+' ✦ на счёт':'Сезонная награда уже получена';
   return;
  }
  const r=await ctx.db.rpc('syndicate_rewards',{p_code:ctx.code,p_action:action,p_value:String(value),p_day:state?.day||''}).abortSignal(controller.signal);
  if(r.error)throw r.error;
  state=r.data;last=Date.now();
  if(!old||JSON.stringify(old.marks)!==JSON.stringify(state.marks))log.querySelectorAll('.msg').forEach(paintRow);
  if(state.skin)log.dataset.outpost=state.skin;else delete log.dataset.outpost;
  window.dispatchEvent(new Event('syndicate:rewards-state'));
  if(action==='expedition')loadSeason(true);
  else if(tab==='События'&&modal.open)loadSeason();
  if(action==='mission'||action==='expedition')window.dispatchEvent(new Event('syndicate:field-progress'));
  if(action==='buy')notice='Куплено и применено · '+items[value][0];
  else if(action==='equip'||action==='remove')notice=action==='remove'?'Оформление снято':'Применено';
  else if(action==='scan'&&state.feedback==='miss')notice='Тайников в соседних секторах: '+state.clues[value];
  else if(state.delta>0&&['claim','mission','chest','scan','expedition'].includes(action)){notice=(action==='scan'&&state.feedback==='complete'?'Все тайники найдены! ':'')+'+'+state.delta+' ✦ на счёт';rewardMoment={amount:state.delta,balance:state.balance,kind:action}}
 }catch(e){
  error=({season_expired:'Этот сезон уже завершился',low_balance:'Не хватает Искр',not_owned:'Облик не куплен',bad_item:'Предмет недоступен',already:'Действие уже выполнено',locked:'Цель ещё не достигнута',new_day:'Начался новый день',invite:'Войдите в союз заново'})[e?.message]||'Не удалось обновить данные';
  last=0;
  if(action==='season')loadSeason(true);
 }finally{
  clearTimeout(timeout);busy=false;modal.removeAttribute('aria-busy');preview();if(modal.open)render();
 }
}
function open(next){tab=next;confirmItem='';notice='';rewardMoment=null;if(!modal.open)modal.showModal();render(true);if(next==='События')loadSeason();if(Date.now()-last>30000)request()}
function card(title,hint){
 const box=elem('div','out-card');box.append(elem('h3','',title));if(hint)box.append(elem('p','',hint));body.append(box);return box;
}
const routesOfDay=[
 ['Сигнал в тумане','Перехвати сигнал и найди путь через низину.'],
 ['Путь по льду','Разведай подход к переправе, пока проход открыт.'],
 ['Тёмная сторона','Найди укрытия на дальнем склоне до смены маршрута.']
];
function expedition(s){
 const route=Number.isInteger(s.route)&&routesOfDay[s.route];
 if(!route)return;
 const target=[3,5,6][s.route],amount=15+s.route*5;
 const ready=s.found===3||s.opened.length>=target;
 const steps=[
  ['Снабжение',s.claimed],
  ['Отряд',Boolean(s.role)],
  ['Разведка',ready]
 ];
 const next=steps.findIndex(([,done])=>!done);
 const box=card(route[0],route[1]);
 box.classList.add('expedition');
 box.dataset.route=s.route;
 box.prepend(elem('small','exp-label','Экспедиция дня · '+amount+' Искр'));
 const track=elem('ol','exp-track');
 for(const [index,[label,done]] of steps.entries()){
  const step=elem('li',done?'passed':'');
  if(index===next&&!s.completed)step.setAttribute('aria-current','step');
  step.append(glyph(done?'check':'target',17),elem('span','',label),elem('small','',done?'Готово':index===next?'Сейчас':'Ожидает'));
  track.append(step);
 }
 box.append(track);
 if(s.completed){
  box.append(elem('p','exp-brief','Награда начислена. Следующий маршрут откроется в 00:00 МСК.'));
  box.append(btn('Экспедиция завершена',null,'out-primary exp-action',true),btn('История наград',()=>open('История'),'exp-secondary'));
 }else if(next===0){
  box.append(elem('p','exp-brief','Забери ежедневный бонус, чтобы подготовить экспедицию.'));
  box.append(btn('Забрать бонус · +'+s.bonus+' ✦',()=>request('claim'),'out-primary exp-action'));
 }else if(next===1){
  box.append(elem('p','exp-brief','Выбери отряд на сегодня. Это засчитается и в недельную операцию.'),squadOptions(s));
 }else if(next===2){
  box.append(elem('p','exp-brief','Открыто '+s.opened.length+'/'+target+' секторов.'+(target>3?' Можно завершить раньше, если найдёшь все три тайника.':'')),sectorMap(s));
 }else{
  box.append(elem('p','exp-brief','Маршрут открыт. Забери награду до 00:00 МСК.'));
  box.append(btn('Получить +'+amount+' ✦',()=>request('expedition'),'out-primary exp-action'));
 }
}
function squadOptions(s){
 const group=elem('div','out-grid');
 for(const [id,label] of Object.entries(roles)){
  const b=btn('',()=>request('mission',id),s.role===id?'out-active':'',!!s.role);
  b.append(glyph(id,29),elem('span','',label),elem('small','',(s.roles[id]||0)+' вых.'));
  group.append(b);
 }
 return group;
}
async function loadSeason(force=false){
 if(!force&&(seasonRequest||Date.now()-seasonAt<30000))return;
 const sequence=++seasonSequence;
 seasonRequest?.abort();
 const controller=seasonRequest=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 try{
  const result=await ctx.db.rpc('syndicate_season',{p_code:ctx.code}).abortSignal(controller.signal);
  if(sequence!==seasonSequence||result.error||!result.data)return;
  season=result.data;seasonAt=Date.now();
  body.querySelector('.season-operation')?.replaceWith(seasonCard(state));
  if(tab==='События'&&modal.open&&state&&!body.querySelector('.season-operation')){
   body.prepend(seasonCard(state));
  }
 }catch(_){/* The weekly chest and daily expedition remain available. */}
 finally{clearTimeout(timer);if(sequence===seasonSequence)seasonRequest=null}
}
function seasonCard(s){
 const {starts,ends,goal,participants,eligible,contributed,status,reward,claimed}=season;
 const box=elem('section','season-operation');
 const format=date=>new Date(date+'T00:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'});
 const end=new Date(ends+'T00:00:00Z');end.setUTCDate(end.getUTCDate()-1);
 const label=elem('small','season-label','СЕЗОННАЯ ОПЕРАЦИЯ');
 const progress=elem('progress');progress.max=goal;progress.value=Math.min(participants,goal);
 progress.setAttribute('aria-label','Участники сезонной операции');
 const result=status==='upcoming'?'Скоро начнётся':status==='complete'?'Цель достигнута':'Операция идёт';
 box.append(label,elem('h3','','Сигнальная цепь'),elem('p','season-dates',format(starts)+' — '+format(end.toISOString().slice(0,10))+' · МСК'),
  elem('strong','season-count',participants+' / '+goal+' участников'),progress,
  elem('p','season-status',result+' · Нужны завершённые экспедиции разных участников.'),
  elem('p','season-mine',!eligible?'Тестовый аккаунт не участвует':contributed?'Ваш вклад засчитан':status==='upcoming'?'Вклад станет доступен с началом сезона':'Ваш вклад ещё не засчитан'));
 if(reward>0){
  const rewardLabel=claimed?'Получено · '+reward+' Искр':reward+' Искр за вклад · до конца сезона';
  box.append(elem('p','season-mine',rewardLabel));
  if(eligible&&contributed&&status==='complete'&&!claimed){
   box.append(btn('Получить '+reward+' Искр',()=>request('season',starts),'out-primary',busy));
  }
 }
 if(eligible&&!contributed&&status!=='upcoming'&&Number.isInteger(s.route)&&!s.completed){
  box.append(btn('К экспедиции дня',()=>{
   const target=body.querySelector('.expedition');
   target?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
   target?.querySelector('button:not(:disabled)')?.focus({preventScroll:true});
  },'out-primary'));
 }
 return box;
}
function events(){
 const s=state;
 if(season)body.append(seasonCard(s));
 expedition(s);
 const hero=card(titles[s.operation],'До '+s.weekEnd+' включительно · МСК');hero.classList.add('out-hero');
 hero.prepend(elem('span','field-label','ОПЕРАЦИЯ / АКТИВНА'));const bar=elem('progress');bar.max=7;bar.value=Math.min(s.total,7);
 hero.append(elem('strong','',s.total>=7?'Цель достигнута · выходов: '+s.total:s.total+' из 7 выходов союза'),bar);
 const plan=card('Оперативный план','Твой статус на сегодня · обновляется после подтверждённых действий.');plan.classList.add('out-plan');
 const goal=(label,detail,done,go)=>{
  const row=btn('',go,'out-goal');const mark=elem('span',done?'out-goal-mark done':'out-goal-mark');mark.append(glyph(done?'check':'target',20));
  const copy=elem('span','out-stack');copy.append(elem('b','',label),elem('small','',detail));row.append(mark,copy,elem('span','out-goal-arrow','›'));plan.append(row);
 };
 const jump=target=>()=>body.querySelector(target)?.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
 goal('Бонус дня',s.claimed?'Получено':'Доступно +'+s.bonus+' ✦',s.claimed,jump('.out-daily'));
 goal('Вклад в отряд',s.role?'Отряд: '+(roles[s.role]||s.role):'Выбери отряд · +10 ✦',!!s.role,jump('.out-team'));
 goal('Награда союза',s.chest?'Получено':s.total>=7&&s.contributed?'Доступно +60 ✦':Math.min(s.total,7)+' / 7 выходов',s.chest,jump('.out-team'));
 goal('Разведка',s.found+'/3 тайников · '+Math.max(0,6-s.opened.length)+' ходов',s.found>=3||s.opened.length>=6,()=>open('Разведка'));
 const daily=card('Бонус дня','Серия: '+s.streak+' дн. · От 20 до 50 Искр за ежедневный вход. Забирай каждый день до 00:00 МСК.');daily.classList.add('out-daily');
 daily.append(btn(s.claimed?'✓ Сегодня получено':'Забрать +'+s.bonus+' ✦',()=>request('claim'),'out-primary',s.claimed));
 const team=card('Командная операция','Выбери отряд один раз в день и получи 10 Искр. За 7 выходов за неделю каждый участник операции сможет забрать ещё 60 до конца воскресенья.');
 team.classList.add('out-team');team.append(squadOptions(s));
 if(s.role)team.append(elem('p','','Сегодня ваш отряд · '+roles[s.role]));
 team.append(btn(s.chest?'✓ Награда получена':s.total<7?'До награды · '+(7-s.total)+' вых.':s.contributed?'Забрать +60 ✦':'Сначала выберите отряд',()=>request('chest'),'out-primary',s.chest||s.total<7||!s.contributed));
}
function sectorMap(s){
 const end=s.found===3||s.opened.length>=6;
 const map=elem('section','exp-sector-map');
 const stats=elem('div','exp-totals');
 stats.append(elem('strong','','Тайники '+s.found+'/3'),elem('span','','Ходов: '+(end?0:6-s.opened.length)));
 const grid=elem('div','out-grid out-map');
 for(let i=1;i<=9;i++){
  const hit=s.hits.includes(i),seen=s.opened.includes(i);
  const b=btn('',()=>request('scan',i),hit?'out-hit':seen?'out-miss':'',seen||end);
  b.append(elem('small','exp-cell-index',String(i).padStart(2,'0')));
  if(hit||!seen)b.append(glyph(hit?'gem':'target',23));
  else b.append(elem('strong','',String(s.clues[i])));
  b.style.backgroundPosition=((i-1)%3)*50+'% '+Math.floor((i-1)/3)*50+'%';
  b.setAttribute('aria-label','Сектор '+i+(hit?' · тайник':seen?' · рядом тайников: '+s.clues[i]:''));
  grid.append(b);
 }
 map.append(stats,grid,elem('p','',end?'Разведка окончена. Новая карта в 00:00 МСК.':'Число в открытом секторе — тайники по соседству по вертикали и горизонтали.'));
 return map;
}
function scan(){
 const s=state;
 const box=card('Тайники перевала','Три тайника в девяти секторах. До шести ходов в день.');
 box.append(sectorMap(s));
 if(Number.isInteger(s.route)&&!s.completed)box.append(btn('К экспедиции',()=>open('События'),'out-primary'));
}
function applyLight(value){
 const level=Math.min(100,Math.max(0,Number(value)||0));
 log.style.setProperty('--wall-dim',String((100-level)/100));
 return level;
}
let light=78;
try{light=Number(localStorage.getItem('syndicate:wallLight')??78)}catch{}
light=applyLight(Number.isFinite(light)?light:78);
let shopFilter='all',affordable=false;
const validPrice=(s,id)=>Object.prototype.hasOwnProperty.call(s.prices||{},id)&&Number.isFinite(Number(s.prices[id]))&&Number(s.prices[id])>=0;
const available=(s,id)=>(id!==mascotId||Object.hasOwn(s,'mascot'))&&(validPrice(s,id)||s.owned.includes(id));
const featured=[
 ['НОЧНОЙ ДОЗОР','Холодное сияние и знак разведки','northern','pilot'],
 ['ЛЕГЕНДА СОЮЗА','Тёплый горизонт и царский знак','sunset','crown'],
 ['ПОЛЯРНЫЙ СЛЕД','Северное сияние и знак лиса','aurora','fox']
];
function shop(){
 const s=state;
 const stock=Object.keys(items).filter(id=>available(s,id)),count=s.owned.filter(id=>stock.includes(id)).length;
 const hero=card('Арсенал стиля','Покупки действуют на твоём аккаунте. Выбери собственный образ.');hero.classList.add('out-inventory-hero');
 const summary=elem('div','out-inv-summary');summary.append(money(s.balance),elem('span','','Коллекция '+count+' / '+stock.length),elem('span','',s.skin||s.badge||s.mascot?'Стиль активен':'Стиль не выбран'));hero.append(summary);
 if(shopFilter==='all'&&!affordable){
  const rail=elem('div','out-featured');rail.setAttribute('aria-label','Подборки оформления');
  for(const [name,desc,skin,badge] of featured){
   if(!available(s,skin)||!available(s,badge))continue;
   const tile=btn('',()=>viewWall(skin),'out-featured-tile');tile.setAttribute('aria-label','Подборка · '+name);
   const img=elem('img');img.src='art/'+skin+'-small.webp?v=1';img.alt='';img.loading='lazy';
   const mark=elem('span','out-featured-glyph');mark.append(glyph(badge,28));
   const words=elem('span','out-featured-title');words.append(elem('b','',name),elem('small','',desc));
   tile.append(img,mark,words);rail.append(tile);
  }
  hero.append(rail,elem('small','out-feature-note','Подборки — идеи оформления; предметы приобретаются отдельно.'));
 }
 const filters=elem('div','out-shop-filter');
 const categories=[['all','Все предметы'],['skin','Фоны'],['badge','Знаки']];
 if(stock.includes(mascotId))categories.push(['mascot','Облики Синдикаши']);
 categories.push(['owned','Моя коллекция · '+count]);
 for(const [id,title] of categories){
  const b=btn(title,()=>{shopFilter=id;confirmItem='';render(true)},shopFilter===id?'out-active':'');
  b.setAttribute('aria-pressed',String(shopFilter===id));filters.append(b);
 }
 body.append(filters);
 const afford=btn(affordable?'✓ По балансу':'Доступно по балансу',()=>{affordable=!affordable;confirmItem='';render(true)},'out-affordable');afford.setAttribute('aria-pressed',String(affordable));body.append(afford);
 const selected=stock.filter(id=>(shopFilter==='all'||shopFilter==='owned'&&s.owned.includes(id)||items[id][1]===shopFilter)&&(!affordable||s.owned.includes(id)||validPrice(s,id)&&Number(s.prices[id])<=s.balance));
 if(!selected.length){const empty=card(shopFilter==='owned'?'Коллекция пока пуста':'Нет доступных предметов','Зарабатывай Искры в событиях и разведке, затем выбирай оформление в магазине.');empty.append(btn('Все предметы',()=>{shopFilter='all';affordable=false;render(true)},'out-primary'));return}
 for(const kind of ['skin','badge','mascot']){
  const list=selected.filter(id=>items[id][1]===kind);
  if(!list.length)continue;
  const [title,hint]={
   skin:['Фоны общего чата','Нажми на фон для полноэкранного просмотра. Он виден только тебе.'],
   badge:['Знаки рядом с ником','Открой знак и посмотри, как он будет выглядеть рядом с ником.'],
   mascot:['Облики Синдикаши','NULL доступен всегда. Выбранный облик сохраняется в аккаунте.']
  }[kind];
  const box=card(title,hint);
  const grid=elem('div',kind==='skin'?'out-posters':'out-badges');box.append(grid);
  if(kind==='skin'){
   const label=elem('label','out-light'),slider=elem('input'),value=elem('output','',light+'%');
   slider.type='range';slider.min='0';slider.max='100';slider.value=light;slider.setAttribute('aria-label','Яркость фона');
   const dim=()=>grid.style.setProperty('--wall-dim',String((100-light)/100));dim();
   slider.oninput=()=>{light=applyLight(slider.value);value.textContent=light+'%';dim()};
   slider.onchange=()=>{try{localStorage.setItem('syndicate:wallLight',String(light))}catch{}};
   label.append('Яркость',slider,value);box.append(label);
  }
  for(const id of list){
   const [title]=items[id],bought=s.owned.includes(id),active=s[kind]===id,price=s.prices?.[id],short=!bought&&(!validPrice(s,id)||s.balance<price);
   const line=elem('div','out-item'),info=elem('div','out-stack');
   line.dataset.owned=String(bought);line.dataset.active=String(active);
   info.append(elem('b','',title),elem('small','out-item-state',active?'✓ Выбрано':bought?'В коллекции':short?'Нужно ещё '+(Number(price)-s.balance)+' ✦':'Доступно'));
   const act=btn(active?(kind==='mascot'?'Выбрать NULL':'Снять'):bought?'Выбрать':price+' ✦',()=>{
    if(bought)return request(active?'remove':'equip',active?kind:id);
    confirmItem=confirmItem===id?'':id;render();
   },'out-buy',short);
   act.setAttribute('aria-label',title+' · '+act.textContent);
   if(kind==='skin'){
    const tile=btn('',()=>viewWall(id),'out-poster');tile.setAttribute('aria-label','Посмотреть · '+title);
    const img=elem('img');img.alt='';img.src='art/'+id+'-small.webp?v=1';img.decoding='async';img.loading='lazy';
    tile.append(img,glyph(active?'check':'expand',18));line.append(tile,info,act);
   }else if(kind==='mascot'){
    const sample=btn('',()=>{
     if(!window.Sindikasha)return;
     modal.close();window.Sindikasha.open(entry,'home','white');
    },'out-sample',!window.Sindikasha);
    sample.setAttribute('aria-label','Посмотреть · '+title);sample.append(glyph('expand',23));
    line.append(sample,info,act);
   }else{
    const icon=btn('',()=>viewBadge(id),'out-sample '+id);icon.setAttribute('aria-label','Посмотреть · '+title);icon.append(glyph(id,34));line.append(icon,info,act);
   }
   grid.append(line);
   if(confirmItem===id)grid.append(btn('Купить «'+title+'» за '+price+' ✦',()=>{confirmItem='';request('buy',id)},'out-primary out-confirm'));
  }
 }
 body.append(elem('p','','Искры выдаются за активность. Переводить их другим игрокам или обменивать на деньги нельзя.'));
}
function previewAction(view,id){
 const [title,kind]=items[id],s=state,owned=s.owned.includes(id),equipped=s[kind]===id,price=s.prices?.[id],short=!owned&&(!validPrice(s,id)||s.balance<price);
 const footer=elem('div','out-preview-actions');
 const get=btn(equipped?'Снять':owned?'Выбрать':short?'Не хватает Искр':'К покупке · '+price+' ✦',()=>{
  view.close();
  if(owned)request(equipped?'remove':'equip',equipped?kind:id);
  else{shopFilter=kind;affordable=false;confirmItem=id;render(true);requestAnimationFrame(()=>body.querySelector('.out-confirm')?.scrollIntoView({block:'center'}))}
 },'out-primary',short);
 footer.append(elem('small','',equipped?'Выбрано':owned?'В коллекции':'Баланс: '+s.balance+' ✦'),get);return footer;
}
function viewWall(id){
 const title=items[id][0],view=elem('dialog','out-view'),img=elem('img'),bar=elem('div','out-viewbar');
 const close=btn('',()=>view.close(),'out-close');close.setAttribute('aria-label','Назад в магазин');close.append(glyph('close'));
 view.setAttribute('aria-label',title);bar.append(elem('strong','',title),close);
 img.alt=title;img.src='art/'+id+'.webp?v=1';
 img.onerror=()=>{img.replaceWith(elem('p','','Не удалось загрузить фон. Проверь подключение.'))};
 const footer=previewAction(view,id);
 const label=elem('label','out-preview-light'),slider=elem('input');slider.type='range';slider.min='0';slider.max='100';slider.value=light;slider.setAttribute('aria-label','Яркость предпросмотра');
 const paint=()=>img.style.filter='brightness('+Math.max(.15,Number(slider.value)/100)+')';slider.oninput=paint;label.append('Яркость просмотра',slider);footer.prepend(label);paint();
 view.append(img,bar,footer);root.append(view);
 view.onclose=()=>view.remove();view.onclick=e=>{if(e.target===view)view.close()};view.showModal();
}
function viewBadge(id){
 const title=items[id][0],view=elem('dialog','out-view out-badge-view'),bar=elem('div','out-viewbar');
 const close=btn('',()=>view.close(),'out-close');close.setAttribute('aria-label','Назад в магазин');close.append(glyph('close'));
 view.setAttribute('aria-label',title);bar.append(elem('strong','',title),close);
 const stage=elem('div','out-badge-stage'),medal=elem('div','out-badge-medal');medal.append(glyph(id,108));stage.append(medal,elem('h3','',title),elem('small','','Так выглядит знак в общем чате'));
 const sample=elem('div','out-badge-chat'),name=elem('strong','',window.chatCtx?.data()?.nick||'Ваш ник');name.append(glyph(id,19));sample.append(name,elem('span','','Сообщение в общем чате'));stage.append(sample);
 view.append(bar,stage,previewAction(view,id));root.append(view);view.onclose=()=>view.remove();view.showModal();
}
function history(){
 const summary=card('Движение Искр','По последним 15 операциям');
 const totals=elem('div','exp-totals');
 for(const sign of [1,-1]){
  const sum=state.history.reduce((n,op)=>n+(op.amount*sign>0?Number(op.amount):0),0);
  totals.append(elem('b',sign>0?'out-plus':'',(sign>0?'Получено +':'Потрачено ')+Math.abs(sum)+' ✦'));
 }
 summary.append(totals);
 const box=card('Последние начисления и покупки','До 15 операций · время по Москве');
 if(!state.history.length)box.append(elem('p','','Здесь появится первая награда.'));
 for(const op of state.history){
  const line=elem('div','out-item'),info=elem('div','out-stack');
  info.append(elem('b','',items[op.detail]?.[0]||roles[op.detail]||reasons[op.reason]),elem('small','',new Date(op.at_time).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})));
  line.append(info,elem('strong',op.amount>0?'out-plus':'',(op.amount>0?'+':'')+op.amount+' ✦'));box.append(line);
 }
}
let endCeremony;
function stopCeremony(){
 endCeremony?.();
 endCeremony=undefined;
}
function showCeremony(moment,receipt){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const stage=elem('div','reward-scene'),canvas=elem('canvas');
 canvas.setAttribute('aria-hidden','true');
 const skip=btn('Пропустить',()=>{
  endCeremony?.();
  endCeremony=undefined;
  receipt.querySelector('.field-earned-go')?.focus({preventScroll:true});
 },'reward-skip');
 stage.hidden=true;
 stage.append(canvas,skip);
 receipt.before(stage);
 let dispose;
 endCeremony=()=>{
  dispose?.();
  stage.remove();
 };
 import('./expedition-reward-scene.js?v=1').then(({mountExpeditionRewardScene})=>{
  if(!stage.isConnected||!modal.open)return;
  stage.hidden=false;
  const rarity=moment.kind==='expedition'?['rare','epic','legendary'][state.route]:'common';
  dispose=mountExpeditionRewardScene(canvas,{rarity});
  if(!dispose){stopCeremony();return}
  canvas.addEventListener('webglcontextlost',stopCeremony,{once:true});
 }).catch(()=>{
  if(stage.isConnected)stopCeremony();
 });
}
function render(reset=false){
 stopCeremony();
 const top=reset?0:body.scrollTop;
 const close=btn('',()=>modal.close(),'out-close');close.append(glyph('close'));close.setAttribute('aria-label','Закрыть');
 head.replaceChildren(elem('h2','','Центр союза'),money(state?.balance,()=>open('История')),close);
 const pages={'События':events,'Разведка':scan,'Магазин':shop,'История':history};
 tabs.replaceChildren(...Object.keys(pages).map((t,i)=>{
  const b=btn(t,()=>open(t),tab===t?'out-active':'');
  b.prepend(glyph(['event','target','bag','history'][i],19));b.setAttribute('aria-pressed',String(tab===t));return b;
 }));
 status.replaceChildren();body.replaceChildren();
 if(error){status.append(elem('span','',error),btn('Обновить',()=>request()));return}
 if(rewardMoment){
  const moment=elem('section','field-earned'),visual=elem('div','field-earned-visual'),copy=elem('div','field-earned-copy');
  visual.append(glyph(rewardMoment.kind==='expedition'?'gem':'spark',36));
  for(let n=0;n<12;n++){const ray=elem('i');ray.style.setProperty('--a',n*30+'deg');visual.append(ray)}copy.append(elem('small','','НАГРАДА ПОДТВЕРЖДЕНА'),elem('strong','','+'+rewardMoment.amount+' ✦'),elem('span','','Баланс: '+rewardMoment.balance+' Искр'));
  moment.dataset.kind=rewardMoment.kind;moment.append(visual,copy,btn('Магазин',()=>open('Магазин'),'field-earned-go'));status.append(moment);
  if(['expedition','claim','season'].includes(rewardMoment.kind))showCeremony(rewardMoment,moment);
 }else if(notice)status.textContent=notice;
 if(notice&&state?.delta>0&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  const wallet=head.querySelector('.out-money');
  wallet?.animate?.([{transform:'scale(1)'},{transform:'scale(1.13)',offset:.45},{transform:'scale(1)'}],{duration:480,easing:'ease-out'});
  status.classList.remove('out-earned');void status.offsetWidth;status.classList.add('out-earned');
 }else status.classList.remove('out-earned');
 if(state)pages[tab]();else body.append(elem('p','','Загружаем данные…'));
 body.scrollTop=top;
}
modal.addEventListener('close',()=>{if(!modal.open)stopCeremony()});
modal.addEventListener('click',e=>{if(e.target===modal){const r=modal.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)modal.close()}});
preview();
window.SyndicateRewards={
 read(){return state?{day:state.day,advice:expeditionAdvice(),operation:titles[state.operation]||'Операция',bonus:Number(state.bonus)||0,claimed:!!state.claimed,role:state.role||'',chest:!!state.chest,contributed:!!state.contributed,total:Number(state.total)||0,balance:Number(state.balance)||0,mascot:state.mascot===mascotId?mascotId:null,found:Number(state.found)||0,opened:Array.isArray(state.opened)?state.opened.length:0}:null},
 open(route){const routes={events:'События',scan:'Разведка',shop:'Магазин',history:'История'};if(routes[route])open(routes[route])}
};
const refresh=()=>{if(navigator.onLine!==false&&!document.hidden&&Date.now()-last>120000&&(modal.open||!home.hidden||document.body.classList.contains('chat')))request()};
document.addEventListener('visibilitychange',refresh);
window.addEventListener('syndicate:app-ready',refresh);
const pagesObserver=new MutationObserver(refresh);
for(const section of [home,document.getElementById('chat')])if(section)pagesObserver.observe(section,{attributes:true,attributeFilter:['hidden']});
if(window.chatCtx?.data())refresh();
})();
