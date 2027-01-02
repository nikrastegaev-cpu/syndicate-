import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const app=readFileSync('app-4.js','utf8');
function part(start,end){
  const i=app.indexOf(start),j=app.indexOf(end,i);
  assert(i>=0&&j>i,start);
  return app.slice(i,j);
}

// Count detaches, including implicit ones during insertion, like a media player losing its DOM parent.
class Element {
  constructor(tag,text=''){
    this.tag=tag;this.textContent=text;this.children=[];this.dataset={};this.style={};
    this.classList={add(){}};this.detaches=0;this.scrollHeight=300;this.scrollTop=0;this.clientHeight=300;
  }
  get childNodes(){return this.children}
  get firstChild(){return this.children[0]||null}
  get nextSibling(){const a=this.parentNode.children;return a[a.indexOf(this)+1]||null}
  get childElementCount(){return this.children.length}
  remove(){
    if(!this.parentNode)return;
    if(this.parentNode.tag!=='fragment')this.detaches++;
    const a=this.parentNode.children;a.splice(a.indexOf(this),1);this.parentNode=null;
  }
  append(...nodes){for(const n of nodes)this.insertBefore(typeof n==='string'?el('text',n):n,null)}
  insertBefore(n,next){
    if(n.tag==='fragment'){for(const item of [...n.children])this.insertBefore(item,next);return}
    n.remove();const i=next?this.children.indexOf(next):this.children.length;assert(i>=0);
    this.children.splice(i,0,n);n.parentNode=this;
  }
  replaceChildren(...nodes){for(const n of [...this.children])n.remove();this.append(...nodes)}
  addEventListener(){}
  setAttribute(){}
  querySelectorAll(){return []}
  querySelector(selector){
    if(selector==='.msg-footer > .rc')return this.querySelector('.msg-footer')?.querySelector('.rc');
    for(const child of this.children){
      if(child.tag===selector||child.className?.split(' ').includes(selector.slice(1))&&selector.startsWith('.'))return child;
      const found=child.querySelector(selector);if(found)return found;
    }
    return null;
  }
}
const el=(tag,text)=>new Element(tag,text);
const msg=(id,body='test')=>({id,nick:'Alice',created_at:'2026-12-29T12:00:00Z',mine:true,body});
function fixture(){
  const log=el('log'),box=el('dmLog');box.dataset.ready='1';
  const document={hidden:false,createDocumentFragment:()=>el('fragment'),createElement:el,createTextNode:s=>el('text',s)};
  const ctx={log,box,document,expireFrames(){},el,console,lang:'ru',frames:{},people:[],admin:false,
    memberRank:()=>1,foreign:()=>false,rxFill(){},rxSetup(){},syncDmPresence(){},dmTotal:()=>0,
    dmWith:'Bob',dmReady:false,unread:{},lastIn:null,paintDm(){},dmHoldInProgress:false,
    dmPendingByTarget:{},listenTyping(){},dmSeen:'',dmExtras(){},code:'test',dmList(){ctx.closed=true},
    data0:{nick:'Alice',people:[{nick:'Bob'}]},isStorageAttachment:s=>s.startsWith('https://media/'),
    attachment:()=>el('audio'),db:{rpc:async()=>({data:[]})},requestAnimationFrame(){},setTimeout,
    $:s=>s==='#log'?log:s==='#dmLog'?ctx.box:null};
  runInNewContext([
    part('function syncChatRows','function render(d)'),
    'let mentionCache;',part('function mentionIndex()', 'const attachment=url=>'),
    part('let dmRequest=','let reactionPickerDismissed'),
    'this.poll=dmPoll;this.rich=rich;this.mentions=mentionIndex;',
    'this.draw=d=>{',part("  const log=$('#log'),bottom=", '  const keepPlace='),'}'
  ].join('\n'),ctx);
  ctx.load=async list=>{ctx.dmCall=async()=>({list});await ctx.poll()};
  return ctx;
}
const ids=box=>box.children.map(n=>n.dataset.id||'date');
test('public chat edits, reactions, insertion and deletion preserve an unchanged player',()=>{
  const c=fixture(),player=msg(2,'https://media/a'),draw=(chat,reacts=[])=>c.draw({nick:'Alice',chat,reacts});
  draw([msg(1),player,msg(3)]);
  const row=c.log.children[2],audio=row.querySelector('audio');assert(audio);
  draw([player,msg(3,'edited'),msg(4)],[{id:2,emoji:'🔥',n:2}]);
  assert.deepEqual(ids(c.log),['date','2','3','4']);
  assert.equal(c.log.children[1],row);assert.equal(row.detaches,0);
  assert.equal(row.querySelector('.msg-footer > .rc').firstChild.textContent,'🔥 2');
  assert.equal(c.log.children[2].querySelector('span').firstChild.textContent,'edited');
  draw([msg(1),player]);assert.equal(row.detaches,0);
  assert.equal(row.querySelector('.msg-footer > .rc').childElementCount,0);
  draw([]);assert.equal(row.detaches,1);assert.deepEqual(ids(c.log),[]);
});
test('DM: seen receipts do not detach playing media, edited or removed neighbors update',async()=>{
  const c=fixture(),m=msg(2,'https://media/b');
  await c.load([msg(1),m,msg(3)]);
  const row=c.box.children[2];assert(row.querySelector('audio'));
  await c.load([{...m,seen:true},msg(3,'edited'),msg(4)]);
  assert.deepEqual(ids(c.box),['date','2','3','4']);assert.equal(c.box.children[1],row);
  assert.equal(row.dataset.seen,'1');assert.equal(row.detaches,0);
  assert.equal(c.box.children[2].querySelector('span').firstChild.textContent,'edited');
  await c.load([msg(2,'https://media/new')]);assert.equal(row.detaches,1);
});
test('a slower DM response cannot replace newer messages',async()=>{
  const c=fixture();let resolve;
  c.dmCall=()=>new Promise(done=>resolve=done);
  const first=c.poll();await c.load([msg(5)]);resolve({list:[msg(1)]});await first;
  assert.deepEqual(ids(c.box),['date','5']);
});
test('a deleted contact response cannot close a different dialog',async()=>{
  const c=fixture();let reject;
  c.dmCall=()=>new Promise((_,fail)=>reject=fail);
  const first=c.poll();c.dmWith='Alice';reject(Error('nobody'));await first;
  assert(!c.closed);
});
test('mention links update with the roster and preserve links containing @',()=>{
  const c=fixture(),before=c.mentions();assert.equal(c.mentions(),before);
  assert.equal(c.rich('@bOb')[1].tabIndex,0);
  assert.equal(c.rich('https://example.org/@Bob')[1].tag,'a');
  c.data0={nick:'Alice',people:[]};assert.notEqual(c.mentions(),before);
  assert.equal(c.rich('@Bob')[1].tabIndex,undefined);
});
test('appending one public message retains all 500 existing rows and the date separator',()=>{
  const c=fixture(),chat=Array.from({length:500},(_,i)=>msg(i+1));
  c.draw({nick:'Alice',chat});
  const before=[...c.log.children];assert.equal(before.length,501);
  c.draw({nick:'Alice',chat:[...chat,msg(501)]});
  assert.equal(c.log.children.length,502);
  before.forEach((row,i)=>{assert.equal(row,c.log.children[i]);assert.equal(row.detaches,0)});
});
test('reactions arriving out of order do not undo the latest result',async()=>{
  const c=fixture(),pending=[];
  c.db.rpc=()=>new Promise(resolve=>pending.push(resolve));
  await c.load([msg(1)]);await c.load([msg(1)]);
  const bar=c.box.children[1].querySelector('.msg-footer > .rc');
  pending[1]({data:[{message_id:1,emoji:'👍',code:'test',nick:'Alice'}]});
  await new Promise(done=>setImmediate(done));
  assert.equal(bar.firstChild.textContent,'👍 1');
  pending[0]({data:[]});
  await new Promise(done=>setImmediate(done));
  assert.equal(bar.firstChild.textContent,'👍 1');
});
test('changing day replaces only the affected separator',()=>{
  const c=fixture(),next={...msg(2),created_at:'2026-12-30T12:00:00Z'};
  c.draw({nick:'Alice',chat:[msg(1),next]});
  assert.deepEqual(ids(c.log),['date','1','date','2']);
  const tomorrow=c.log.children[2];
  c.draw({nick:'Alice',chat:[next]});
  assert.deepEqual(ids(c.log),['date','2']);assert.equal(c.log.firstChild,tomorrow);
});
test('general chat preserves unsent drafts on edit and slow sends',()=>{
  const next=runInNewContext(part('function nextChatText','const form=(id,action')+'nextChatText');
  assert.equal(next('a','a',false,''),'');
  assert.equal(next('b','a',false,''),'b');
  assert.equal(next('a','a',true,'draft'),'draft');
});
test('home cache skips identical polls and does not persist session-only accounts',()=>{
  const writes=[];
  const env={seen:'a',code:'test',localStorage:{getItem:()=>env.active,setItem:(k,v)=>writes.push(JSON.parse(v))}};
  const save=runInNewContext(part('let cachedHomeState','const api=async')+'saveHomeSnapshot',env);
  save({});assert.equal(writes.length,0);
  env.active='test';save({vs_avatar:'image'});save({});
  assert.equal(writes.length,1);assert.equal(writes[0].d.vs_avatar,null);
  env.seen='b';save({});assert.equal(writes.length,2);
});
test('search separates rank and badges from author and ignores encoded media',()=>{
  const src=readFileSync('chat-tools.js','utf8');
  const match=runInNewContext(src.slice(src.indexOf('const fold='),src.indexOf('  /* type=search'))+src.slice(src.indexOf('const textOf='),src.indexOf('const openSearch='))+'matchMessage');
  const row={querySelector:s=>s==='.who'?{childNodes:[{nodeType:1,textContent:'Р5'},{nodeType:3,textContent:'Ёж'}]}:{textContent:'Вперёд'}};
  assert(match(row,'еж',true));assert(!match(row,'р5',true));assert(match(row,'вперед',false));
  assert(!match({querySelector:()=>({textContent:'data:image/jpeg;base64,abc'})},'abc',false));
});
test('polling joins concurrent requests and runs one queued realtime refresh',async()=>{
  let calls=0,release,errors=[];
  const nav={onLine:true},doc={hidden:false};
  const poller=runInNewContext(part('function poller(fn)','const pollDm=')+'poller',{navigator:nav,document:doc,showNetworkError:e=>errors.push(e)});
  const poll=poller(()=>{calls++;return new Promise(done=>release=done)});
  const first=poll();await Promise.resolve();assert.equal(calls,1);
  assert.equal(poll(),first);assert.equal(poll(true),first);assert.equal(poll(true),first);
  release();await first;await Promise.resolve();assert.equal(calls,2);release();await new Promise(r=>setImmediate(r));
  nav.onLine=false;assert.equal(poll(true),undefined);assert.equal(calls,2);assert.equal(errors.length,0);
});
test('bookmarks store only valid unique message IDs with a bounded list',()=>{
  const text=readFileSync('bookmarks.js','utf8');
  const fn=runInNewContext(text.slice(text.indexOf('const validId='),text.indexOf('const account='))+'normalizeIds');
  assert.equal(JSON.stringify(fn(['5','5',6,null,'<img>','abc'])),'["5","6"]');
  assert.equal(fn(Array.from({length:400},(_,i)=>String(i))).length,200);
  assert.equal(fn({bad:true}).length,0);
});
test('startup notifications tolerate a missing event feed and keep the last known ID',()=>{
 const env={last:null,document:{hidden:false,querySelector:()=>null},beep:()=>{}};
 const notify=runInNewContext(part('function notify(d){','\n}')+'\n};notify',env);
 const data={chat:[],news:[]};
 notify(data);assert.equal(env.last.events,0);
 notify({...data,events:[{id:7}]});notify({...data,events:null});
 assert.equal(env.last.events,7);assert.equal(data.events,undefined);
});

test('a delayed public refresh after reconnect cannot roll back a newer edit, deletion or reaction',async()=>{
  let chat=[msg(1,'before'),msg(2,'to delete'),msg(3,'react here')],reacts=[];
  let online=true,releaseOldLoad,holdNextLoad=false;
  async function transport(name,{p_action,p_data}){
    if(name==='vs_bot_avatar')return {data:null};
    if(!online)return {error:Error('offline')};
    if(p_action==='edit_chat')chat=chat.map(row=>row.id===p_data.id?{...row,body:p_data.body}:row);
    if(p_action==='del_chat')chat=chat.filter(row=>row.id!==p_data.id);
    if(p_action==='react')reacts=[{id:p_data.id,emoji:'🔥',n:1}];
    if(p_action==='chat')chat=[...chat,msg(4,p_data.body)];
    const response={data:{nick:'Alice',chat:structuredClone(chat),reacts:structuredClone(reacts)}};
    if(p_action==='load'&&holdNextLoad){holdNextLoad=false;return new Promise(resolve=>releaseOldLoad=()=>resolve(response))}
    return response;
  }
  function client(){
    const c=fixture(),ctx={db:{rpc:transport},code:'synthetic',vsAvatarLoaded:true,vsAvatarPromise:null,vsAvatarCache:null,
      netError:false,say(){},t:text=>text,window:{dispatchEvent(){}},Event,maybeDeliverVsBroadcast(){},saveHomeSnapshot(){},
      render(data){ctx.data0=data;c.draw(data)},data0:null};
    runInNewContext(part('let appRequest=','const btn=')+'this.api=api;',ctx);
    return {c,load:ctx.api};
  }
  const a=client(),b=client();
  await a.load();
  online=false;await assert.rejects(()=>a.load(),/offline/);
  online=true;holdNextLoad=true;
  const reconnect=a.load();
  await b.load('edit_chat',{id:1,body:'after'});
  await b.load('del_chat',{id:2});
  await b.load('react',{id:3});
  await a.load('chat',{body:'new message'});
  releaseOldLoad();await reconnect;
  assert.deepEqual(ids(a.c.log),['date','1','3','4']);
  assert.equal(a.c.log.children[1].querySelector('span').firstChild.textContent,'after');
  assert.equal(a.c.log.children[2].querySelector('.msg-footer > .rc').firstChild.textContent,'🔥 1');
});
