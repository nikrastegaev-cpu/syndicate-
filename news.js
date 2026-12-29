/* Лента новостей: шапка карточки, меню, реакции, комментарии, фото, кнопка «＋».
   Переставляет уже созданные app-4.js элементы, их обработчики сохраняются. */
(()=>{
'use strict';
const $=s=>document.querySelector(s);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=e=>{e.stopPropagation();fn?.(b)};return b};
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
  if(author&&author.avatar)face.append(ctx.photo(author.avatar));else face.textContent=n.author?[...n.author][0].toUpperCase():(n.poll?'📊':'📰');
  who.append(el('b',null,n.author||'Союз'),el('time',null,ctx.when(n.created_at)));
  tags.append(el('span','nx-tag',n.important?'★ Важное':n.poll?'Опрос':'Новость'));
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
    const add=button('nx-add','☺＋',b=>toggle(openReacts,key,reacts,'nx-all',b));
    add.setAttribute('aria-label','Поставить реакцию');add.setAttribute('aria-expanded',openReacts.has(key));
    reacts.classList.toggle('nx-all',openReacts.has(key));reacts.append(add);bar.append(reacts);
  }
  if(talk){
    const total=(n.comments||[]).length,count=button('nx-count',null,b=>toggle(openTalk,key,talk,'nx-open',b));
    const icon=el('i','nx-bubble');icon.setAttribute('aria-hidden','true');
    count.append(icon,el('span','nx-label',total?ctx.t('Комментарии'):ctx.t('Написать комментарий…')));
    if(total)count.append(el('b','nx-total',total));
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
  list.append(
    button(null,'📝 Новость',()=>pick('#nf','#nfToggle',()=>$('#nf').classList.contains('open'))),
    button(null,'📊 Опрос',()=>pick('#pollComposer','#pollComposer .poll-new',()=>!$('#pollComposer .poll-form')?.hidden)));
  wrap.append(list,main);document.body.append(wrap);
}
fab();
document.addEventListener('click',e=>{if(!e.target.closest?.('.nx-menu,.nx-more')){openMenu=null;document.querySelectorAll('.nx-menu').forEach(m=>{m.hidden=true})}});
window.News={decorate,markRead};
})();
