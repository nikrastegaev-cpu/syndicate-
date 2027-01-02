/* Лента новостей: шапка карточки, меню, реакции, комментарии, фото, кнопка «＋».
   Переставляет уже созданные app-4.js элементы, их обработчики сохраняются. */
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=e=>{e.stopPropagation();fn?.(b)};return b};
function icon(path){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 const line=document.createElementNS(svg.namespaceURI,'path');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('class','line-ic');
 svg.setAttribute('aria-hidden','true');line.setAttribute('d',path);svg.append(line);return svg;
}
const openReacts=new Set(),openTalk=new Set(),shown=new Set();let openMenu=null,seen=0;
try{seen=+localStorage.getItem('newsSeenId')||0}catch(_){}
const store=v=>{try{localStorage.setItem('newsSeenId',v)}catch(_){}};

function zoom(src){
  const veil=el('div','nx-zoom'),img=el('img');img.src=src;img.alt='';
  veil.setAttribute('role','dialog');veil.append(img,button('nx-zoom-close','✕',()=>veil.remove()));veil.onclick=()=>veil.remove();
  document.body.append(veil);
}
function toggle(set,key,node,cls,control){
  const on=!set.has(key);on?set.add(key):set.delete(key);node.classList.toggle(cls,on);control.setAttribute('aria-expanded',on);
}

function decorate(a,n,d,ctx){
  const key=String(n.id),type=n.important?'important':n.poll?'poll':'news';
  a.className='nx nx-'+type;a.dataset.news=key;
  if(!shown.has(key)){a.classList.add('nx-in');shown.add(key)}

  const head=el('div','nx-head'),face=el('span','nx-ava'),who=el('div','nx-who'),tags=el('div','nx-tags');
  const author=n.author&&(d.people||[]).find(p=>p.nick===n.author);
  if(author&&author.avatar)face.append(ctx.photo(author.avatar));else if(n.author)face.textContent=[...n.author][0].toUpperCase();
  else face.append(icon(n.poll?'M5 19v-6M12 19V5M19 19V9':'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5'));
  const time=el('time',null,ctx.when(n.created_at));
  if(n.created_at)time.dateTime=n.created_at;
  who.append(el('b',null,n.author||'Союз'),time);
  tags.append(el('span','nx-tag',n.important?'Важное':n.poll?'Опрос':'Новость'));
  if(seen&&n.id>seen)tags.append(el('span','nx-tag nx-new','Новое'));
  head.append(face,who,tags);

  a.querySelector(':scope>small')?.remove();
  const edit=a.querySelector(':scope>.news-edit-icon'),trash=a.querySelector(':scope>.news-delete-icon');
  if(edit||trash){
    const menu=el('div','nx-menu');menu.hidden=openMenu!==key;
    const more=button('nx-more','⋯',()=>{const show=menu.hidden;document.querySelectorAll('.nx-menu').forEach(m=>{m.hidden=true});menu.hidden=!show;openMenu=show?key:null});
    more.setAttribute('aria-label','Действия с записью');
    if(edit){edit.addEventListener('click',()=>{menu.hidden=true;openMenu=null});menu.append(edit)}
    menu.append(button('nx-star',n.important?'☆ Снять отметку':'★ Сделать важной',async b=>{
      b.disabled=true;openMenu=null;menu.hidden=true;
      if(!await ctx.important(n.id,!n.important))b.disabled=false;
    }));
    if(trash)menu.append(trash);
    head.append(more,menu);
  }
  a.prepend(head);

  const pic=a.querySelector(':scope>img');
  if(pic){pic.classList.add('nx-photo');pic.onclick=e=>{e.stopPropagation();if(pic.src)zoom(pic.src)}}

  const reacts=a.querySelector(':scope>.news-reactions'),talk=a.querySelector(':scope>.news-comments');
  const bar=el('div','nx-bar');
  if(reacts){
    [...reacts.children].forEach((b,i)=>{const emoji=['👍','❤️','😂','🔥','😮','😢'][i];if(!(n.reactions||[]).some(r=>r.emoji===emoji&&r.n))b.classList.add('nx-zero')});
    const add=button('nx-add',null,b=>toggle(openReacts,key,reacts,'nx-all',b));
    add.append(icon('M13 5A7 7 0 1 0 19 13M17 7h6M20 4v6M8 13q3 3 6 0M8 9h.01M13 9h.01'));
    add.setAttribute('aria-label','Поставить реакцию');add.setAttribute('aria-expanded',openReacts.has(key));
    reacts.classList.toggle('nx-all',openReacts.has(key));reacts.append(add);bar.append(reacts);
  }
  if(talk){
    const list=n.comments||[],total=list.length,last=list[total-1];
    const count=button('nx-count'+(total?'':' nx-empty'),null,b=>toggle(openTalk,key,talk,'nx-open',b));
    const faces=el('span','nx-faces'),txt=el('span','nx-text');
    faces.setAttribute('aria-hidden','true');
    if(total){
      /* аватарки последних трёх разных собеседников */
      const nicks=[...new Set(list.map(c=>c.nick).reverse())].slice(0,3).reverse();
      for(const nick of nicks){
        const face=el('span','nx-face',[...String(nick||'?')][0].toUpperCase()),p=(d.people||[]).find(p=>p.nick===nick);
        if(p&&p.avatar){face.textContent='';face.append(ctx.photo(p.avatar))}
        faces.append(face);
      }
      txt.append(el('b',null,last.nick),el('span','nx-last',last.body));
    }else{
      const dots=el('span','nx-typing');dots.append(el('i'),el('i'),el('i'));faces.append(dots);
      txt.append(el('b',null,ctx.t('Комментарии')),el('span','nx-last',ctx.t('Написать комментарий…')));
    }
    count.append(faces,txt);
    if(total){const badge=el('span','nx-total',total);badge.setAttribute('aria-label',ctx.t('Комментарии')+': '+total);count.append(badge)}
    count.append(el('span','nx-chev'));
    count.setAttribute('aria-expanded',openTalk.has(key));
    talk.classList.toggle('nx-open',openTalk.has(key));bar.append(count);
    a.append(bar,talk);
  }else a.append(bar);
}

/* открыта вкладка новостей: всё показанное считается прочитанным при следующем запуске */
function markRead(items){
  const max=Math.max(0,...items.map(n=>+n.id));if(!max)return;
  const section=$('#news');
  if(!seen){seen=max;store(max)}else if(section&&!section.hidden)store(max);
  if(section&&!section.dataset.nx){section.dataset.nx=1;
    new MutationObserver(()=>{if(!section.hidden&&section.dataset.max)store(section.dataset.max)}).observe(section,{attributes:true,attributeFilter:['hidden']})}
  if(section)section.dataset.max=max;
}

function fab(){
  const wrap=el('div');wrap.id='newsFab';
  const list=el('div','nx-choices');list.hidden=true;
  const main=button('nx-plus','＋',()=>{list.hidden=!list.hidden;wrap.classList.toggle('open',!list.hidden)});
  main.setAttribute('aria-label','Добавить запись');
  const pick=(form,opener,isOpen)=>{list.hidden=true;wrap.classList.remove('open');if(!isOpen())$(opener)?.click();$(form)?.scrollIntoView({behavior:'smooth',block:'center'})};
  const choice=(kind,label,paths,fn)=>{
    const b=button('nx-choice nx-choice-'+kind,null,fn),ic=el('i');
    ic.setAttribute('aria-hidden','true');
    ic.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+paths+'</svg>';
    b.append(el('span',null,label),ic);return b;
  };
  list.append(
    choice('news','Новость','<path d="M12 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6"/><path d="M17.5 3.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z"/>',()=>pick('#nf','#nfToggle',()=>$('#nf').classList.contains('open'))),
    choice('poll','Опрос','<path d="M5 20v-7M12 20V4M19 20v-11" stroke-width="3.5"/>',()=>pick('#pollComposer','#pollComposer .poll-new',()=>!$('#pollComposer .poll-form')?.hidden)));
  wrap.append(list,main);document.body.append(wrap);
}
fab();
document.addEventListener('click',e=>{if(!e.target.closest?.('.nx-menu,.nx-more')){openMenu=null;document.querySelectorAll('.nx-menu').forEach(m=>{m.hidden=true})}});
window.News={decorate,markRead};
})();
