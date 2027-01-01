/* Пересылка сообщений и поиск по переписке. Данные и функции приложения берёт из window.chatCtx (app-4.js). */
(()=>{
  const el=(tag,text)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;return e};
  const ctx=()=>window.chatCtx;
  const ICONS={
    search:'<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    up:'<path d="M6 14l6-6 6 6"/>',
    down:'<path d="M6 10l6 6 6-6"/>',
    close:'<path d="M6 6l12 12M18 6L6 18"/>',
    check:'<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    attachments:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 16l5-5 4 4 3-3 6 6"/><circle cx="15.5" cy="8" r="1"/>',
    file:'<path d="M7 3h7l4 4v14H6V3h1zM14 3v5h4M9 13h6M9 17h6"/>',
    link:'<path d="M10 13l4-4m-6 7-1 1a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 6a3 3 0 0 0 4 0l4-4a3 3 0 0 0-4-4l-1 1"/>'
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

  /* ---------- Пересылка (как в Telegram) ---------- */
  /* что отправить: фото из общего чата сначала загружаем в хранилище, чтобы получить ссылку */
  const prepare=async source=>{
    if(!source.photo)return[source.text];
    const data=await ctx().image(source.photo);if(!data)throw new Error('фото недоступно');
    const blob=await(await fetch(data)).blob();
    const url=await ctx().upload(new File([blob],'photo.jpg',{type:blob.type||'image/jpeg'}));
    return source.caption?[url,source.caption]:[url];
  };
  /* сервер хранит не больше 500 знаков: если шапка не помещается, отправляем без неё, но не обрезаем текст */
  const withHeader=(body,from)=>{
    if(!from||/^\[\[/.test(body))return body;
    const full='↪ Переслано от '+from+'\n'+body;
    return full.length<=500?full:body;
  };
  /* content: текст, {photo,caption} или список [{text,from}] в порядке переписки */
  window.openForwardSheet=(content,from,onSent)=>{
    const sources=(Array.isArray(content)?content:[content&&typeof content==='object'?{...content,from}:{text:String(content||'').trim(),from}]).filter(s=>s&&(s.photo||s.text));
    if(!sources.length){ctx().say('Это сообщение нельзя переслать');return}
    const source=sources[0],many=sources.length>1;from=source.from;
    document.querySelector('.ct-overlay')?.remove();
    const overlay=el('div'),sheet=el('div');overlay.className='ct-overlay';sheet.className='ct-sheet';
    overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Переслать сообщение');
    const head=el('div');head.className='ct-head';
    const x=button('ct-round','Закрыть',icon('close'));head.append(x,el('strong','Переслать'));
    const field=el('label');field.className='ct-field';field.innerHTML=icon('search');
    const search=searchInput('Поиск','Найти участника');field.append(search);
    const list=el('div');list.className='ct-grid';
    const foot=el('div');foot.className='ct-foot';foot.hidden=true;
    const quote=el('div');quote.className='ct-quote';
    const authors=[...new Set(sources.map(s=>s.from).filter(Boolean))];
    quote.append(el('b',many?'Сообщений: '+sources.length:from?'Переслано от '+from:'Пересылаемое сообщение'),el('span',many?'От: '+authors.join(', '):source.photo?'🖼 Фото'+(source.caption?' · '+source.caption:''):preview(source.text)));
    const compose=el('div');compose.className='ct-compose';
    const commentField=el('label');commentField.className='ct-field';
    const comment=el('input');comment.type='text';comment.name='ct-comment';comment.placeholder='Добавить комментарий…';comment.maxLength=500;comment.autocomplete='off';comment.enterKeyHint='send';comment.setAttribute('aria-label','Комментарий');commentField.append(comment);
    const send=button('ct-send','Отправить'),badge=el('span');badge.className='ct-badge';
    send.innerHTML='<svg class="ct-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12l16-8-6 16-3-6z"/></svg>';send.append(badge);
    compose.append(commentField,send);foot.append(quote,compose);
    sheet.append(head,field,list,foot);overlay.append(sheet);

    const chosen=new Map();let sending=false,prepared=null;
    const items=()=>{
      const me=ctx().data()?.nick,all=new Map();
      const add=(key,name,group)=>{if(key&&name&&key!==me&&key!=='VS'&&key!=='🏆 СИСТЕМА'&&!all.has(key))all.set(key,{key,name,group})};
      const convs=[
        ...(ctx().list()?.conversations||[]).map(c=>({key:c.nick||c.with,name:c.nick||c.with,at:c.last_at})),
        ...(ctx().list()?.groups||[]).map(g=>({key:'group:'+g.id,name:g.name,at:g.last_at,group:true}))
      ].sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
      for(const c of convs)add(c.key,c.name,c.group);
      const people=[...(ctx().data()?.people||[])].sort((a,b)=>(!!b.online-!!a.online)||String(a.nick).localeCompare(String(b.nick),'ru'));
      for(const p of people)add(p.nick,p.nick,false);
      return[...all.values()];
    };
    const tile=item=>{
      const b=button('ct-person',item.name);b.setAttribute('aria-pressed',chosen.has(item.key));
      const person=item.group?null:ctx().person(item.name);
      const ava=el('span');ava.className='ct-ava';
      if(item.group)ava.textContent='👥';else if(person?.avatar)ava.append(ctx().photo(person.avatar));else ava.textContent=[...item.name][0].toUpperCase();
      if(person?.online)ava.classList.add('online');
      const mark=el('span');mark.className='ct-mark';mark.innerHTML=icon('check');ava.append(mark);
      const name=el('span',item.name);name.className='ct-name';
      b.append(ava,name);
      b.onclick=()=>{if(sending)return;chosen.has(item.key)?chosen.delete(item.key):chosen.set(item.key,item);b.setAttribute('aria-pressed',chosen.has(item.key));paintFoot()};
      return b;
    };
    const paintFoot=()=>{foot.hidden=!chosen.size;badge.textContent=chosen.size;send.disabled=sending||!chosen.size;send.classList.toggle('busy',sending)};
    const paint=()=>{
      const q=fold(search.value.trim()),found=items().filter(i=>fold(i.name).includes(q));
      list.replaceChildren(...found.map(tile));
      if(!found.length){const e=el('div','Никого не нашлось');e.className='ct-empty';list.append(e)}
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
    comment.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();send.click()}});
    send.onclick=async()=>{
      if(sending||!chosen.size)return;sending=true;paintFoot();
      const sent=[],failed=[];let reason='';
      try{
        if(!prepared){const all=[];for(const s of sources)for(const body of await prepare(s))all.push(withHeader(body,s.from));prepared=all}
      }
      catch(e){sending=false;paintFoot();ctx().say('Не удалось переслать: '+(e?.message||e));return}
      const note=comment.value.trim();
      for(const item of [...chosen.values()]){
        try{
          if(note&&!item.noted){await ctx().call(note,item.key);item.noted=true}
          item.done=item.done||0;
          while(item.done<prepared.length){await ctx().call(prepared[item.done],item.key);item.done++}
          sent.push(item.name);chosen.delete(item.key);
        }catch(e){failed.push(item.name);reason=e?.message||String(e)}
      }
      sending=false;ctx().refresh();
      if(!failed.length){close();onSent?.();ctx().say('Переслано: '+sent.join(', '));return}
      ctx().say((sent.length?'Переслано: '+sent.join(', ')+'. ':'')+'Не удалось: '+failed.join(', ')+' ('+reason+')');
      paint();paintFoot();
    };
    vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);document.addEventListener('keydown',onKey);
    paint();paintFoot();document.body.append(overlay);fit();
    /* фокус на поля не ставим: клавиатура открывается только по нажатию */
    if(!ctx().list())ctx().call(null,null).then(d=>{if(Array.isArray(d?.conversations))ctx().setList(d);if(overlay.isConnected)paint()},()=>{});
  };

  /* ---------- Выбор нескольких сообщений ---------- */
  const LIMIT=30;
  let endSelect=null;
  window.startChatSelect=(box,id)=>{
    endSelect?.();
    const panel=box.closest('#dm');if(!panel)return;
    const chosen=new Set([String(id)]);
    const bar=el('div');bar.className='ct-selectbar';
    const x=button('ct-round','Отменить выбор',icon('close')),count=el('b');count.setAttribute('aria-live','polite');
    const copy=button('ct-action','',null),forward=button('ct-action ct-primary','',null);copy.textContent='Копировать';forward.textContent='Переслать';
    bar.append(x,count,copy,forward);panel.append(bar);panel.classList.add('ct-selecting');
    document.activeElement?.blur();
    const rows=()=>[...box.querySelectorAll('.msg')].filter(r=>r.ctForward);
    const picked=()=>rows().filter(r=>chosen.has(r.dataset.id));
    const paint=()=>{
      const found=picked();
      for(const r of rows()){r.classList.add('ct-selectable');r.classList.toggle('ct-selected',chosen.has(r.dataset.id))}
      count.textContent='Выбрано: '+found.length;copy.disabled=forward.disabled=!found.length;
    };
    /* пока идёт выбор, нажатие только отмечает сообщение: меню, реакции и ссылки не срабатывают */
    const block=e=>{
      e.stopPropagation();
      if(e.type==='contextmenu'||e.type==='click')e.preventDefault();
      if(e.type!=='click')return;
      const r=e.target.closest('.msg');if(!r?.ctForward)return;
      const key=r.dataset.id;
      if(chosen.has(key))chosen.delete(key);else if(chosen.size<LIMIT)chosen.add(key);else ctx().say('Можно выбрать не больше '+LIMIT+' сообщений');
      paint();
    };
    const EVENTS=['click','dblclick','contextmenu','pointerdown','pointerup','pointermove','touchstart','touchmove','touchend','mousedown','mouseup'];
    for(const n of EVENTS)box.addEventListener(n,block,true);
    const observer=new MutationObserver(()=>{if(bar.isConnected)paint();else end()});
    observer.observe(box,{childList:true});
    const end=()=>{
      observer.disconnect();for(const n of EVENTS)box.removeEventListener(n,block,true);
      box.querySelectorAll('.ct-selectable').forEach(r=>r.classList.remove('ct-selectable','ct-selected'));
      panel.classList.remove('ct-selecting');bar.remove();endSelect=null;
    };
    endSelect=end;x.onclick=end;
    copy.onclick=async()=>{
      try{await navigator.clipboard.writeText(picked().map(r=>r.ctForward.from+': '+r.ctForward.text).join('\n'));ctx().say('Скопировано');end()}
      catch(_){ctx().say('Не удалось скопировать')}
    };
    forward.onclick=()=>openForwardSheet(picked().map(r=>r.ctForward),undefined,end);
    paint();
  };

  /* ---------- Поиск по переписке ---------- */
  const textOf=row=>row.querySelector('article>span:not(.tr)');
  function matchMessage(row,q,byAuthor){
    if(byAuthor){
      const name=Array.from(row.querySelector('.who')?.childNodes||[]).filter(n=>n.nodeType===3).map(n=>n.textContent).join('');
      return fold(name).includes(q);
    }
    const value=textOf(row)?.textContent;
    return !!value&&!/^(data:|https?:\/\/\S+$)/i.test(value)&&fold(value).includes(q);
  }
  const openSearch=(box,head)=>{
    const panel=head.parentElement,old=panel.querySelector('.ct-bar');
    if(old){old.querySelector('input').focus();return}
    const bar=el('div');bar.className='ct-bar';
    const field=el('label');field.className='ct-field';field.innerHTML=icon('search');
    const general=box.id==='log';
    const input=searchInput(general?'Текст или @ник':'Поиск в переписке…','Поиск по переписке');field.append(input);
    const count=el('span');count.className='ct-count';count.setAttribute('aria-live','polite');field.append(count);
    const up=button('ct-round','Предыдущее совпадение',icon('up')),down=button('ct-round','Следующее совпадение',icon('down')),x=button('ct-round','Закрыть поиск',icon('close'));
    bar.append(field,up,down);
    if(general&&window.SyndicateSaved?.available()){
      const saved=button('ct-round ct-saved','Закладки');
      saved.append(window.SyndicateIcon('Bookmark',19));saved.onclick=()=>window.SyndicateSaved.open();bar.append(saved);
    }
    bar.append(x);head.after(bar);
    let hits=[],at=-1,current=null;
    const marks=()=>{
      window.CSS?.highlights?.delete('ct-hit');
      box.querySelectorAll('.ct-current').forEach(r=>r.classList.remove('ct-current'));
      current?.classList.add('ct-current');
      const q=fold(input.value.trim());
      if(!q||(general&&q.startsWith('@')&&q.length>1)||!window.Highlight||!window.CSS?.highlights)return;
      const ranges=[];
      for(const r of hits){
        const text=textOf(r);if(!text)continue;const walker=document.createTreeWalker(text,NodeFilter.SHOW_TEXT);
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
      if(scroll&&current)current.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
    };
    /* keep=true — пришли новые сообщения: остаёмся на том же совпадении и не прокручиваем */
    const run=keep=>{
      const q=fold(input.value.trim()),previous=keep?current?.dataset.id:null;
      const byAuthor=general&&q[0]==='@'&&q.length>1,term=byAuthor?q.slice(1):q;
      hits=q?[...box.querySelectorAll('.msg')].filter(row=>matchMessage(row,term,byAuthor)):[];
      at=previous?hits.findIndex(r=>r.dataset.id===previous):-1;
      if(at<0)at=hits.length-1;
      show(!keep);
    };
    let frame=0;
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(bar.isConnected)run(true)})};
    const observer=new MutationObserver(()=>{if(!bar.isConnected)close();else if(input.value.trim())schedule()});
    observer.observe(box,{childList:true});
    const close=()=>{cancelAnimationFrame(frame);observer.disconnect();route?.disconnect();current=null;hits=[];input.value='';marks();bar.remove()};
    const route=general?new MutationObserver(()=>{if(panel.hidden||document.getElementById('dm'))close()}):null;
    route?.observe(panel,{childList:true,attributes:true,attributeFilter:['hidden']});
    input.addEventListener('input',()=>{cancelAnimationFrame(frame);frame=0;run(false)});
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur()}else if(e.key==='Escape')close()});
    /* стрелки не забирают фокус, чтобы клавиатура не прыгала */
    for(const b of [up,down])b.onpointerdown=e=>e.preventDefault();
    up.onclick=()=>{if(at>0){at--;show(true)}};
    down.onclick=()=>{if(at<hits.length-1){at++;show(true)}};
    x.onclick=close;
    show(false);input.focus();
  };
  const generalTab=document.getElementById('chatTab');
  if(generalTab){
    generalTab.setAttribute('aria-label','Чат · Поиск по сообщениям');
    generalTab.addEventListener('click',()=>{
      if(!document.getElementById('dm')&&generalTab.classList.contains('on'))openSearch(document.getElementById('log'),generalTab.parentElement);
    });
  }
  /* Private search only indexes currently loaded, authorized dialog rows. */
  const dmPlain=value=>String(value||'').trim().replace(/^data:[\s\S]*$/i,'').replace(/https?:\/\/[^\s]+/gi,'').replace(/\[\[[\s\S]*?\]\]/g,'').trim();
  const dayOf=value=>{const d=new Date(value);if(!Number.isFinite(+d))return'';return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
  const privateRows=box=>[...box.querySelectorAll('.msg[data-id]')].filter(row=>row._dmSearch&&!row.dataset.id.startsWith('pending-'));
  const scrollToPrivateRow=(box,row)=>{
    if(!row?.isConnected||!box.contains(row))return;
    const r=row.getBoundingClientRect(),b=box.getBoundingClientRect();
    box.scrollTo({top:box.scrollTop+r.top-b.top-(box.clientHeight-r.height)/2,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
  };
  const webURL=value=>{
    try{const url=new URL(value);return /^https?:$/.test(url.protocol)?url:null}catch{return null}
  };
  function collectAttachments(box){
    const sections={media:[],files:[],links:[]};
    for(const row of privateRows(box).reverse()){
      const payload=row.querySelector('article > span:not(.tr)');
      if(!payload)continue;
      const base={id:row.dataset.id,author:row._dmSearch.author,date:dayOf(row._dmSearch.date)};
      const used=new Set();
      const add=(kind,title,url,thumbnail)=>{
        const key=kind+':'+(url?.href||title);
        if(used.has(key))return;
        used.add(key);
        sections[kind].push({...base,title,url,thumbnail});
      };
      for(const item of payload.querySelectorAll('img,video,audio,a[href]')){
        if(item.closest('.sticker'))continue;
        if(item.tagName==='IMG'){
          const src=item.currentSrc||item.src,url=webURL(src);
          const thumb=url?.href||(/^data:image\/(?:png|jpeg|gif|webp);base64,/i.test(src)?src:null);
          add('media',item.alt||'Фотография',url,thumb);
        }else if(item.tagName==='VIDEO'){
          add('media','Видео',webURL(item.currentSrc||item.src));
        }else if(item.tagName==='AUDIO'){
          add('files',item.closest('.voice-player')?'Голосовое сообщение':item.closest('.music-track-player')?.getAttribute('aria-label')||'Аудиофайл',webURL(item.currentSrc||item.src));
        }else{
          const url=webURL(item.href);
          if(!url)continue;
          if(item.textContent.startsWith('📎 ')&&/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/files\//i.test(url.pathname)){
            add('files',item.textContent.slice(3).trim()||'Файл',url);
          }else add('links',url.hostname,url);
        }
      }
    }
    return sections;
  }
  function openAttachments(box,trigger){
    const panel=box.closest('#dm');
    if(!panel||document.querySelector('.dm-attachment-sheet'))return;
    const dialog=el('dialog');dialog.className='dm-attachment-sheet';dialog.setAttribute('aria-label','Вложения переписки');
    const head=el('div'),heading=el('h2','Вложения переписки');head.className='dm-att-head';
    const close=button('ct-round','Закрыть вложения',icon('close'));close.onclick=()=>dialog.close();head.append(heading,close);
    const filters=el('div');filters.className='dm-att-filters';filters.setAttribute('role','group');filters.setAttribute('aria-label','Тип вложений');
    const list=el('div');list.className='dm-att-list';
    const scope=el('p','Из загруженных сообщений этого диалога');scope.className='dm-att-scope';
    const tabs=[['media','Медиа','attachments'],['files','Файлы','file'],['links','Ссылки','link']];
    let data=collectAttachments(box);
    let selected=tabs.find(([id])=>data[id].length)?.[0]||'media',limit=36,frame=0,jump=null;
    const updateFilters=()=>{
      for(const b of filters.children){
        const label=b.dataset.label+' '+data[b.value].length;
        if(b.textContent!==label)b.textContent=label;
        b.setAttribute('aria-pressed',String(b.value===selected));
      }
    };
    const render=()=>{
      updateFilters();
      const entries=data[selected],out=[];
      for(const entry of entries.slice(0,limit)){
        const card=el('article'),go=button('dm-att-message','К сообщению · '+entry.title);
        const art=el('span');art.className='dm-att-art';art.innerHTML=icon(tabs.find(([id])=>id===selected)[2]);
        if(entry.thumbnail){const img=el('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=entry.thumbnail;art.replaceChildren(img)}
        const copy=el('span');copy.className='dm-att-copy';
        copy.append(el('strong',entry.title),el('small',[entry.author,entry.date].filter(Boolean).join(' · ')));
        go.append(art,copy);
        go.onclick=()=>{
          jump=privateRows(box).find(row=>row.dataset.id===entry.id)||null;
          dialog.close();
        };
        card.append(go);
        if(entry.url){
          const link=el('a','Открыть');link.href=entry.url.href;link.target='_blank';link.rel='noopener noreferrer';
          link.setAttribute('aria-label','Открыть · '+entry.title);card.append(link);
        }
        out.push(card);
      }
      if(!entries.length)out.push(el('p','В загруженных сообщениях таких вложений нет.'));
      if(entries.length>limit){
        const more=button('dm-att-more','');more.textContent='Показать ещё';
        more.onclick=()=>{limit+=36;render()};out.push(more);
      }
      list.replaceChildren(...out);
    };
    for(const [id,label] of tabs){
      const b=button('dm-att-filter','');b.value=id;b.dataset.label=label;
      b.onclick=()=>{selected=id;limit=36;list.scrollTop=0;render()};filters.append(b);
    }
    const updates=new MutationObserver(()=>{
      if(frame)return;
      frame=requestAnimationFrame(()=>{
        frame=0;
        const previous=data[selected];
        data=collectAttachments(box);
        const entries=data[selected];
        // Keep the focused control and scroll position when the displayed items are unchanged.
        const unchanged=entries.length===previous.length&&entries.every((item,i)=>{
          const old=previous[i];
          return item.id===old.id&&item.title===old.title&&item.author===old.author&&item.date===old.date&&item.url?.href===old.url?.href&&item.thumbnail===old.thumbnail;
        });
        if(unchanged)updateFilters();else render();
      });
    });
    const route=new MutationObserver(()=>{if(!panel.isConnected||!box.isConnected)dispose()});
    const dispose=()=>{cancelAnimationFrame(frame);updates.disconnect();route.disconnect();dialog.remove()};
    dialog.addEventListener('close',()=>{
      dispose();
      if(!panel.isConnected)return;
      if(jump?.isConnected){
        jump.tabIndex=-1;jump.focus({preventScroll:true});scrollToPrivateRow(box,jump);
      }else trigger.focus({preventScroll:true});
    },{once:true});
    dialog.append(head,scope,filters,list);
    panel.append(dialog);updates.observe(box,{childList:true});route.observe(document.body,{childList:true});route.observe(panel,{childList:true});
    render();dialog.showModal();
  }
  function openPrivateSearch(box,head,trigger){
    const panel=head.parentElement,old=panel.querySelector('.dm-workspace-search');
    if(old){old.querySelector('input[type=search]').focus();return}
    const bar=el('section');bar.className='dm-workspace-search';bar.setAttribute('aria-label','Поиск в текущей переписке');
    const top=el('div');top.className='dm-ws-top';
    const field=el('label');field.className='ct-field';field.innerHTML=icon('search');
    const input=searchInput('Текст или @автор','Поиск по переписке');field.append(input);
    const closeBtn=button('ct-round','Закрыть поиск',icon('close'));
    const attachments=button('ct-round','Вложения переписки',icon('attachments'));
    attachments.onclick=()=>openAttachments(box,attachments);top.append(field,attachments,closeBtn);
    const filters=el('div');filters.className='dm-ws-filters';
    const author=el('select');author.setAttribute('aria-label','Автор сообщения');const day=el('input');day.type='date';day.setAttribute('aria-label','Дата сообщения');
    const all=el('option','Все авторы');all.value='';author.append(all);
    const reset=button('dm-ws-reset','Сбросить фильтры');reset.textContent='Сброс';
    filters.append(author,day,reset);
    const nav=el('div');nav.className='dm-ws-nav';const count=el('span');count.className='dm-ws-count';count.setAttribute('aria-live','polite');
    const up=button('ct-round','Предыдущее совпадение',icon('up')),down=button('ct-round','Следующее совпадение',icon('down'));
    const latest=button('dm-ws-latest','К последним сообщениям');latest.textContent='Вниз ↓';
    nav.append(count,up,down,latest);
    const result=el('button');result.type='button';result.className='dm-ws-result';result.hidden=true;result.setAttribute('aria-label','Перейти к совпадению');
    const kinds=el('div');kinds.className='dm-kinds';
    let kind='';
    const types=[['','Все'],['mine','Мои'],['link','Ссылки'],['media','Медиа'],['voice','Аудио'],['reply','Ответы']];
    const accepts=(row,m)=>{switch(kind){
      case 'mine':return m.mine;
      case 'link':return /https?:\/\/[^\s]+/i.test(m.text);
      case 'media':return row.querySelector('article img,article video,article .sticker');
      case 'voice':return row.querySelector('article audio,article .voice');
      case 'reply':return row.querySelector('article .quote');
      default:return true;
    }};
    const selectKind=value=>{kind=value;for(const b of kinds.children)b.setAttribute('aria-pressed',String(b.value===kind));run(false)};
    for(const [id,title] of types){const b=el('button',title);b.type='button';b.value=id;b.setAttribute('aria-pressed',String(!id));b.onclick=()=>selectKind(id);kinds.append(b)}
    bar.append(top,filters,kinds,nav,result);head.after(bar);
    let hits=[],at=-1,current=null,frame=0,closed=false;
    const rows=()=>privateRows(box);
    const refreshAuthors=list=>{
      const selected=author.value,opts=[...new Set(list.map(r=>r._dmSearch.author).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ru'));
      if(author._keys===JSON.stringify(opts))return;author._keys=JSON.stringify(opts);
      const first=el('option','Все авторы');first.value='';
      author.replaceChildren(first,...opts.map(name=>{const o=el('option',name);o.value=name;return o}));
      if(opts.includes(selected))author.value=selected;
    };
    const clampScroll=row=>scrollToPrivateRow(box,row);
    const show=scroll=>{
      if(current&&current!==hits[at])current.classList.remove('ct-current');
      current=hits[at]||null;current?.classList.add('ct-current');
      const filtering=!!(kind||input.value.trim()||author.value||day.value);
      count.textContent=filtering?(hits.length?(at+1)+' / '+hits.length:'Нет совпадений'):'Загруженные сообщения';
      up.disabled=at<=0;down.disabled=at<0||at>=hits.length-1;
      result.hidden=!current;
      if(current){const m=current._dmSearch;result.replaceChildren(el('strong',m.author+' · '+dayOf(m.date)),el('span',(kind==='link'?m.text:dmPlain(m.text)).slice(0,100)||'Вложение'));if(scroll)clampScroll(current)}
    };
    const run=keep=>{
      if(closed)return;const previous=keep?current?.dataset.id:null,list=rows();refreshAuthors(list);
      const q=fold(input.value.trim()),byAuthor=q.startsWith('@')&&q.length>1,term=byAuthor?q.slice(1):q;
      const who=author.value,date=day.value;
      hits=(kind||q||who||date)?list.filter(row=>{const m=row._dmSearch;return accepts(row,m)&&(!who||m.author===who)&&(!date||dayOf(m.date)===date)&&(!q||(byAuthor?fold(m.author).includes(term):fold(dmPlain(m.text)).includes(term))) }):[];
      at=previous?hits.findIndex(row=>row.dataset.id===previous):-1;if(at<0)at=hits.length-1;show(!keep)
    };
    const close=()=>{if(closed)return;closed=true;cancelAnimationFrame(frame);watch.disconnect();route.disconnect();current?.classList.remove('ct-current');bar.remove();trigger?.focus({preventScroll:true})};
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(()=>{frame=0;if(!bar.isConnected||!box.isConnected)close();else run(true)})};
    const watch=new MutationObserver(schedule);watch.observe(box,{childList:true});
    const route=new MutationObserver(()=>{if(!panel.isConnected||!bar.isConnected)close()});route.observe(document.body,{childList:true});route.observe(panel,{childList:true});
    input.addEventListener('input',()=>run(false));author.onchange=day.onchange=()=>run(false);
    input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();input.blur();clampScroll(current)}else if(e.key==='Escape')close()});
    reset.onclick=()=>{input.value=author.value=day.value='';selectKind('')};
    up.onclick=()=>{if(at>0){at--;show(true)}};down.onclick=()=>{if(at<hits.length-1){at++;show(true)}};
    result.onclick=()=>clampScroll(current);
    latest.onclick=()=>{input.blur();box.scrollTo({top:box.scrollHeight,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
    closeBtn.onclick=close;run(true);input.focus();
  }
  window.addChatSearch=(box,head)=>{
    if(head.querySelector('.dm-search'))return;
    const b=button('dm-search','Поиск по переписке',icon('search'));
    b.onclick=()=>openPrivateSearch(box,head,b);head.append(b);
  };
})();
