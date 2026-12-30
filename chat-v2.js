/* Новое окно общего чата: шапка с ☰, нижняя плашка выезжает по кнопке, подряд идущие сообщения склеиваются. */
(()=>{
  const nav=document.getElementById('syndicate-bottom-nav'),tabs=document.querySelector('#chat>.tabs'),log=document.getElementById('log');
  if(!nav||!tabs||!log)return;
  const make=(cls,label,path)=>{const b=document.createElement('button');b.type='button';b.className=cls;b.setAttribute('aria-label',label);
    b.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';return b};
  const menu=make('cv-menu','Открыть меню','M4 7h16M4 12h16M4 17h16');
  const bell=make('cv-bell','Уведомления','M6 17v-6a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10 21h4');
  tabs.prepend(menu);tabs.append(bell);
  menu.setAttribute('aria-controls',nav.id);menu.setAttribute('aria-expanded','false');
  const veil=document.createElement('div');veil.className='cv-veil';nav.before(veil);

  const toggle=open=>{
    if(open)document.activeElement?.blur?.();
    document.body.classList.toggle('nav-open',open);menu.setAttribute('aria-expanded',String(open));
  };
  menu.onclick=()=>toggle(!document.body.classList.contains('nav-open'));
  veil.onclick=()=>toggle(false);
  nav.addEventListener('click',e=>{if(e.target.closest('.nav-item'))toggle(false)});
  addEventListener('keydown',e=>{if(e.key==='Escape')toggle(false)});
  /* смахнуть плашку вниз — закрыть */
  let y0=null;
  nav.addEventListener('touchstart',e=>{y0=e.touches[0].clientY},{passive:true});
  nav.addEventListener('touchend',e=>{if(y0!==null&&e.changedTouches[0].clientY-y0>40)toggle(false);y0=null},{passive:true});

  /* свайп слева направо по общему чату — открыть плашку */
  const chat=document.getElementById('chat');
  let from=null;
  chat.addEventListener('touchstart',e=>{const t=e.touches[0];
    from=e.touches.length===1&&!document.getElementById('dm')&&!e.target.closest('input,textarea,.rp,.voice-wave,.music-track-progress,.mention-picker')?{x:t.clientX,y:t.clientY,at:Date.now()}:null},{capture:true,passive:true});
  chat.addEventListener('touchend',e=>{if(!from)return;const t=e.changedTouches[0],dx=t.clientX-from.x,dy=Math.abs(t.clientY-from.y);
    if(dx>70&&dx>dy*1.7&&Date.now()-from.at<600)toggle(true);from=null},{passive:true});
  chat.addEventListener('touchcancel',()=>{from=null},{passive:true});

  /* колокольчик повторяет основной (тот скрыт вместе с шапкой), точка на ☰ — новости и счётчики из плашки */
  const main=()=>document.querySelector('button.bell:not(.cv-bell)');
  bell.onclick=()=>main()?.click();
  const badges=()=>{
    const b=main()?.querySelector('b'),n=b&&!b.hidden?b.textContent:'';
    if((bell.dataset.n||'')!==n){if(n)bell.dataset.n=n;else delete bell.dataset.n}
    menu.classList.toggle('fresh',!!nav.querySelector('.nav-item:not([data-t=chat]):is([data-n],.fresh)'));
  };
  const watch=new MutationObserver(badges);
  watch.observe(nav,{subtree:true,attributes:true,attributeFilter:['data-n','class']});
  const source=main();if(source)watch.observe(source,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['hidden']});
  badges();

  /* подряд от одного человека: имя и аватар только у первого */
  const author=row=>row?.matches?.('.msg:not(.system)')?row.querySelector('.who')?.textContent:null;
  const group=row=>{
    if(!row?.matches?.('.msg')||row.parentNode!==log)return;
    const a=author(row);
    row.classList.toggle('cv-cont',!!a&&a===author(row.previousElementSibling));
  };
  // При вставке или удалении меняется также сосед справа.
  new MutationObserver(records=>{
    const changed=new Set();
    for(const record of records){
      for(const node of record.addedNodes)if(node.nodeType===1)changed.add(node);
      const next=record.nextSibling;
      if(next)changed.add(next.nodeType===1?next:next.nextElementSibling);
    }
    changed.forEach(group);
  }).observe(log,{childList:true});
  log.querySelectorAll('.msg').forEach(group);
})();

/* Окно действий с сообщением (общий чат и личка): цитата сверху, действия списком, смахивание вниз. */
(()=>{
  let source=null;
  const remember=e=>{const row=e.target.closest?.('#log .msg,#dmLog .msg');if(row)source=row};
  for(const type of ['touchstart','pointerdown','contextmenu'])addEventListener(type,remember,{capture:true,passive:true});
  const describe=row=>{
    const who=row.querySelector('.who');
    let name=who?[...who.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'';
    if(!name)name=row.classList.contains('me')?'Вы':document.querySelector('#dm .dm-head h3')?.textContent||'';
    const a=row.querySelector('article');
    const text=a?.querySelector(':scope>span:not(.tr)')?.textContent.trim()||(a?.querySelector('img,video')?'Фото или видео':a?.querySelector('.voice-player,audio')?'Голосовое сообщение':'Вложение');
    return{name,text};
  };
  const decorate=overlay=>{
    const card=overlay.querySelector('.chat-message-menu-card');
    if(!card||!card.querySelector('.menu-row'))return;
    overlay.classList.add('cv-actions');
    const title=card.querySelector(':scope>strong');
    if(title&&source?.isConnected){const{name,text}=describe(source),b=document.createElement('b'),t=document.createElement('span');
      b.textContent=name;t.textContent=text;title.className='cv-preview';title.replaceChildren(b,t)}
    /* палец, удерживавший сообщение, не должен нажать кнопку, когда его отпустят */
    let armed=false;
    overlay.addEventListener('pointerdown',()=>{armed=true},true);
    overlay.addEventListener('click',e=>{if(!armed&&e.detail){e.preventDefault();e.stopImmediatePropagation()}},true);
    let y0=null;
    card.addEventListener('touchstart',e=>{y0=card.scrollTop<=0?e.touches[0].clientY:null},{passive:true});
    card.addEventListener('touchend',e=>{if(y0!==null&&e.changedTouches[0].clientY-y0>70)overlay.remove();y0=null},{passive:true});
  };
  new MutationObserver(list=>{for(const m of list)for(const n of m.addedNodes)if(n.classList?.contains('chat-message-menu'))decorate(n)}).observe(document.body,{childList:true});
})();
