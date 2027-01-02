/* Синдикаша — справочник и добровольный диалог с ИИ. Открывается только по запросу игрока. */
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
// Lightweight portrait for reduced-power devices and unavailable WebGL.
const ROBOT=`<svg viewBox="0 0 180 190" aria-hidden="true">
<ellipse cx="90" cy="174" rx="46" ry="8" fill="#050c16" opacity=".6"/>
<path d="M80 43V26l12-8M63 111l-19 15 6 21m66-36 20 15-6 21" fill="none" stroke="var(--robot-joint)" stroke-width="7" stroke-linecap="round"/>
<circle cx="94" cy="17" r="6" fill="var(--robot-light)"/>
<rect x="57" y="102" width="65" height="54" rx="17" fill="var(--robot-body)" stroke="var(--robot-joint)" stroke-width="3"/>
<path d="M73 151v14h-9m44-14v14h9" fill="none" stroke="var(--robot-body)" stroke-width="12" stroke-linecap="round"/>
<rect x="77" y="121" width="26" height="13" rx="4" fill="var(--robot-joint)"/><path d="m82 128 4-3 4 3 4-3 4 3" fill="none" stroke="var(--robot-light)" stroke-width="2"/>
<g class="sg-head"><rect x="40" y="41" width="100" height="69" rx="22" fill="var(--robot-body)" stroke="var(--robot-joint)" stroke-width="4"/>
<rect x="49" y="49" width="82" height="53" rx="15" fill="var(--robot-screen)"/>
<path class="sg-eyes" d="M65 74q6-10 12 0m26 0q6-10 12 0" fill="none" stroke="var(--robot-light)" stroke-width="4" stroke-linecap="round"/>
<path class="sg-smile" d="M82 80q8 10 16 0" fill="none" stroke="var(--robot-light)" stroke-width="4" stroke-linecap="round"/>
<path class="sg-think" d="M85 84h10" fill="none" stroke="var(--robot-light)" stroke-width="3" stroke-linecap="round"/>
</g></svg>`;
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
let modal=null,returnTo=null,rendererPromise=null,opening=false;
function loadRenderer(){
 if(window.Sindikasha3D)return Promise.resolve(window.Sindikasha3D);
 if(!rendererPromise)rendererPromise=new Promise((resolve,reject)=>{
  const src=document.querySelector('meta[name="sindikasha-renderer"]')?.dataset.src;
  if(!src){reject(Error('missing renderer'));return}
  const script=el('script');script.src=src;script.onload=()=>window.Sindikasha3D?resolve(window.Sindikasha3D):reject(Error('renderer'));script.onerror=()=>{script.remove();rendererPromise=null;reject(Error('renderer'))};document.head.append(script);
 });return rendererPromise;
}
const local=(ru,en)=>lang()===0?ru:en;
const historyLimit=20;
const guideRoutes=new Set(['events','scan','shop','history','frames','settingsPage','dm','chat','roster','news','adm']);
const accountCode=()=>window.stickerCtx?.code||'';
async function historyScope(code){
 if(!code||!globalThis.crypto?.subtle)return '';
 try{
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(code));
  return 'syndicate:guide:'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }catch(_){return ''}
}
function readHistory(key){
 if(!key)return [];
 try{
  const saved=JSON.parse(sessionStorage.getItem(key)||'[]');
  if(!Array.isArray(saved))return [];
  return saved.filter(turn=>turn&&typeof turn.question==='string'&&turn.question.length<=140&&
   typeof turn.answer==='string'&&turn.answer.length<=800&&typeof turn.label==='string'&&turn.label.length<=100&&
   (!turn.route||guideRoutes.has(turn.route))).slice(-historyLimit);
 }catch(_){return []}
}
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
const coachText={
 bonus:['Дневное снабжение доступно','Денне постачання доступне','Daily supplies are ready','Tagesvorräte sind verfügbar','Дневните запаси са готови','الإمدادات اليومية جاهزة'],
 squad:['Выбери отряд, чтобы начать экспедицию','Обери загін, щоб почати експедицію','Choose a squad to start the expedition','Wähle einen Trupp für die Expedition','Избери отряд за експедицията','اختر فرقة لبدء الحملة'],
 reward:['Награда экспедиции готова к получению','Нагорода експедиції готова','Your expedition reward is ready','Deine Expeditionsbelohnung ist bereit','Наградата от експедицията е готова','مكافأة الحملة جاهزة']
};
const coachLabel=['Подсказки на экране «Союз»','Підказки на екрані «Союз»','Tips on the Alliance screen','Tipps auf dem Allianzbildschirm','Подсказки на екрана „Съюз“','تلميحات شاشة التحالف'];
const readCoach=key=>JSON.parse(localStorage.getItem(key)||'{}');
async function open(source,initial,previewSkin){
 if(opening||modal||document.querySelector('dialog[open]'))return;
 const account=accountCode();
 opening=true;
 const scope=await historyScope(account);
 opening=false;
 if(account!==accountCode()||modal||document.querySelector('dialog[open]'))return;
 returnTo=source;
 const d=modal=el('dialog','sg-dialog sg-command');d.id='sindikasha';d.setAttribute('aria-labelledby','sg-title');
 const head=el('div','sg-headline'),title=el('h2','',tr(L.title)),close=el('button','sg-close','×');
 const eyebrow=el('small','sg-eyebrow',local('Локальный помощник','Local guide')),names=el('div','sg-names');names.append(eyebrow,title);
 title.id='sg-title';close.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6 18 18M6 18 18 6"/></svg>';close.type='button';close.setAttribute('aria-label',tr(L.close));head.append(names,close);
 const art=el('div','sg-art'),fallback=el('div','sg-fallback');fallback.innerHTML=ROBOT;art.append(fallback);
 const skins=el('div','sg-skins');skins.setAttribute('role','group');skins.setAttribute('aria-label',local('Предпросмотр облика','Appearance preview'));
 const dark=el('button','', 'NULL'),white=el('button','',local('Бело-синий','White & blue'));
 dark.type=white.type='button';skins.append(dark,white);
 const appearance=el('div','sg-appearance');appearance.append(el('small','',local('Предпросмотр облика','Appearance preview')),skins);
 const text=el('div','sg-copy'),heading=el('strong'),tip=el('p');tip.setAttribute('aria-live','polite');text.append(heading,tip);
 const buttons=el('div','sg-topics');buttons.setAttribute('role','group');buttons.setAttribute('aria-label',tr(L.topics));
 const next=el('button','sg-next',tr(L.next));next.type='button';let selected=0,tabs=[],renderer=null,pendingRoute='',lastRender=0,explicitPreview=previewSkin==='white';
 const action=el('button','sg-action');action.type='button';
 const query=el('form','sg-query'),input=el('input');input.type='search';input.maxLength=140;input.placeholder=local('Операции, рамки, Искры…','Operations, frames, Sparks…');input.setAttribute('aria-label',input.placeholder);
 const send=el('button','sg-send','↑');send.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>';send.type='submit';send.setAttribute('aria-label',local('Спросить','Ask'));query.append(input,send);
 const question=el('div','sg-question');question.hidden=true;
 const history=el('div','sg-history'),conversation=el('div','sg-transcript');
 conversation.tabIndex=0;conversation.setAttribute('aria-label',local('Диалог с Синдикашей','Conversation with Sindikasha'));
 conversation.append(history,question,text,action);
 let saved=readHistory(scope);
 const clear=el('button','sg-clear',local('Очистить историю','Clear history'));
 clear.type='button';clear.hidden=!saved.length;
 const store=()=>{if(scope&&account===accountCode())try{
  if(saved.length)sessionStorage.setItem(scope,JSON.stringify(saved));
  else sessionStorage.removeItem(scope);
 }catch(_){}};
 const paintHistory=items=>history.replaceChildren(...items.map(item=>{
  const row=el('div','sg-past-turn');
  row.append(el('p','sg-past-question',item.question),el('p','sg-past-answer',item.answer));return row;
 }));
 const revealLatest=()=>{conversation.scrollTop=conversation.scrollHeight};
 function showSkin(skin){
  const ticket=++lastRender;
  renderer?.dispose();renderer=null;
  d.dataset.skin=skin;fallback.hidden=false;delete art.dataset.engine;
  dark.setAttribute('aria-pressed',String(skin==='null'));white.setAttribute('aria-pressed',String(skin==='white'));
  loadRenderer().then(api=>{
   if(modal!==d||ticket!==lastRender)return;
   const instance=api.start(art,()=>{if(ticket===lastRender){art.dataset.engine='fallback';fallback.hidden=false}},{skin});
   if(instance){renderer=instance;fallback.hidden=true;renderer.mood(d.dataset.mood)}
   else art.dataset.engine='fallback';
  }).catch(()=>{if(modal===d&&ticket===lastRender)art.dataset.engine='fallback'});
 }
 dark.onclick=()=>{explicitPreview=true;showSkin('null')};
 white.onclick=()=>{explicitPreview=true;showSkin('white')};
 const equipped=()=>window.SyndicateRewards?.read()?.mascot==='mascot_white'?'white':'null';
 const syncEquipped=()=>{
  if(modal===d&&!explicitPreview&&d.dataset.skin!==equipped())showSkin(equipped());
 };
 window.addEventListener('syndicate:rewards-state',syncEquipped);
 const setMood=m=>{d.dataset.mood=m;renderer?.mood(m);};
 let currentRoute='',currentLabel='';
 const setAction=(route,label)=>{
  currentRoute=route;currentLabel=label||'';
  action.hidden=!route||(route==='adm'&&document.querySelector('nav [data-t="adm"]')?.hidden);
  action.textContent=currentLabel;
  if(route)action.insertAdjacentHTML('beforeend','<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6"/></svg>');
  action.onclick=()=>{if(account!==accountCode()){d.close();return}pendingRoute=route;d.close()};
 };
 const go=(route,label)=>setAction(route,label||local('Открыть раздел','Open section'));
 const choose=(i,userChoice=false)=>{if(userChoice)eyebrow.textContent=localLabel;if(account!==accountCode()){d.close();return}selected=i;const topic=topics[i];question.hidden=true;setMood(topic[1]);heading.textContent=i===0?tr(L.welcome):tr(topic[2]);tip.textContent=i===0?missionText():tr(topic[3]);tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)));
  const routes=['events','chat','roster','frames','news','adm','settingsPage'];const route=routes[i];
  if(route==='adm'&&document.querySelector('nav [data-t="adm"]')?.hidden)setAction('',null);else go(route,i===0?local('Открыть операцию','Open operation'):null);
  if(userChoice){question.textContent=tr(topic[2]);question.hidden=false;remember()}
  revealLatest();
 };
 const remember=()=>{
  saved.push({question:question.textContent,answer:tip.textContent,route:currentRoute,label:currentLabel});
  saved=saved.slice(-historyLimit);store();paintHistory(saved.slice(0,-1));clear.hidden=false;
 };
 clear.onclick=()=>{saved=[];store();paintHistory([]);clear.hidden=true;choose(0)};
 tabs=topics.map((topic,i)=>{const b=el('button','',tr(topic[2]));b.type='button';b.onclick=()=>choose(i,true);buttons.append(b);return b});
 next.onclick=()=>choose((selected+1)%topics.length,true);
 const localLabel=eyebrow.textContent;
 const consent=el('label','sg-ai-choice');
 const ai=el('input');ai.type='checkbox';ai.autocomplete='off';
 consent.append(ai,el('span','',tr([
  'ИИ · Отправлять новые вопросы в Cloudflare. Без личных данных. До 5 в день.',
  'ШІ · Надсилати нові запитання до Cloudflare. Без особистих даних. До 5 на день.',
  'AI · Send new questions to Cloudflare. No private data. Up to 5 per day.',
  'KI · Neue Fragen an Cloudflare senden. Keine privaten Daten. Bis zu 5 täglich.',
  'ИИ · Изпращай нови въпроси до Cloudflare. Без лични данни. До 5 на ден.',
  'إرسال الأسئلة الجديدة إلى Cloudflare. بلا بيانات شخصية. حتى ٥ أسئلة يوميًا.'
 ])));
 let aiToken='';
 const unlock=el('form','sg-unlock');unlock.hidden=true;
 const pass=el('input');pass.type='password';pass.required=true;pass.autocomplete='current-password';
 pass.placeholder=tr(['Пароль аккаунта','Пароль акаунта','Account password','Kontopasswort','Парола за акаунта','كلمة مرور الحساب']);
 pass.setAttribute('aria-label',pass.placeholder);
 const unlockButton=el('button','',tr(['Войти','Увійти','Unlock','Freischalten','Отключи','فتح']));
 unlockButton.type='submit';unlock.append(pass,unlockButton);
 ai.onchange=()=>{
  unlock.hidden=!ai.checked||!!aiToken;
  eyebrow.textContent=ai.checked&&aiToken?'Cloudflare · GPT-OSS-20B':localLabel;
  if(!unlock.hidden)pass.focus();
 };
 unlock.onsubmit=async event=>{
  event.preventDefault();
  if(!ai.checked||account!==accountCode()||!account||!window.hubDb?.functions)return;
  const password=pass.value;pass.value='';
  ai.disabled=unlockButton.disabled=true;
  try{
   const {data,error}=await window.hubDb.functions.invoke('sindikasha-ai',{body:{code:account,password}});
   if(modal!==d||account!==accountCode())return;
   if(error||typeof data?.token!=='string'||!/^[a-f0-9]{64}$/.test(data.token))throw Error();
   aiToken=data.token;ai.onchange();input.focus();
  }catch{
   if(modal===d&&account===accountCode())eyebrow.textContent=tr([
    'Вход в ИИ недоступен','Вхід до ШІ недоступний','AI unlock unavailable',
    'KI-Anmeldung nicht verfügbar','Входът за ИИ е недостъпен','تعذر تسجيل الدخول للذكاء الاصطناعي'
   ]);
  }finally{ai.disabled=unlockButton.disabled=false}
 };
 eyebrow.setAttribute('aria-live','polite');
 let pending=false;
 query.onsubmit=async e=>{
  e.preventDefault();
  if(account!==accountCode()){d.close();return}
  const q=input.value.trim();
  if(!q||pending)return;
  input.value='';
  if(ai.checked&&aiToken){
   pending=true;
   const controls=[input,send,ai,clear,next,...tabs];
   controls.forEach(button=>button.disabled=true);
   question.textContent=q;question.hidden=false;setAction('',null);
   eyebrow.textContent=tr(['Думаю…','Думаю…','Thinking…','Ich denke nach…','Мисля…','أفكر…']);
   tip.textContent='…';setMood('help');revealLatest();
   let timer,issue='';
   try{
    if(!navigator.onLine||!account||!window.hubDb?.functions)throw Error();
    const call=window.hubDb.functions.invoke('sindikasha-ai',{body:{token:aiToken,question:q}});
    const timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error()),18000)});
    const {data,error}=await Promise.race([call,timeout]);
    if(error?.context?.status===429)issue=tr(['Лимит ИИ','Ліміт ШІ','AI limit','KI-Limit','Лимит ИИ','حد الذكاء الاصطناعي']);
    if(error?.context?.status===403)aiToken='';
    if(error||typeof data?.answer!=='string'||!data.answer.trim())throw Error();
    if(modal!==d||account!==accountCode())return;
    eyebrow.textContent='GPT-OSS-20B · '+tr(['Онлайн','Онлайн','Online','Online','Онлайн','متصل']);
    heading.textContent=tr(L.title);
    tip.textContent='AI · '+data.answer.slice(0,740);
    remember();revealLatest();return;
   }catch{
    if(modal!==d||account!==accountCode())return;
    ai.checked=false;
    eyebrow.textContent=(issue||local('ИИ недоступен','AI unavailable'))+' · '+localLabel;
   }finally{
    clearTimeout(timer);pending=false;
    controls.forEach(button=>button.disabled=false);
   }
  }else eyebrow.textContent=localLabel;
  const t=q.toLowerCase(),state=window.SyndicateRewards?.read();question.textContent=q;question.hidden=false;heading.textContent=tr(L.title);
  if(/магаз|куп|скин|обо|shop|buy|skin|store|wallpaper/i.test(t)){
   setMood('help');tip.textContent=state?local('На счёте '+state.balance+' Искр. В магазине можно посмотреть цены и свою коллекцию.','Balance: '+state.balance+' Sparks. Check the shop for prices and your collection.'):local('Открой магазин, чтобы увидеть актуальные предметы и цены.','Open the shop to see current items and prices.');go('shop',local('Открыть магазин','Open shop'));
  }else if(/развед|тайник|сектор|scan|scout|cache|sector/i.test(t)){
   setMood('salute');tip.textContent=state?local('Найдено '+state.found+'/3 тайников. Осталось ходов: '+Math.max(0,6-state.opened)+'.','Found '+state.found+'/3 caches. Moves remaining: '+Math.max(0,6-state.opened)+'.'):local('В разведке ищи тайники. Сначала открой карту.','Find caches in scouting. Open the map first.');go('scan',local('Открыть разведку','Open scouting'));
  }else if(/рамк|достиж|frame|achievement/i.test(t)){setMood('proud');tip.textContent=tr(topics[3][3]);go('frames',local('Открыть коллекцию','Open collection'))}
  else if(/личн|личк|private|direct|dm/i.test(t)){setMood('help');tip.textContent=tr(topics[1][3]);go('dm',local('Личные сообщения','Private chats'))}
  else if(/баланс|искр|истори|balance|spark|history/i.test(t)){setMood('help');tip.textContent=state?local('Текущий баланс: '+state.balance+' Искр. В истории видны последние начисления и покупки.','Current balance: '+state.balance+' Sparks. View recent rewards and purchases in history.'):local('Баланс появится после загрузки Центра союза.','Balance appears after loading the alliance hub.');go('history',local('История операций','View history'))}
  else if(/сезон|season/i.test(t)){setMood('salute');tip.textContent=local('Сезон «Сигнальная цепь» считает завершивших экспедицию участников. Каждый игрок даёт один вклад. Статус и срок получения награды видны в событиях.','Signal Chain counts unique players who completed an expedition. See Events for the current status and reward deadline.');go('events',local('К сезону','Open season'))}
  else if(/бонус|наград|операц|событ|задан|reward|claim|mission|event|bonus|operation/i.test(t)){setMood(state?.claimed?'salute':'celebrate');tip.textContent=missionText();go('events',local('Открыть операцию','Open operation'))}
  else if(/чат|chat/i.test(t)){setMood('help');tip.textContent=tr(topics[1][3]);go('chat')}
  else {setMood('help');tip.textContent=local('Я локальный помощник Syndicate. Могу подсказать про операции, Искры, разведку, рамки, магазин и чаты. Выбери тему или задай вопрос о них.','I am Syndicate’s local guide. Ask about operations, Sparks, scouting, frames, the shop or chats.');setAction('',null)}
  remember();revealLatest();
 };
 const finish=()=>{if(modal!==d)return;aiToken='';pass.value='';modal=null;window.removeEventListener('syndicate:rewards-state',syncEquipped);renderer?.dispose();d.remove();try{returnTo?.focus({preventScroll:true})}catch(_){}returnTo=null;if(!pendingRoute)coach();if(pendingRoute)requestAnimationFrame(()=>{if(account===accountCode())actual(pendingRoute)})};
 close.onclick=()=>d.close();d.addEventListener('close',finish);d.addEventListener('cancel',e=>{e.preventDefault();d.close()});
 const topicsMenu=el('details','sg-topics-menu');topicsMenu.append(el('summary','',tr(L.topics)),buttons,next);
 const footer=el('div','sg-history-tools');
 const preferences=el('details','sg-options');
 preferences.append(el('summary','',tr(['Облик и настройки','Вигляд і налаштування','Appearance and settings','Aussehen und Einstellungen','Облик и настройки','المظهر والإعدادات'])),appearance);
 const guideSwitch=el('input');guideSwitch.type='checkbox';
 const coachKey=scope?scope+':coach':'';
 if(coachKey){
  try{guideSwitch.checked=!readCoach(coachKey).off}catch{guideSwitch.disabled=true}
  const label=el('label','sg-ai-choice');label.append(guideSwitch,el('span','',tr(coachLabel)));
  preferences.append(label);
  guideSwitch.onchange=()=>{
   if(account!==accountCode())return;
   try{localStorage.setItem(coachKey,JSON.stringify({...readCoach(coachKey),off:!guideSwitch.checked}))}
   catch{guideSwitch.checked=!guideSwitch.checked;return}
   if(!guideSwitch.checked)removeCoach();
  };
 }
 footer.append(consent,clear);
 d.append(head,art,conversation,query,unlock,footer,topicsMenu,preferences);document.body.append(d);
 choose(Math.max(0,topics.findIndex(t=>t[0]===initial)));
 const latest=saved.at(-1);
 if(latest){
  paintHistory(saved.slice(0,-1));
  question.hidden=false;question.textContent=latest.question;
  heading.textContent=tr(L.title);tip.textContent=latest.answer;setAction(latest.route,latest.label);
 }
 if(typeof d.showModal==='function'){d.showModal();close.focus({preventScroll:true});revealLatest()}
 else{d.setAttribute('open','');close.onclick=finish}
 showSkin(explicitPreview?'white':equipped());
}
function mount(id,topic){
 const target=by(id);if(!target)return;
 const b=el('button','sg-launch'),icon=el('span','sg-launch-icon','✦'),caption=el('span','',tr(L.open));
 b.type='button';b.append(icon,caption);b.onclick=()=>open(b,topic);
 target.append(b);
}
function removeCoach(){by('sg-coach')?.remove()}
async function coach(){
 const account=accountCode(),scope=await historyScope(account);
 if(!scope||account!==accountCode())return;
 const state=window.SyndicateRewards?.read();
 const signal=state?.advice;
 const displayed=by('sg-coach');
 if(displayed&&(displayed.dataset.signal!==signal||displayed.dataset.scope!==scope))removeCoach();
 if(!state?.day||!Object.hasOwn(coachText,signal))return;
 if(modal||document.hidden||by('home').hidden||by('dm')||by('sg-coach')||
    document.querySelector('dialog[open],input:focus,textarea:focus,[contenteditable]:focus'))return;
 const key=scope+':coach';
 try{
  const previous=readCoach(key);
  const seen=previous.day===state.day?(previous.seen||[]):[];
  if(previous.off||seen.includes(signal)||Date.now()-previous.time<900000)return;
  localStorage.setItem(key,JSON.stringify({day:state.day,seen:[...seen,signal],time:Date.now()}));
 }catch{return}
 const box=el('aside','sg-coach');box.id='sg-coach';box.dataset.signal=signal;box.dataset.scope=scope;
 const go=el('button','','Синдикаша · '+tr(coachText[signal]));
 go.onclick=()=>{removeCoach();if(account===accountCode())actual('events')};
 const dismiss=el('button','','×');dismiss.setAttribute('aria-label',local('Закрыть','Dismiss'));
 dismiss.onclick=removeCoach;
 const off=el('button','',local('Выключить подсказки','Disable tips'));
 off.onclick=()=>{removeCoach();try{localStorage.setItem(key,JSON.stringify({...readCoach(key),off:true}))}catch{}};
 box.append(go,off,dismiss);by('home').append(box);
}
window.addEventListener('syndicate:rewards-state',coach);
document.addEventListener('close',coach,true);
coach();
new MutationObserver(()=>{if(by('home').hidden)removeCoach();else coach()}).observe(by('home'),{attributes:true,attributeFilter:['hidden']});
window.Sindikasha={open};
if(!by('outpost'))mount('home','home');
mount('profileHome','profile');mount('faq','home');mount('roster','roster');mount('settingsPage','settingsPage');
})();
