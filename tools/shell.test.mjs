import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {ceremonyAssets} from './ceremony-assets.mjs';
const read=file=>readFileSync(file,'utf8');
const scope='https://example.org/syndicate/';
function worker(){
  const events={},hits=[],installed=[],writes=[];
  const cache={
    addAll:async requests=>installed.push(...requests),
    add:async request=>installed.push(request),
    match:async()=>null,put:async request=>writes.push(request)
  };
  const context={
    self:{registration:{scope},location:new URL(scope),addEventListener:(name,fn)=>events[name]=fn,skipWaiting(){}},
    URL,Request,Response,setTimeout,clearTimeout,
    caches:{open:async()=>cache,match:async()=>new Response('saved')},
    fetch:async()=>{hits.push(1);return new Response('online')}
  };
  runInNewContext(read('sw.js'),context);
  const get=(path,options={})=>{
    let result;
    const request={url:new URL(path,scope).href,method:'GET',headers:new Headers(),...options};
    events.fetch({request,respondWith:value=>result=value});
    return result;
  };
  return {events,hits,installed,writes,context,cache,get};
}
test('install requests each URL once and tolerates optional failures',async()=>{
  const w=worker();
  w.cache.add=async()=>{throw Error('missing icon')};
  let work;
  w.events.install({waitUntil:p=>work=p});await work;
  const urls=w.installed.map(r=>r.url);
  assert.equal(new Set(urls).size,urls.length);
  assert(urls.includes(scope+'index.html'));
  assert(urls.includes(scope+'theme-components.css?v=1'));
  w.cache.addAll=async()=>{throw Error('missing script')};
  w.events.install({waitUntil:p=>work=p});await assert.rejects(work,/missing script/);
});
test('ceremony stills install for offline use and film formats bypass the worker',async()=>{
  const w=worker();
  let work;
  w.events.install({waitUntil:p=>work=p});await work;
  const installed=w.installed.map(r=>r.url);
  for(const {art,poster,mp4,webm} of ceremonyAssets()){
    for(const image of [art,poster]){
      assert(installed.includes(scope+image));
      w.cache.match=async()=>new Response('still');
      assert.equal(await (await w.get(image)).text(),'still');
    }
    for(const video of [mp4,webm]){
      assert(!installed.includes(scope+video));
      assert.equal(w.get(video),undefined);
      assert.equal(w.get(video,{headers:new Headers({Range:'bytes=0-'})}),undefined);
    }
  }
});
test('unknown URLs, private requests and partial downloads bypass the worker',()=>{
  const {get}=worker();
  for(const url of ['auth/v1/user','api?v=1','https://cdn.jsdelivr.net/file.js','uploads/photo.jpg','faq.js?v=999'])assert.equal(get(url),undefined);
  for(const options of [{method:'POST'},{headers:new Headers({Range:'bytes=0-'})},{headers:new Headers({Authorization:'test'})}])assert.equal(get('flag.png',options),undefined);
  assert.equal(get('private',{mode:'navigate'}),undefined);
});
test('static hit avoids network, quota errors preserve the response',async()=>{
  const w=worker();
  w.cache.match=async()=>new Response('hit');
  assert.equal(await (await w.get('flag.png')).text(),'hit');assert.equal(w.hits.length,0);
  w.cache.match=async()=>null;
  w.cache.put=async()=>{throw Error('quota')};
  assert.equal(await (await w.get('flag.png')).text(),'online');
});
test('offline and server failures use the saved home, login cannot replace it',async()=>{
  const w=worker(),visit=()=>w.get('./?code=test',{mode:'navigate'});
  assert.equal(await (await visit()).text(),'online');assert.equal(w.writes.length,0);
  w.context.fetch=async()=>new Response('unavailable',{status:503});
  assert.equal(await (await visit()).text(),'saved');
  w.context.fetch=async()=>{throw Error('offline')};
  assert.equal(await (await visit()).text(),'saved');
  w.context.caches.match=async()=>null;
  assert.equal((await visit()).type,'error');
});
test('scrolling does not scan messages, reaching bottom clears unread count',()=>{
  const html=read('index.html'),start=html.indexOf('let seen=0,latest=');
  assert(start>0);
  let refresh,scroll,scans=0;
  const rows=[],down={dataset:{},hasAttribute:()=>Object.hasOwn(down.dataset,'new')};
  const log={scrollHeight:1000,scrollTop:900,clientHeight:100,querySelectorAll(){scans++;return rows},addEventListener:(_,fn)=>scroll=fn};
  const add=(id,me=false)=>rows.push({dataset:{id},classList:{contains:()=>me}});
  add(1);
  runInNewContext(html.slice(start,html.indexOf('})();',start)),{log,down,window:{},requestAnimationFrame:fn=>{fn();return 0},
    MutationObserver:class{constructor(fn){refresh=fn}observe(){}}});
  log.scrollTop=0;
  for(let i=0;i<100;i++)scroll();
  assert.equal(scans,1);
  add(2,true);add(3);refresh();assert.equal(down.dataset.new,'1');
  down.onclick();assert.equal(down.hidden,true);assert.equal(down.dataset.new,undefined);
});
test('grouping only touches changed rows and their next neighbor',()=>{
  const js=read('chat-v2.js'),start=js.indexOf('const author=row');
  assert(start>0);
  let changed,reads=0;
  const rows=[],log={querySelectorAll:()=>rows};
  const row=(name,prev)=>({parentNode:log,nodeType:1,previousElementSibling:prev,matches:()=>true,
    querySelector(){reads++;return {textContent:name}},classList:{toggle(_,value){this.cont=value}}});
  for(let i=0;i<1000;i++)rows.push(row('a',rows.at(-1)));
  runInNewContext(js.slice(start,js.indexOf('})();',start)),{log,MutationObserver:class{constructor(fn){changed=fn}observe(){}}});
  reads=0;
  const last=row('a',rows.at(-1));
  changed([{addedNodes:[last]}]);assert(last.classList.cont);assert.equal(reads,2);
  const other=row('b',rows.at(-1));last.previousElementSibling=other;
  changed([{addedNodes:[other],nextSibling:last}]);assert(!last.classList.cont);
  last.previousElementSibling=rows.at(-1);
  changed([{addedNodes:[],nextSibling:last}]);assert(last.classList.cont);
});
test('read receipts update on data-seen and detach when the dialog closes',()=>{
  const html=read('index.html'),start=html.indexOf('const tick=row=>');
  assert(start>0);
  const observers=[];
  let mark,box;
  const time={querySelector:()=>mark,append:m=>mark=m};
  const row={dataset:{seen:''},querySelector:()=>time,closest:()=>row};
  box={querySelectorAll:()=>[row]};
  const document={getElementById:()=>box,body:{},createElement:()=>({classList:{toggle(){}}})};
  runInNewContext(html.slice(start,html.indexOf('})();',start)),{document,
    MutationObserver:class{constructor(fn){this.fn=fn;observers.push(this)}disconnect(){this.target=null}observe(t){this.target=t}}});
  assert.equal(mark.textContent,'✓');
  row.dataset.seen='1';observers[0].fn([{target:row,addedNodes:[]}]);
  assert.equal(mark.textContent,'✓✓');
  box=null;observers[1].fn();assert.equal(observers[0].target,null);
});
test('flag pauses when offscreen, hidden or reduced motion is enabled',()=>{
  const js=read('flag-wave.js'),start=js.indexOf('let visible=');
  assert(start>0);
  const motion={matches:false,addEventListener:(_,fn)=>motion.change=fn,removeEventListener(){}};
  let intersection,loss,frame=0;
  const frames=new Set(),document={hidden:false,addEventListener:(_,fn)=>document.change=fn,removeEventListener(){}};
  runInNewContext(js.slice(start,js.indexOf('  };\n  if(img.complete)',start)),{
    document,window:{IntersectionObserver:true},matchMedia:()=>motion,draw(){},img:{replaceWith(){}},
    c:{addEventListener:(_,fn)=>loss=fn,replaceWith(){}},
    IntersectionObserver:class{constructor(fn){intersection=fn}observe(){}disconnect(){}},
    requestAnimationFrame(){frames.add(++frame);return frame},cancelAnimationFrame:id=>frames.delete(id)
  });
  const show=value=>intersection([{isIntersecting:value}]);
  assert.equal(frames.size,0);show(true);show(true);assert.equal(frames.size,1);
  show(false);assert.equal(frames.size,0);show(true);
  document.hidden=true;document.change();assert.equal(frames.size,0);
  document.hidden=false;document.change();assert.equal(frames.size,1);
  motion.matches=true;motion.change();assert.equal(frames.size,0);
  motion.matches=false;motion.change();loss();show(true);assert.equal(frames.size,0);
});
test('portrait backgrounds are cached on demand and previews keep their aspect ratio',async()=>{
  const w=worker();
  let work;
  w.events.install({waitUntil:p=>work=p});await work;
  assert(!w.installed.some(r=>r.url.includes('/art/')));
  w.cache.match=async()=>new Response('hit');
  for(const id of ['northern','sunset','aurora','quiet_citadel','night_chart']){
    for(const suffix of ['','-small']){
      const path='art/'+id+suffix+'.webp';
      const img=readFileSync(path);
      assert.equal(img.toString('ascii',12,16),'VP8 ');
      const width=img.readUInt16LE(26),height=img.readUInt16LE(28);
      assert(Math.abs(width/height-9/16)<0.002);
      assert(suffix?width<=360:width>=900 && height>=1600);
      assert.equal(await (await w.get(path+'?v=1')).text(),'hit');
    }
  }
});
