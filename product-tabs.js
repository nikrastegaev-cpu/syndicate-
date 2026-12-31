/* Local navigation and filters over the already-rendered, authorized application data. */
(()=>{
'use strict';
const $=s=>document.querySelector(s),make=(tag,cls,text)=>{const a=document.createElement(tag);if(cls)a.className=cls;if(text!=null)a.textContent=text;return a};
const LANG=['ru','uk','en','de','bg','ar'];
const T={
 frameName:['Название рамки','Назва рамки','Frame name','Rahmenname','Име на рамката','اسم الإطار'],
 clear:['Сбросить','Скинути','Reset','Zurücksetzen','Изчисти','إعادة ضبط'],
 expand:['Раскрыть группы','Розгорнути групи','Expand groups','Gruppen öffnen','Разгъване','توسيع المجموعات'],
 collapse:['Свернуть группы','Згорнути групи','Collapse groups','Gruppen schließen','Свиване','طي المجموعات'],
 rank:['Ранг','Ранг','Rank','Rang','Ранг','الرتبة'],all:['Все','Усі','All','Alle','Всички','الكل'],found:['Найдено','Знайдено','Found','Gefunden','Намерени','النتائج'],empty:['Нет результатов','Немає результатів','No results','Keine Treffer','Няма резултати','لا توجد نتائج'],
 search:['Поиск по объявлениям','Пошук оголошень','Search announcements','Ankündigungen suchen','Търсене на съобщения','البحث في الإعلانات'],
 important:['Важные','Важливі','Important','Wichtig','Важни','مهم'],polls:['Опросы','Опитування','Polls','Umfragen','Анкети','استطلاعات'],
 owned:['Открыты','Відкриті','Unlocked','Freigeschaltet','Отключени','مفتوحة'],locked:['Закрыты','Закриті','Locked','Gesperrt','Заключени','مغلقة'],worn:['Установлена','Встановлена','Equipped','Ausgerüstet','Активна','مجهزة'],
 collection:['Коллекция','Колекція','Collection','Sammlung','Колекция','المجموعة'],invites:['Приглашения','Запрошення','Invitations','Einladungen','Покани','الدعوات'],members:['Участники','Учасники','Members','Mitglieder','Участници','الأعضاء'],help:['Справочник','Довідник','Help center','Hilfe','Помощ','مركز المساعدة'],
 faq:['Открыть справочник Syndicate','Відкрити довідник Syndicate','Open Syndicate help center','Syndicate-Hilfe öffnen','Отвори помощта на Syndicate','افتح دليل Syndicate'],chatsearch:['Поиск в чате','Пошук у чаті','Chat search','Chat-Suche','Търсене в чата','بحث الدردشة']
};
const tr=k=>{let l='ru';try{l=localStorage.getItem('lang')||'ru'}catch(_){}return T[k]?.[Math.max(0,LANG.indexOf(l))]||k};
const norm=x=>String(x||'').normalize('NFKC').toLocaleLowerCase().trim();
const icon=path=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+path+'</svg>';
const btn=(label,path,act)=>{const b=make('button','pt-button');b.type='button';if(path)b.innerHTML=icon(path);const text=make('span','',tr(label));text.dataset.ptText=label;b.append(text);b.onclick=act;return b};
const status=()=>{const s=make('output','pt-count');s.setAttribute('aria-live','polite');return s};
const select=(label,items)=>{const s=make('select','pt-select');s.setAttribute('aria-label',tr(label));s.dataset.ptLabel=label;for(const [v,k] of items){const o=make('option','',tr(k));o.value=v;o.dataset.ptText=k;s.append(o)}return s};
const hidden=(node,hide)=>node.classList.toggle('pt-hidden',!!hide);
const count=(o,n)=>{o.textContent=n?tr('found')+' · '+n:tr('empty')};
const refresh=()=>document.querySelectorAll('[data-pt-text],[data-pt-label]').forEach(a=>{if(a.dataset.ptText)a.textContent=tr(a.dataset.ptText);if(a.dataset.ptLabel)a.setAttribute('aria-label',tr(a.dataset.ptLabel))});
const observe=(root,paint)=>{const run=()=>paint();new MutationObserver(run).observe(root,{childList:true});return run};
const roster=$('#rosterList');
if(roster){
 const bar=make('div','pt-bar pt-roster'),pick=select('rank',[['all','all'],...['5','4','3','2','1'].map(x=>[x,'R'+x])]),out=status();bar.append(pick,out);
 const toggle=btn('expand','<path d="m6 9 6 6 6-6"/>',()=>{
  const groups=[...roster.querySelectorAll('details.roster-rank:not(.pt-hidden)')];
  const expand=groups.some(d=>!d.open);
  groups.forEach(d=>d.open=expand);syncToggle()
 });
 const syncToggle=()=>{
  const groups=[...roster.querySelectorAll('details.roster-rank:not(.pt-hidden)')];toggle.hidden=!groups.length;
  const word=groups.some(d=>!d.open)?'expand':'collapse';toggle.querySelector('span').dataset.ptText=word;toggle.querySelector('span').textContent=tr(word);
 };
 roster.addEventListener('toggle',syncToggle,true);bar.append(toggle);roster.before(bar);
 const paint=()=>{
  const rank=pick.value;let n=0;
  for(const group of roster.querySelectorAll('.roster-leaders,.roster-rank')){
   const match=rank==='all'||rank===(group.dataset.rank||'5');hidden(group,!match);
   if(match){const rows=[...group.querySelectorAll('.roster-entry')].filter(x=>!x.hidden);n+=rows.length;if(rank!=='all'&&rows.length&&group.tagName==='DETAILS')group.open=true}
  }count(out,n);syncToggle();
 };
 pick.addEventListener('change',paint);
 for(const id of ['#rosterSearch','#rosterPresence'])$(id)?.addEventListener('input',()=>queueMicrotask(paint));
 $('#rosterPresence')?.addEventListener('change',()=>queueMicrotask(paint));
 observe(roster,paint);paint();
}
const news=$('#newsList');
if(news){
 const bar=make('div','pt-bar pt-news'),field=make('input','pt-search'),pick=select('all',[['all','all'],['important','important'],['poll','polls']]),out=status();
 field.type='search';field.autocomplete='off';field.placeholder=tr('search');field.setAttribute('aria-label',tr('search'));field.dataset.ptLabel='search';bar.append(field,pick,out);news.before(bar);
 const paint=()=>{bar.hidden=news.hidden;let n=0;for(const item of news.querySelectorAll(':scope>article')){
  const q=norm(field.value),body=norm([...item.querySelectorAll(':scope>h3,:scope>p,.nx-who b')].map(x=>x.textContent).join(' '));
  const ok=(!q||body.includes(q))&&(pick.value==='all'||(pick.value==='important'?item.classList.contains('nx-important'):item.classList.contains('nx-poll')||!!item.querySelector('[data-poll]')));
  hidden(item,!ok);n+=+ok;
 }count(out,n)};
 const clear=btn('clear','<path d="m6 6 12 12M6 18 18 6"/>',()=>{field.value='';pick.value='all';paint();field.focus()});bar.append(clear);
 field.addEventListener('input',paint);pick.addEventListener('change',paint);observe(news,paint);
 new MutationObserver(paint).observe(news,{attributes:true,attributeFilter:['hidden']});paint();
 $('#lang')?.addEventListener('change',()=>{field.placeholder=tr('search');paint()});
}
const frames=$('#frames');
if(frames){
 const bar=make('div','pt-bar pt-frames'),pick=select('collection',[['all','all'],['owned','owned'],['locked','locked'],['worn','worn']]),out=status();bar.append(pick,out);frames.before(bar);
 const query=make('input','pt-search');query.type='search';query.placeholder=tr('frameName');query.setAttribute('aria-label',query.placeholder);bar.prepend(query);
 $('#lang')?.addEventListener('change',()=>{query.placeholder=tr('frameName');query.setAttribute('aria-label',query.placeholder)});
 const paint=()=>{let n=0,group=null,items=[];
  const flush=()=>{if(group)hidden(group,!items.some(a=>!a.classList.contains('pt-hidden')));items=[]};
  for(const a of frames.children){if(a.classList.contains('frames-group')){flush();group=a;continue}if(a.classList.contains('frames-next')){hidden(a,pick.value!=='all'||!!norm(query.value));continue}if(!a.classList.contains('frame-item'))continue;
   const ok=(!norm(query.value)||norm(a.querySelector('strong')?.textContent||a.textContent).includes(norm(query.value)))&&(pick.value==='all'||a.classList.contains({owned:'unlocked',locked:'locked',worn:'equipped'}[pick.value]));hidden(a,!ok);items.push(a);n+=+ok;
  }flush();count(out,n);
 };pick.addEventListener('change',paint);query.addEventListener('input',paint);observe(frames,paint);paint();
}
const tools=$('#tools');
if(tools){
 const nav=make('div','pt-bar pt-hq');
 const jump=id=>{const target=$(id);if(!tools.hidden&&target)target.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
 nav.append(btn('invites','<path d="M12 5v14M5 12h14"/>',()=>jump('#hqInvite')),btn('members','<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M17 6a3 3 0 0 1 0 6M18 15a5 5 0 0 1 3 5"/>',()=>{if(!tools.hidden)$('.nav-item[data-t=roster]')?.click()}));
 tools.prepend(nav);
}
const settings=$('#settingsPage');
if(settings){
 const block=make('section','settings-group pt-help'),h=make('h4','',tr('help'));h.dataset.ptText='help';
 const b=btn('faq','<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4M12 17h.01"/>',()=>{
  const tile=document.querySelector('[data-tile="faq"]');if(tile)tile.click();
 });block.append(h,b);
 const danger=settings.querySelector('.settings-danger');if(danger)danger.before(block);else settings.append(block);
 const sync=()=>{b.disabled=!document.querySelector('[data-tile="faq"]')};new MutationObserver(sync).observe(document.querySelector('.tiles'),{childList:true});sync();
}
const chat=$('#chatTab');
if(chat){chat.title=tr('chatsearch');chat.setAttribute('data-search-discoverable','1')}
$('#lang')?.addEventListener('change',()=>{queueMicrotask(refresh);if(chat)chat.title=tr('chatsearch')});
})();
