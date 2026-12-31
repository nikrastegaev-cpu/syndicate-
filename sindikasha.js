/* Синдикаша — локальный справочник. Открывается только по запросу игрока. */
(()=>{
'use strict';
const by=id=>document.getElementById(id);
if(!by('home')||!by('profileHome'))return;
const langs=['ru','uk','en','de','bg','ar'];
const lang=()=>{try{return Math.max(0,langs.indexOf(localStorage.getItem('lang')||document.documentElement.lang))}catch(_){return 0}};
const tr=a=>a[lang()]||a[2]||a[0];
const L={title:['Синдикаша','Синдікаша','Sindikasha','Sindikasha','Синдикаша','سينديكاشا'],
 open:['Спросить Синдикашу','Запитати Сіндікашу','Ask Sindikasha','Sindikasha fragen','Попитай Синдикаша','اسأل سينديكاشا'],
 close:['Закрыть','Закрити','Close','Schließen','Затвори','إغلاق'],
 next:['Следующая подсказка','Наступна підказка','Next tip','Nächster Tipp','Следващ съвет','النصيحة التالية'],
 topics:['Разделы','Розділи','Topics','Themen','Раздели','المواضيع'],
 welcome:['Привет, боец!','Привіт, боєць!','Welcome, fighter!','Willkommen, Kämpfer!','Здравей, боец!','أهلاً أيها المقاتل!']};
const topics=[
 ['home','welcome',['Союз','Союз','Alliance','Allianz','Съюз','التحالف'],['Загляни в Центр союза за заданиями и наградами.','Зазирни до Центру союзу за завданнями й нагородами.','Visit the alliance hub for missions and rewards.','Im Allianzzentrum findest du Aufgaben und Belohnungen.','В центъра на съюза има задачи и награди.','تجد المهام والمكافآت في مركز التحالف.']],
 ['chat','help',['Чаты','Чати','Chats','Chats','Чатове','الدردشات'],['Зажми сообщение: там ответы, реакции и закладки. Личные диалоги — во вкладке «Личные».','Затисни повідомлення: там відповіді, реакції та закладки. Особисті — у вкладці «Особисті».','Press and hold a message for replies, reactions and bookmarks. Private chats are in the personal tab.','Halte eine Nachricht gedrückt für Antworten, Reaktionen und Lesezeichen. Private Chats findest du im persönlichen Tab.','Задръж съобщение за отговор, реакция и отметка. Личните чатове са отделно.','اضغط مطولاً على الرسالة للرد والتفاعل والإشارات المرجعية. الدردشات الخاصة في تبويبها.']],
 ['roster','salute',['Участники','Учасники','Members','Mitglieder','Участници','الأعضاء'],['Нажми на участника, чтобы посмотреть его профиль и ранг.','Натисни на учасника, щоб переглянути профіль і ранг.','Tap a member to view their profile and rank.','Tippe auf ein Mitglied, um Profil und Rang zu sehen.','Докосни участник за профил и ранг.','اضغط على عضو لعرض ملفه ورتبته.']],
 ['profile','proud',['Рамки и профиль','Рамки й профіль','Frames & profile','Rahmen & Profil','Рамки и профил','الإطارات والملف'],['Собирай рамки за активность. Установить открытую рамку можно в коллекции профиля.','Збирай рамки за активність. Встановити відкриту рамку можна в колекції профілю.','Earn frames through activity. Equip unlocked frames from your profile collection.','Verdiene Rahmen durch Aktivität. Wähle freigeschaltete Rahmen in deiner Sammlung.','Печели рамки с активност. Избери отключена рамка в колекцията.','اكسب الإطارات بالنشاط. اختر إطاراً مفتوحاً من مجموعتك.']],
 ['news','help',['Новости','Новини','News','News','Новини','الأخبار'],['В объявлениях — новости руководства, реакции и комментарии.','В оголошеннях — новини керівництва, реакції та коментарі.','Announcements contain leadership news, reactions and comments.','Ankündigungen enthalten Neuigkeiten, Reaktionen und Kommentare.','В обявите има новини, реакции и коментари.','تتضمن الإعلانات أخبار القيادة والتفاعلات والتعليقات.']],
 ['adm','salute',['Штаб','Штаб','HQ','Hauptquartier','Щаб','المقر'],['Штаб доступен участникам с соответствующими полномочиями. Там управление приглашениями и составом.','Штаб доступний учасникам із відповідними правами. Там керування запрошеннями та складом.','HQ is available to authorized members for invitations and roster management.','Das Hauptquartier ist für berechtigte Mitglieder zur Verwaltung von Einladungen und Mitgliedern.','Щабът е за упълномощени членове за покани и състав.','المقر للأعضاء المخولين بإدارة الدعوات والقائمة.']],
 ['settingsPage','idle',['Настройки','Налаштування','Settings','Einstellungen','Настройки','الإعدادات'],['В настройках профиля меняй тему, язык и уведомления.','У налаштуваннях профілю змінюй тему, мову й сповіщення.','Change your theme, language and notifications in profile settings.','Ändere Thema, Sprache und Benachrichtigungen in den Profileinstellungen.','Промени тема, език и известия в настройките на профила.','غيّر المظهر واللغة والإشعارات في إعدادات الملف.']]
];
const WARRIOR=`<svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="44" fill="#e1edff"/><rect x="11" y="21" width="78" height="58" rx="28" fill="#102640"/><path d="M34 41v10m32-10v10M43 60q7 8 14 0" fill="none" stroke="#62f3ff" stroke-width="6" stroke-linecap="round"/></svg>`;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
let modal=null,returnTo=null,rendererPromise=null;
function loadRenderer(){
 if(window.Sindikasha3D)return Promise.resolve(window.Sindikasha3D);
 if(!rendererPromise)rendererPromise=new Promise((resolve,reject)=>{
  const src=document.querySelector('meta[name="sindikasha-renderer"]')?.dataset.src;
  if(!src){reject(Error('missing renderer'));return}
  const script=el('script');script.src=src;script.onload=()=>window.Sindikasha3D?resolve(window.Sindikasha3D):reject(Error('renderer'));script.onerror=()=>{script.remove();rendererPromise=null;reject(Error('renderer'))};document.head.append(script);
 });return rendererPromise;
}
const local=(ru,en)=>lang()===0?ru:en;
const missionText=()=>{
 const state=window.SyndicateRewards?.read();
 if(!state)return local('Данные операций пока не загружены. Открой Центр союза, чтобы получить текущий статус.','Operation data is not loaded yet. Open the alliance hub for the current status.');
 if(!state.claimed)return local('Сегодня доступен бонус +'+state.bonus+' Искр. Забери его в Центре союза.','Today’s bonus: +'+state.bonus+' Sparks. Claim it in the alliance hub.');
 if(!state.role)return local('Бонус получен. Следующее задание: выбери отряд в операции «'+state.operation+'».','Bonus claimed. Your next task: select a squad for “'+state.operation+'”.');
 if(!state.chest&&state.total>=7&&state.contributed)return local('Цель союза выполнена. Тебе доступна награда операции +60 Искр.','Alliance objective complete. Your operation reward of +60 Sparks is available.');
 return local('Операция «'+state.operation+'»: '+Math.min(7,state.total)+'/7 выходов. Баланс '+state.balance+' Искр.','Operation “'+state.operation+'”: '+Math.min(7,state.total)+'/7 outings. Balance: '+state.balance+' Sparks.');
};
const actual=(route)=>{
 if(['events','scan','shop','history'].includes(route)){
  document.querySelector('nav [data-t="home"]')?.click();window.SyndicateRewards?.open(route);return;
 }
 if(route==='frames'||route==='settingsPage'){
  document.querySelector('nav [data-t="profile"]')?.click();
  by(route==='frames'?'openFrames':'settingsOpen')?.click();return;
 }
 if(route==='dm'){document.querySelector('nav [data-t="chat"]')?.click();by('dmTab')?.click();return}
 const b=document.querySelector('nav [data-t="'+route+'"]');if(b&&!b.hidden)b.click()
};
// Nearest utterance classifier. IDF downweights overlapping character
// n-grams. No messages, names or account keys leave this dialog.
const samples={
 events:'бонус дня|события|что сегодня делать|какая награда за операцию|как забрать сундук союза|как получить награду|задание союза|как заработать искры|открыть сундук|мой вклад|операция|missions|operation|reward|claim bonus|earn sparks|events',
 scan:'разведка|где тайники|сколько ходов осталось|открыть сектор|разведку|scout|scan|cache|moves left',
 shop:'магазин|на что хватит моих искр|что могу купить|хватит ли на покупку|что мне доступно|цена предмета|сколько стоит|фоны чата|как поставить знак|shop|buy|store|wallpaper|skin|how much',
 history:'сколько у меня искр|искры|баланс|сколько денег|история начислений|история покупок|balance|history|my sparks',
 frames:'рамки|какая следующая рамка|сколько осталось до рамки|как получить рамку|достижения|надеть рамку|профиль|аватар|frame|achievements|profile',
 dm:'личные сообщения|личка|написать в личку|найти диалог|direct|private chat|dm',
 chat:'общий чат|чаты|закладки|сохранить сообщение|стикеры|chat|bookmarks',
 roster:'участники|список игроков|участника|members|roster',
 news:'новости|объявления|опросы|news',
 settingsPage:'настройки|сменить тему|звук|изменить язык|settings|theme|language|sound',
 hello:'привет|что ты умеешь|помоги|спасибо|кто ты|hello|help|thanks'
};
function grams(q){
 const v=new Set();
 for(const w of q.toLowerCase().replace(/ё/g,'е').split(/[^а-яa-z0-9]+/).filter(w=>w.length>1)){
  const s=' '+w+' ';
  for(const n of [2,3])for(let i=0;i<=s.length-n;i++)v.add(s.slice(i,i+n))
 }
 return v
}
const reference=new Map();
for(const entry of document.querySelectorAll('#faqHub details')){
 const title=entry.querySelector('summary')?.textContent.trim(),body=entry.querySelector('p')?.textContent.trim();
 if(!title||!body)continue;
 const id='faq'+reference.size;reference.set(id,entry);samples[id]=title
}
const examples=[],df=new Map();
for(const [id,set] of Object.entries(samples))for(const phrase of set.split('|')){
 const v=grams(phrase);examples.push([id,v]);for(const token of v)df.set(token,(df.get(token)||0)+1)
}
const weight=t=>Math.log((examples.length+1)/(1+(df.get(t)||0)));
function predict(q){
 const x=grams(q);let best=.35,label='';
 for(const [id,v] of examples){
  let common=0,all=0;
  for(const token of x){all+=weight(token);if(v.has(token))common+=weight(token)}
  for(const token of v)all+=weight(token);
  const score=2*common/all;
  if(score>best){best=score;label=id}
 }
 return label
}
function open(source,initial){
 if(modal||document.querySelector('dialog[open]'))return;
 returnTo=source;
 const d=modal=el('dialog','sg-dialog sg-command');d.id='sindikasha';d.setAttribute('aria-labelledby','sg-title');
 const head=el('div','sg-headline'),title=el('h2','',tr(L.title)),close=el('button','sg-close','×');
 const eyebrow=el('small','sg-eyebrow',local('ИИ-помощник · Бесплатно','Free AI assistant')),names=el('div','sg-names');names.append(title,eyebrow);
 title.id='sg-title';close.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6 18 18M6 18 18 6"/></svg>';close.type='button';close.setAttribute('aria-label',tr(L.close));head.append(names,close);
 const art=el('div','sg-art'),fallback=el('div','sg-fallback');fallback.innerHTML=WARRIOR;art.append(fallback);
 const thread=el('div','sg-thread');thread.setAttribute('role','log');
 const text=el('div','sg-copy'),heading=el('strong'),tip=el('p');text.append(heading,tip);
 const buttons=el('div','sg-topics');buttons.setAttribute('role','group');buttons.setAttribute('aria-label',tr(L.topics));
 let renderer=null,pendingRoute='',previous='',lastProduct='';
 const action=el('button','sg-action');action.type='button';
 const query=el('form','sg-query'),input=el('input');input.type='text';input.maxLength=220;input.placeholder=local('Спроси о Syndicate…','Ask about Syndicate…');input.setAttribute('aria-label',input.placeholder);
 const send=el('button','sg-send','↑');send.type='submit';send.setAttribute('aria-label',local('Спросить','Ask'));query.append(input,send);
 const routes=['events','chat','roster','frames','news','adm','settingsPage'];
 function answer(id,q='',product=null){
  const s=window.SyndicateRewards?.read(),i=routes.indexOf(id);
  let mood=topics[i]?.[1]||'help',reply=i>=0?tr(topics[i][3]):'',route=id,label=local('Открыть раздел','Open section');
  if(reference.has(id)){
   const record=reference.get(id);
   reply=record.querySelector('p').textContent.trim();route='';
  }else if(id==='frames'){
   const next=by('pmNext'),meter=next?.querySelector('progress');
   if(meter&&!next.hidden){
    const target=next.querySelector('strong')?.textContent;
    reply=local('Ближайшая рамка «'+target+'». Прогресс '+meter.value+' из '+meter.max+'. Осталось '+(meter.max-meter.value)+'.','Next frame '+target+' · '+meter.value+'/'+meter.max+'.')+' '+reply
   }
   label=local('К коллекции','View collection')
  }else if(id==='events'){
   reply=missionText();label=local('К операции','View operation');
   if(s&&q)reply+=' '+local('Для сундука нужны твой вклад и 7 выходов союза. Сейчас '+s.total+'/7.','The chest requires your contribution and 7 alliance outings. Now '+s.total+'/7.');
  }else if(id==='shop'){
   label=local('В магазин','Shop');
   const stock=(s?.stock||[]).filter(p=>!p.owned).sort((a,b)=>a.price-b.price);
   const p=product||stock[0];
   if(p){
    lastProduct=p.name;const diff=p.price-s.balance;
    reply=local('У тебя '+s.balance+' Искр. «'+p.name+'» стоит '+p.price+'. ','Balance '+s.balance+'. '+p.name+' costs '+p.price+'. ')+
      (p.owned?local('Уже в коллекции.','Already owned.'):diff>0?local('Не хватает '+diff+'.','You need '+diff+' more.'):local('После покупки останется '+(-diff)+'.','You would have '+(-diff)+' left.'));
    if(!product)reply+=' '+stock.slice(1).filter(p=>p.price<=s.balance).map(p=>p.name+' · '+p.price).join(', ')
   }else reply=local('Открой магазин, чтобы проверить ассортимент.','Open the shop to check availability.')
  }else if(id==='scan'){
   mood='salute';label=local('К карте','View map');
   reply=s?local('Тайники '+s.found+'/3. Осталось ходов — '+Math.max(0,6-s.opened)+'.','Caches '+s.found+'/3. Moves left '+Math.max(0,6-s.opened)+'.'):local('Открой карту разведки.','Open scouting.')
  }else if(id==='history'){
   label=local('История операций','View history');
   reply=s?local('На счёте '+s.balance+' Искр. ','Balance '+s.balance+' Sparks. ')+(!s.claimed?local('С бонусом дня будет '+(s.balance+s.bonus)+'.','With today’s bonus '+(s.balance+s.bonus)+'.'):''):missionText()
  }else if(id==='dm'){
   reply=local('Открой «Личные», выбери собеседника и нажми на лупу, чтобы найти сообщение.','Open private chats and use the magnifier in a conversation.');label=local('Личные сообщения','Private chats')
  }else if(i<0){
   route='';reply=(id==='hello'?'':local('Не уверен, что понял. ','I’m not sure. '))+local('Могу рассчитать, на что хватит Искр, проверить ходы в разведке или подсказать, как получить награду.','I can check your budget, scouting moves or mission progress.')
  }
  if(id==='adm'&&document.querySelector('nav [data-t="adm"]')?.hidden)route='';
  previous=id;
  if(q){
   thread.querySelector(".sg-ideas")?.remove();
   const past=text.cloneNode(true);past.className='sg-past';text.before(past,el('div','sg-user',q));
   while(thread.children.length>24)thread.firstElementChild.remove()
  }
  d.dataset.mood=mood;renderer?.mood(mood);
  heading.textContent=q?tr(L.title):i===0?tr(L.welcome):tr(topics[i][2]);tip.textContent=reply;
  action.hidden=!route;action.textContent=label+'  →';action.onclick=()=>{pendingRoute=route;d.close()};
  if(q)requestAnimationFrame(()=>thread.scrollTop=thread.scrollHeight)
 }
 function ask(q){
  const stock=window.SyndicateRewards?.read()?.stock||[],words=q.toLowerCase();
  const product=stock.find(p=>words.includes(p.name.toLowerCase()));
  const follow=/^(а )?(сколько( еще| ещё| осталось)?|хватит|и что дальше|что дальше|а дальше|how much|and now)[?!. ]*$/.test(words);
  const id=product?'shop':follow&&previous?previous:predict(q);
  answer(id,q,product||(follow&&id==='shop'?stock.find(p=>p.name===lastProduct):null))
 }
 for(const [id,name] of [['shop',local('Что могу купить?','What can I buy?')],['scan',local('Разведка','Scouting')],['history',local('Баланс','Balance')],...topics.map((t,i)=>[routes[i],tr(t[2])])]){
  if(id==='adm'&&document.querySelector('nav [data-t="adm"]')?.hidden)continue;
  const b=el('button','',name);b.type='button';b.onclick=()=>answer(id,name);buttons.append(b)
 }
 query.onsubmit=e=>{e.preventDefault();const q=input.value.trim();if(q){input.value='';ask(q)}};
 const finish=()=>{if(modal!==d)return;modal=null;renderer?.dispose();d.remove();try{returnTo?.focus({preventScroll:true})}catch(_){}returnTo=null;if(pendingRoute)requestAnimationFrame(()=>actual(pendingRoute))};
 close.onclick=()=>d.close();d.addEventListener('close',finish);d.addEventListener('cancel',e=>{e.preventDefault();d.close()});
 head.prepend(art);thread.append(text,action);d.append(head,thread,buttons,query);document.body.append(d);
 answer(routes[Math.max(0,topics.findIndex(t=>t[0]===initial))]);
 const ideas=el('div','sg-ideas');
 ideas.append(el('small','',local('С чего начнём?','Suggestions')));
 for(const [id,q] of [['events',local('Как забрать сундук союза?','How do I get the chest?')],['shop',local('На что хватит моих Искр?','What can I afford?')],['scan',local('Сколько ходов у меня осталось?','How many moves are left?')]]){
  const b=el('button','',q);b.type='button';b.onclick=()=>answer(id,q);ideas.append(b)
 }
 thread.append(ideas);
 if(typeof d.showModal==='function'){d.showModal();close.focus({preventScroll:true})}
 else{d.setAttribute('open','');close.onclick=finish}
 loadRenderer().then(api=>{if(modal!==d)return;renderer=api.start(art,()=>{art.dataset.engine='fallback';fallback.hidden=false});if(renderer){fallback.hidden=true;renderer.mood(d.dataset.mood)}else{art.dataset.engine='fallback'}}).catch(()=>{if(modal===d)art.dataset.engine='fallback'});
}
function mount(id,topic){
 const target=by(id);if(!target)return;
 const b=el('button','sg-launch'),icon=el('span','sg-launch-icon','✦'),caption=el('span','',tr(L.open));
 b.type='button';b.append(icon,caption);b.onclick=()=>open(b,topic);
 target.append(b);
}
window.Sindikasha={open};
if(!by('outpost'))mount('home','home');
mount('profileHome','profile');mount('faq','home');mount('roster','roster');mount('settingsPage','settingsPage');
})();
