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
let modal=null,returnTo=null;
function open(source,initial){
 if(modal||document.querySelector('dialog[open]'))return;
 returnTo=source;
 const d=modal=el('dialog','sg-dialog');d.id='sindikasha';d.setAttribute('aria-labelledby','sg-title');
 const head=el('div','sg-headline'),title=el('h2','',tr(L.title)),close=el('button','sg-close','×');
 title.id='sg-title';close.type='button';close.setAttribute('aria-label',tr(L.close));head.append(title,close);
 const art=el('div','sg-art');art.innerHTML=WARRIOR;
 const text=el('div','sg-copy'),heading=el('strong'),tip=el('p');tip.setAttribute('aria-live','polite');text.append(heading,tip);
 const buttons=el('div','sg-topics');buttons.setAttribute('role','group');buttons.setAttribute('aria-label',tr(L.topics));
 const next=el('button','sg-next',tr(L.next));next.type='button';let selected=0,tabs=[];
 const choose=i=>{selected=i;const topic=topics[i];d.dataset.mood=topic[1];heading.textContent=i===0?tr(L.welcome):tr(topic[2]);tip.textContent=tr(topic[3]);tabs.forEach((b,j)=>b.setAttribute('aria-pressed',String(j===i)))};
 tabs=topics.map((topic,i)=>{const b=el('button','',tr(topic[2]));b.type='button';b.onclick=()=>choose(i);buttons.append(b);return b});
 next.onclick=()=>choose((selected+1)%topics.length);
 const finish=()=>{if(modal!==d)return;modal=null;d.remove();try{returnTo?.focus({preventScroll:true})}catch(_){}returnTo=null};
 close.onclick=()=>d.close();d.addEventListener('close',finish);d.addEventListener('cancel',e=>{e.preventDefault();d.close()});
 d.append(head,art,text,buttons,next);document.body.append(d);choose(Math.max(0,topics.findIndex(t=>t[0]===initial)));
 if(typeof d.showModal==='function'){d.showModal();close.focus({preventScroll:true})}
 else{d.setAttribute('open','');close.onclick=finish}
}
function mount(id,topic){
 const target=by(id);if(!target)return;
 const b=el('button','sg-launch'),icon=el('span','sg-launch-icon','✦'),caption=el('span','',tr(L.open));
 b.type='button';b.append(icon,caption);b.onclick=()=>open(b,topic);
 target.append(b);
}
mount('home','home');mount('profileHome','profile');mount('faq','home');mount('roster','roster');mount('settingsPage','settingsPage');
/* Animate only a few genuinely appended public chat rows; never replay a history refresh. */
const log=by('log');if(log&&typeof MutationObserver==='function'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
 const seen=new WeakSet([...log.children]);new MutationObserver(records=>{
  const rows=[];for(const record of records)for(const n of record.addedNodes)if(n.nodeType===1&&!seen.has(n)){seen.add(n);if(n.matches('.msg'))rows.push(n)}
  if(document.hidden||by('chat')?.hidden||rows.length>3)return;
  for(const row of rows){row.classList.add('sg-message-in');row.addEventListener('animationend',()=>row.classList.remove('sg-message-in'),{once:true})}
 }).observe(log,{childList:true});
}
})();
