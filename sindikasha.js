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
const WARRIOR=`<svg viewBox="0 0 180 190" aria-hidden="true">
<defs><linearGradient id="sg-armor" x2="1" y2="1"><stop stop-color="#587ca8"/><stop offset="1" stop-color="#142437"/></linearGradient><radialGradient id="sg-sky"><stop stop-color="#427b9d" stop-opacity=".7"/><stop offset="1" stop-color="#0e1c32" stop-opacity="0"/></radialGradient></defs>
<ellipse fill="url(#sg-sky)" cx="90" cy="94" rx="88" ry="92"/><ellipse fill="#070e19" opacity=".8" cx="90" cy="179" rx="56" ry="8"/>
<g class="sg-body" stroke="#101c29" stroke-width="3" stroke-linejoin="round"><path fill="#992f4e" d="M58 93 34 157 74 168 106 162 150 157 121 93z"/>
<path fill="#263951" d="M63 139h24l-3 35-30 4 2-17zm54 0H93l3 35 30 4-2-17z"/>
<path fill="url(#sg-armor)" d="m60 92-26 14-9 33 17 10 17-28 1 32h59l1-32 17 28 17-10-9-33-26-14z"/>
<path fill="#d89e52" d="m62 101 28 16 28-16-9 31H71z"/><path fill="#c6d9e8" d="m90 112 9 10-9 12-9-12z"/><path fill="#2c3c4f" d="M59 139h61v10H59z"/><path fill="#efb75a" d="M84 139h12v10H84z"/>
<g class="sg-arm"><path fill="#466483" d="m132 107 19 6-4 19-17-1z"/><path fill="#dca681" d="M142 123q12-4 13 5l-2 12-13-1z"/></g></g>
<g class="sg-head" stroke="#151e2f" stroke-width="3" stroke-linejoin="round">
<path fill="#dca681" d="M56 59h68v21q-8 22-34 25T56 80z"/><path fill="#96624e" d="M56 78q34 22 68 0l-4 10q-30 19-60-1z"/>
<path fill="url(#sg-armor)" stroke="#a3bfd5" d="M46 69l7-29 17-15h40l17 15 7 29-20-9H66z"/>
<path stroke="none" fill="#efb75a" d="M85 35h10l10 10-15 18-15-18z"/><path fill="none" stroke="#c3d6e5" d="M62 43l9-10m47 10-9-10"/>
<g class="sg-eyes" fill="#182634" stroke="none"><rect x="69" y="71" width="10" height="9" rx="4"/><rect x="101" y="71" width="10" height="9" rx="4"/></g>
<path class="sg-smile" fill="none" stroke="#6b3940" stroke-linecap="round" d="M83 88q7 8 14 0"/><path class="sg-think" fill="none" stroke="#6b3940" stroke-linecap="round" d="M85 91h10"/>
</g></svg>`;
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
function open(source,initial){
 if(modal||document.querySelector('dialog[open]'))return;
 returnTo=source;
 const d=modal=el('dialog','sg-dialog sg-command');d.id='sindikasha';d.setAttribute('aria-labelledby','sg-title');
 const head=el('div','sg-headline'),title=el('h2','',tr(L.title)),close=el('button','sg-close','×');
 const eyebrow=el('small','sg-eyebrow',local('ПОЛЕВОЙ ПОМОЩНИК','FIELD ASSISTANT')),names=el('div','sg-names');names.append(eyebrow,title);
 title.id='sg-title';close.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6 18 18M6 18 18 6"/></svg>';close.type='button';close.setAttribute('aria-label',tr(L.close));head.append(names,close);
 const art=el('div','sg-art'),fallback=el('div','sg-fallback');fallback.innerHTML=WARRIOR;art.append(fallback);
 const tag=el('span','sg-model-tag',local('ЛОКАЛЬНЫЙ · ГОТОВ','LOCAL · READY')),signal=el('span','sg-model-signal');art.append(tag,signal);
 const text=el('div','sg-copy'),heading=el('strong'),tip=el('p');tip.setAttribute('aria-live','polite');text.append(heading,tip);
 const buttons=el('div','sg-topics');buttons.setAttribute('role','group');buttons.setAttribute('aria-label',tr(L.topics));
 const next=el('button','sg-next',tr(L.next));next.type='button';let selected=0,tabs=[],renderer=null,pendingRoute='';
 const action=el('button','sg-action');action.type='button';
 const query=el('form','sg-query'),input=el('input');input.type='search';input.maxLength=140;input.placeholder=local('Спроси о наградах, событиях…','Ask about rewards, missions…');input.setAttribute('aria-label',input.placeholder);
 const send=el('button','sg-send','↑');send.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';send.type='submit';send.setAttribute('aria-label',local('Спросить','Ask'));query.append(input,send);
 const question=el('div','sg-question');question.hidden=true;
 const setMood=m=>{d.dataset.mood=m;renderer?.mood(m);};
 const setAction=(route,label)=>{action.hidden=!route;action.textContent=label||'';action.onclick=()=>{pendingRoute=route;d.close()}};
 const go=(route,label)=>setAction(route,label||local('Открыть раздел','Open section')+'  ↗');
 const choose=i=>{selected=i;const topic=topics[i];question.hidden=true;setMood(topic[1]);heading.textContent=i===0?tr(L.welcome):tr(topic[2]);tip.textContent=i===0?missionText():tr(topic[3]);tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
  const routes=['events','chat','roster','frames','news','adm','settingsPage'];const route=routes[i];
  if(route==='adm'&&document.querySelector('nav [data-t="adm"]')?.hidden)setAction('',null);else go(route,i===0?local('Открыть операцию','Open operation')+'  ↗':null);
 };
 tabs=topics.map((topic,i)=>{const b=el('button','',tr(topic[2]));b.type='button';b.onclick=()=>choose(i);buttons.append(b);return b});
 next.onclick=()=>choose((selected+1)%topics.length);
 query.onsubmit=e=>{
  e.preventDefault();const q=input.value.trim();if(!q)return;input.value='';
  const t=q.toLowerCase(),state=window.SyndicateRewards?.read();question.textContent=q;question.hidden=false;heading.textContent=local('На связи, боец','I read you, fighter');
  if(/магаз|куп|скин|обо|shop|buy|skin|store|wallpaper/i.test(t)){
   setMood('help');tip.textContent=state?local('На счёте '+state.balance+' Искр. В магазине можно посмотреть цены и свою коллекцию.','Balance: '+state.balance+' Sparks. Check the shop for prices and your collection.'):local('Открой магазин, чтобы увидеть актуальные предметы и цены.','Open the shop to see current items and prices.');go('shop',local('Открыть магазин','Open shop')+'  ↗');
  }else if(/развед|тайник|сектор|scan|scout|cache|sector/i.test(t)){
   setMood('salute');tip.textContent=state?local('Найдено '+state.found+'/3 тайников. Осталось ходов: '+Math.max(0,6-state.opened)+'.','Found '+state.found+'/3 caches. Moves remaining: '+Math.max(0,6-state.opened)+'.'):local('В разведке ищи тайники. Сначала открой карту.','Find caches in scouting. Open the map first.');go('scan',local('Открыть разведку','Open scouting')+'  ↗');
  }else if(/рамк|достиж|frame|achievement/i.test(t)){setMood('proud');tip.textContent=tr(topics[3][3]);go('frames',local('Открыть коллекцию','Open collection')+'  ↗')}
  else if(/личн|личк|private|direct|dm/i.test(t)){setMood('help');tip.textContent=tr(topics[1][3]);go('dm',local('Личные сообщения','Private chats')+'  ↗')}
  else if(/баланс|искр|истори|balance|spark|history/i.test(t)){setMood('help');tip.textContent=state?local('Текущий баланс: '+state.balance+' Искр. В истории видны последние начисления и покупки.','Current balance: '+state.balance+' Sparks. View recent rewards and purchases in history.'):local('Баланс появится после загрузки Центра союза.','Balance appears after loading the alliance hub.');go('history',local('История операций','View history')+'  ↗')}
  else if(/бонус|наград|операц|событ|задан|reward|claim|mission|event|bonus|operation/i.test(t)){setMood(state?.claimed?'salute':'celebrate');tip.textContent=missionText();go('events',local('Открыть операцию','Open operation')+'  ↗')}
  else if(/чат|chat/i.test(t)){setMood('help');tip.textContent=tr(topics[1][3]);go('chat')}
  else {setMood('help');tip.textContent=local('Я локальный помощник Syndicate. Могу подсказать про операции, Искры, разведку, рамки, магазин и чаты. Выбери тему или задай вопрос о них.','I am Syndicate’s local guide. Ask about operations, Sparks, scouting, frames, the shop or chats.');setAction('',null)}
 };
 const finish=()=>{if(modal!==d)return;modal=null;renderer?.dispose();d.remove();try{returnTo?.focus({preventScroll:true})}catch(_){}returnTo=null;if(pendingRoute)requestAnimationFrame(()=>actual(pendingRoute))};
 close.onclick=()=>d.close();d.addEventListener('close',finish);d.addEventListener('cancel',e=>{e.preventDefault();d.close()});
 d.append(head,art,question,text,action,query,buttons,next);document.body.append(d);choose(Math.max(0,topics.findIndex(t=>t[0]===initial)));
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
