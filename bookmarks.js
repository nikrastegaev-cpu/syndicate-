/* Local bookmarks for the public alliance chat. Only message IDs are persisted. */
(()=>{
'use strict';
const log=document.getElementById('log'),chat=document.getElementById('chat');
if(!log||!chat)return;
const validId=id=>/^\d{1,20}$/.test(String(id));
function normalizeIds(value){
 return Array.isArray(value)?[...new Set(value.filter(validId).map(String))].slice(0,200):[];
}
const account=()=>{const id=window.chatCtx?.data()?.game_id;return validId(id)?String(id):null};
function storeFor(){
 try{return localStorage.getItem('code')?localStorage:sessionStorage}catch{return null}
}
function read(id){
 try{return normalizeIds(JSON.parse(storeFor(id)?.getItem('syndicate:bookmarks:'+id)||'[]'))}catch{return []}
}
function write(id,ids){
 try{const store=storeFor(id);if(!store)return false;store.setItem('syndicate:bookmarks:'+id,JSON.stringify(normalizeIds(ids)));return true}catch{return false}
}
const elem=(tag,cls='',value='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=value;return e};
const icon=(name,size)=>window.SyndicateIcon(name,size);
const button=(text,action,cls='',glyph)=>{const b=elem('button',cls,text);b.type='button';b.onclick=action;if(glyph)b.prepend(icon(glyph,19));return b};
let dialog,source,openedFor,noticeTimer;
const find=id=>Array.from(log.children).find(row=>row.classList.contains('msg')&&row.dataset.id===String(id));
function paint(){
 const id=account(),saved=new Set(id?read(id):[]);
 for(const row of log.querySelectorAll('.msg[data-id]')){
  row.classList.toggle('saved-message',saved.has(row.dataset.id));
 }
 if(dialog?.open){
  if(id!==openedFor||chat.hidden||document.getElementById('dm'))dialog.close();
  else fill();
 }
}
function toggle(value){
 const id=account(),msg=String(value);if(!id||!validId(msg))return false;
 const ids=read(id),already=ids.includes(msg);
 if(!write(id,already?ids.filter(x=>x!==msg):[msg,...ids])){
  window.chatCtx?.say('Не удалось сохранить закладку на устройстве');return false;
 }
 paint();window.chatCtx?.say(already?'Закладка удалена':'Сохранено в закладки');return true;
}
function describe(row){
 const who=row?.querySelector('.who'),body=row?.querySelector('article>span:not(.tr)');
 const name=who?[...who.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join('').trim():'';
 return [name||'Сообщение',body?.textContent?.trim().slice(0,140)||'Вложение или награда'];
}
function fill(){
 const list=dialog.querySelector('.saved-list'),scroll=list.scrollTop,ids=read(openedFor);
 dialog.querySelector('.saved-hint').textContent='Только на этом устройстве · '+ids.length+'/200';
 list.replaceChildren();
 if(!ids.length)list.append(elem('p','saved-empty','Удерживай сообщение и выбери «В закладки». Сохранённые сообщения появятся здесь.'));
 for(const id of ids){
  const row=find(id),line=elem('div','saved-line'),[name,text]=describe(row);
  const jump=button('',()=>{const target=find(id);if(!target)return;dialog.close();clearTimeout(noticeTimer);log.querySelectorAll('.saved-jump').forEach(n=>n.classList.remove('saved-jump'));target.classList.add('saved-jump');target.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});noticeTimer=setTimeout(()=>target.classList.remove('saved-jump'),2200)},'saved-item');
  jump.disabled=!row;
  jump.append(elem('strong','',row?name:'Сообщение недоступно'),elem('small','',row?text:'Возможно, оно удалено или вышло за пределы загруженной истории.'));
  const remove=button('',()=>toggle(id),'saved-remove','Trash2');remove.setAttribute('aria-label','Удалить закладку '+id);
  line.append(jump,remove);list.append(line);
 }
 list.scrollTop=scroll;
}
function open(){
 const id=account();if(!id)return;
 if(dialog)return;
 source=document.activeElement;openedFor=id;
 dialog=elem('dialog','saved-dialog');dialog.setAttribute('aria-label','Закладки');
 const head=elem('div','saved-head'),title=elem('h2','','Закладки'),close=button('',()=>dialog.close(),'saved-close','X');
 close.setAttribute('aria-label','Закрыть закладки');head.append(icon('Bookmark',24),title,close);
 const hint=elem('p','saved-hint','Только на этом устройстве · '+read(id).length+'/200');
 const list=elem('div','saved-list');dialog.append(head,hint,list);document.body.append(dialog);
 dialog.addEventListener('close',()=>{dialog.remove();dialog=null;if(source?.isConnected)source.focus({preventScroll:true})},{once:true});
 dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});
 fill();dialog.showModal();
}
window.SyndicateSaved={open,toggle,has:value=>{const id=account();return !!id&&read(id).includes(String(value))},available:()=>!!account()};
let scheduled=false;
const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(()=>{scheduled=false;paint()})}};
new MutationObserver(schedule).observe(log,{childList:true});
new MutationObserver(schedule).observe(chat,{childList:true,attributes:true,attributeFilter:['hidden']});
window.addEventListener('syndicate:app-ready',schedule);
window.addEventListener('storage',e=>{if(e.key?.startsWith('syndicate:bookmarks:'))schedule()});
})();
