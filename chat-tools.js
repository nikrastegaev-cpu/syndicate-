/* Пересылка сообщений и поиск по переписке. Данные и функции приложения берёт из window.chatCtx (app-4.js). */
(()=>{
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
  const ctx=()=>window.chatCtx;
  const ICONS={
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    up:'<path d="M6 14l6-6 6 6"/>',
    down:'<path d="M6 10l6 6 6-6"/>',
    close:'<path d="M6 6l12 12M18 6L6 18"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  const icon=name=>'<svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>';
  const button=(cls,label,html)=>{const b=el('button');b.type='button';b.className=cls;if(label)b.setAttribute('aria-label',label);if(html)b.innerHTML=html;return b};
  const fold=s=>String(s||'').toLocaleLowerCase().replace(/ё/g,'е');
  /* type=search и эти атрибуты не дают iOS предлагать «Автозаполнить контакт» */
  const searchInput=(placeholder,label)=>{
    const i=el('input');i.type='search';i.name='ct-query';i.placeholder=placeholder;i.setAttribute('aria-label',label);
    i.autocomplete='off';i.spellcheck=false;i.setAttribute('autocorrect','off');i.setAttribute('autocapitalize','off');i.enterKeyHint='search';
    return i;
  };
  const preview=text=>{
    const s=String(text||'').trim();
    if(/^data:audio/i.test(s))return'🎤 Голосовое сообщение';
    if(/^(data:image|https?:\S+\.(png|jpe?g|gif|webp))/i.test(s))return'🖼 Фото';
    if(/^data:/i.test(s))return'📎 Вложение';
    return s.slice(0,180)||'📎 Вложение';
  };

  /* ---------- Пересылка ---------- */
  window.openForwardSheet=text=>{
    const payload=String(text||'').trim();if(!payload){ctx().say('Это сообщение нельзя переслать');return}
    document.querySelector('.ct-overlay')?.remove();
    const overlay=el('div'),sheet=el('div');overlay.className='ct-overlay';sheet.className='ct-sheet';
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Переслать сообщение');
    const head=el('div');head.className='ct-head';
    const x=button('ct-round','Закрыть',icon('close'));head.append(el('strong','Переслать'),x);
    const quote=el('div',preview(payload));quote.className='ct-quote';
    const field=el('label');field.className='ct-field';field.innerHTML=icon('search');
    const search=searchInput('Поиск по нику…','Найти участника');field.append(search);
    const list=el('div');list.className='ct-list';
    const send=button('ct-send');
    sheet.append(head,quote,field,list,send);overlay.append(sheet);

    const chosen=new Map();let sending=false;
    const items=()=>{
      const me=ctx().data()?.nick,all=new Map();
      const add=(key,name,group,recent)=>{if(key&&name&&!all.has(key))all.set(key,{key,name,group,recent})};
      const convs=[
        ...(ctx().list()?.conversations||[]).map(c=>({key:c.nick||c.with,name:c.nick||c.with,at:c.last_at})),
        ...(ctx().list()?.groups||[]).map(g=>({key:'group:'+g.id,name:g.name,at:g.last_at,group:true}))
      ].sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
      for(const c of convs)if(c.key!==me&&c.key!=='VS')add(c.key,c.name,c.group,true);
      const people=[...(ctx().data()?.people||[])].sort((a,b)=>(!!b.online-!!a.online)||String(a.nick).localeCompare(String(b.nick),'ru'));
      for(const p of people)if(p.nick&&p.nick!==me&&p.nick!=='VS'&&p.nick!=='🏆 СИСТЕМА')add(p.nick,p.nick,false,false);
      return[...all.values()];
    };
    const row=item=>{
      const b=button('ct-person');b.setAttribute('aria-pressed',chosen.has(item.key));
      const person=item.group?null:ctx().person(item.name);
      const ava=el('span');ava.className='ct-ava';
      if(item.group)ava.textContent='👥';else if(person?.avatar)ava.append(ctx().photo(person.avatar));else ava.textContent=[...item.name][0].toUpperCase();
      if(person?.online)ava.classList.add('online');
      const info=el('span');info.className='ct-info';info.append(el('b',item.name));
      info.append(item.group?el('small','Групповой чат'):ctx().seen(item.name,'в сети','не в сети'));
      const mark=el('span');mark.className='ct-mark';mark.innerHTML=icon('check');
      b.append(ava,info,mark);
      b.onclick=()=>{if(sending)return;chosen.has(item.key)?chosen.delete(item.key):chosen.set(item.key,item);b.setAttribute('aria-pressed',chosen.has(item.key));paintSend()};
      return b;
    };
    const paintSend=()=>{send.disabled=sending||!chosen.size;send.textContent=sending?'Отправляю…':!chosen.size?'Выберите получателей':'Отправить · '+chosen.size};
    const paint=()=>{
      const q=fold(search.value.trim()),found=items().filter(i=>fold(i.name).includes(q));
      list.replaceChildren();
      if(!found.length){const e=el('div','Никого не нашлось');e.className='ct-empty';list.append(e);return}
      for(const [title,part] of [['Недавние',found.filter(i=>i.recent)],['Участники',found.filter(i=>!i.recent)]]){
        if(!part.length)continue;const h=el('div',title);h.className='ct-section';list.append(h,...part.map(row));
      }
    };

    /* окно остаётся над клавиатурой */
    const vv=window.visualViewport;
    const fit=()=>{if(!vv)return;overlay.style.top=vv.offsetTop+'px';overlay.style.height=vv.height+'px'};
    const onKey=e=>{if(e.key==='Escape')close()};
    const close=()=>{overlay.remove();vv?.removeEventListener('resize',fit);vv?.removeEventListener('scroll',fit);document.removeEventListener('keydown',onKey)};
    x.onclick=close;
    overlay.onclick=e=>{if(e.target===overlay)close()};
    search.addEventListener('input',paint);
    search.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();search.blur()}});
    send.onclick=async()=>{
      if(sending||!chosen.size)return;sending=true;paintSend();
      const sent=[],failed=[];let reason='';
      for(const item of [...chosen.values()]){
        try{await ctx().call(payload,item.key);sent.push(item.name);chosen.delete(item.key)}
        catch(e){failed.push(item.name);reason=e?.message||String(e)}
      }
      sending=false;
      if(!failed.length){close();ctx().say('Переслано: '+sent.join(', '));return}
      ctx().say((sent.length?'Переслано: '+sent.join(', ')+'. ':'')+'Не удалось: '+failed.join(', ')+' ('+reason+')');
      paint();paintSend();
    };
    vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);document.addEventListener('keydown',onKey);
    paint();paintSend();document.body.append(overlay);fit();
    /* фокус на поле не ставим: клавиатура открывается только по нажатию на строку поиска */
    if(!ctx().list())ctx().call(null,null).then(d=>{if(Array.isArray(d?.conversations))ctx().setList(d);if(overlay.isConnected)paint()},()=>{});
  };

  /* ---------- Поиск по переписке ---------- */
  const textOf=row=>row.querySelector('article>span:not(.tr)');
  const openSearch=(box,head)=>{
    const panel=head.parentElement,old=panel.querySelector('.ct-bar');
    if(old){old.querySelector('input').focus();return}
    const bar=el('div');bar.className='ct-bar';
    const field=el('label');field.className='ct-field';field.innerHTML=icon('search');
    const input=searchInput('Поиск в переписке…','Поиск по переписке');field.append(input);
    const count=el('span');count.className='ct-count';count.setAttribute('aria-live','polite');field.append(count);
    const up=button('ct-round','Предыдущее совпадение',icon('up')),down=button('ct-round','Следующее совпадение',icon('down')),x=button('ct-round','Закрыть поиск',icon('close'));
    bar.append(field,up,down,x);head.after(bar);
    let hits=[],at=-1,current=null;
    const marks=()=>{
      window.CSS?.highlights?.delete('ct-hit');
      box.querySelectorAll('.ct-current').forEach(r=>r.classList.remove('ct-current'));
      current?.classList.add('ct-current');
      const q=fold(input.value.trim());
      if(!q||!window.Highlight||!window.CSS?.highlights)return;
      const ranges=[];
      for(const r of hits){
        const walker=document.createTreeWalker(textOf(r),NodeFilter.SHOW_TEXT);
        for(let node;(node=walker.nextNode());){
          const value=fold(node.data);if(value.length!==node.data.length)continue;
          for(let i=value.indexOf(q);i>=0;i=value.indexOf(q,i+q.length)){const range=new Range();range.setStart(node,i);range.setEnd(node,i+q.length);ranges.push(range)}
        }
      }
      CSS.highlights.set('ct-hit',new Highlight(...ranges));
    };
    const show=scroll=>{
      current=hits[at]||null;
      count.textContent=!input.value.trim()?'':hits.length?(hits.length-at)+' из '+hits.length:'нет';
      up.disabled=at<=0;down.disabled=at<0||at>=hits.length-1;
      marks();
      if(scroll&&current)current.scrollIntoView({block:'center',behavior:'smooth'});
    };
    /* keep=true — пришли новые сообщения: остаёмся на том же совпадении и не прокручиваем */
    const run=keep=>{
      const q=fold(input.value.trim()),previous=keep?current?.dataset.id:null;
      hits=q?[...box.querySelectorAll('.msg')].filter(r=>{const s=textOf(r);return s&&!/^(data:|https?:\/\/\S+$)/i.test(s.textContent)&&fold(s.textContent).includes(q)}):[];
      at=previous?hits.findIndex(r=>r.dataset.id===previous):-1;
      if(at<0)at=hits.length-1;
      show(!keep);
    };
    const observer=new MutationObserver(()=>{if(bar.isConnected)run(true);else observer.disconnect()});
    observer.observe(box,{childList:true});
    const close=()=>{observer.disconnect();current=null;hits=[];input.value='';marks();bar.remove()};
    input.addEventListener('input',()=>run(false));
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}else if(e.key==='Escape')close()});
    /* стрелки не забирают фокус, чтобы клавиатура не прыгала */
    for(const b of [up,down])b.onpointerdown=e=>e.preventDefault();
    up.onclick=()=>{if(at>0){at--;show(true)}};
    down.onclick=()=>{if(at<hits.length-1){at++;show(true)}};
    x.onclick=close;
    show(false);input.focus();
  };
  window.addChatSearch=(box,head)=>{
    if(head.querySelector('.dm-search'))return;
    const b=button('dm-search','Поиск по переписке',icon('search'));
    b.onclick=()=>openSearch(box,head);head.append(b);
  };
})();
