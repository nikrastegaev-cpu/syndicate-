/* Generate an isolated mobile fixture from the real shell. No network/database credentials. */
import {readFileSync,mkdirSync,copyFileSync,existsSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
export function buildFixture(dest){
 const read=p=>readFileSync(p,'utf8'),html=read('index.html'),app=read('app-4.js');
 mkdirSync(dest,{recursive:true});
 for(const [,url] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js|png|jpg|webp|woff2)(?:\?[^"]*)?)"/g)){
  const file=url.split('?')[0];if(!existsSync(file)||file.endsWith('.js')&&!/^(frame-reveal|chat-tools|chat-v2|rewards|bookmarks|profile-polish|sindikasha|sindikasha-3d|achievement-moments|rank-events|app-8|vendor\/lucide-subset)\.js$/.test(file))continue;
  const target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
 }
 for(const file of ['outpost.webp','flag.png'])if(existsSync(file))copyFileSync(file,join(dest,file));
 for(const id of ['spark','gold','legend','aurora','titan','test']){
  const file='assets/frame-art/'+id+'-v6.webp';
  if(existsSync(file)){mkdirSync(join(dest,'assets/frame-art'),{recursive:true});copyFileSync(file,join(dest,file))}
 }
 for(const id of ['aurora','northern','sunset'])for(const suffix of ['', '-small']){
  const file='art/'+id+suffix+'.webp',target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
 }
 const get=(source,start,end)=>source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)));
 const mock=`<script>
 const code='fixture', $=s=>document.querySelector(s),t=x=>x,tx=x=>x,el=(tag,txt='')=>{let e=document.createElement(tag);e.textContent=txt;return e};
 localStorage.setItem('lang','ru');
 if(location.search.includes('reveal'))addEventListener('load',()=>{
  const id=new URLSearchParams(location.search).get('reveal');
  FrameReveal.preview(id,'Легенда союза','500 сообщений в чате')
 });
 let fixtureUser=new URLSearchParams(location.search).get('user')||'67890';localStorage.setItem('code','fixture');
 window.chatCtx={data:()=>({game_id:fixtureUser}),say:()=>{}};
 const state={balance:200,day:'2026-12-30',weekEnd:'03.01',operation:0,owned:['aurora'],skin:'aurora',marks:{Ghost:'fox'},streak:1,claimed:false,bonus:20,total:3,opened:[],hits:[],found:0,history:[],roles:{},prices:{northern:20,sunset:55,aurora:110,fox:35,pilot:75,crown:160}};
 window.fixtureActions=[];window.stickerCtx={code,db:{rpc:(_,a)=>({abortSignal:async()=>{
 window.fixtureActions.push(a.p_action);state.delta=0;
 if(a.p_action==='claim'&&!state.claimed){state.claimed=true;state.balance+=state.bonus;state.delta=state.bonus}
 if(a.p_action==='remove')delete state[a.p_value];
 if(a.p_action==='equip')state.skin=a.p_value;
 if(a.p_action==='buy'){state.owned.push(a.p_value);state.balance-=state.prices[a.p_value];state.skin=a.p_value}
 return {data:JSON.parse(JSON.stringify(state))};
 }})}};
 function route(id){document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==id);document.body.classList.toggle('chat',id==='chat');document.querySelectorAll('nav [data-t]').forEach(e=>e.classList.toggle('on',e.dataset.t===id))}
 for(const b of document.querySelectorAll('nav [data-t]'))b.onclick=()=>route(b.dataset.t);
 const say=()=>{},holdBuzz=()=>{},admin=false,openForwardSheet=()=>{},setReply=()=>{};
 ${get(html,'function compactMenu(', '</script>')}
 ${get(app,'const showChatMessageMenu=', '  const log=$(\'#log\')')}
 const log=document.getElementById('log');
 for(const [id,nick,text] of [['1','Ghost','Всем привет!'],['2','Командир','Сбор в 18:00'],['3','Ghost','Привет, командир']]){
  const row=el('div'),avatar=el('div',nick[0]),who=el('button',nick),col=el('div'),article=el('article');
  row.className='msg';row.dataset.id=id;avatar.className='ava';who.className='who';col.className='col';article.append(el('span',text));col.append(article);row.append(avatar,who,col);
  row.addEventListener('contextmenu',e=>{e.preventDefault();showChatMessageMenu({id,nick,body:text},text,false,false)});log.append(row)
 }
 ${get(app,"  $('.tiles').replaceChildren", '  dot();')}
 $('#hLeaderAvatar').textContent='К';$('#hMe').textContent='Командир';$('#hMembers').textContent='31 Участники';$('#hOnline').textContent='8 В сети';$('#hNews').textContent='Новости союза';$('#profileNick').textContent='Командир';$('#gameIdDisplay').textContent='ID: 67890';
 route(new URLSearchParams(location.search).get('page')||'home');
 </script>`;
 let fixture=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('<body>','<body>').replace('<html lang="ru">','<html data-theme="game" lang="ru">').replace('id="syndicate-splash"','style="display:none!important"');
 fixture=fixture.replace('</body>',mock+['frame-reveal','chat-tools','chat-v2','rewards','vendor/lucide-subset','bookmarks','profile-polish','sindikasha','achievement-moments','rank-events','app-8'].map(p=>'<script src="'+p+'.js"></script>').join('')+'</body>');
 writeFileSync(join(dest,'fixture.html'),fixture);
 for(const [w,h] of [[320,568],[390,844],[430,932]])for(const page of ['home','chat','profile']){
  writeFileSync(join(dest,page+w+'.html'),'<style>*{margin:0;border:0}</style><iframe src="fixture.html?page='+page+'" width="'+w+'" height="'+h+'"></iframe>')
 }
}
if(process.argv[2])buildFixture(process.argv[2]);
