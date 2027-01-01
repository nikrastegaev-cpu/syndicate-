/* Generate an isolated mobile fixture from the real shell. No network/database credentials. */
import {readFileSync,mkdirSync,copyFileSync,existsSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
export function buildFixture(dest){
 const read=p=>readFileSync(p,'utf8'),entry=read('index.html'),app=read('app-4.js');
 const parked=entry.split('<template id="syndicate-paused-application">\n')[1];
 const html=parked ? parked.split('\n</template>')[0] : entry;
 mkdirSync(dest,{recursive:true});
 if(parked)writeFileSync(join(dest,'maintenance.html'),entry);
 for(const [,url] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js|png|jpg|webp|woff2)(?:\?[^"]*)?)"/g)){
  const file=url.split('?')[0];if(!existsSync(file)||file.endsWith('.js')&&!/^(frame-reveal|chat-tools|chat-v2|rewards|bookmarks|profile-progression|profile-polish|product-tabs|sindikasha|sindikasha-3d|achievement-moments|rank-events|app-8|vendor\/lucide-subset)\.js$/.test(file))continue;
  const target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
 }
 for(const file of ['outpost.webp','flag.png','expedition-reward-scene.js','frame-ceremony-scene.js'])if(existsSync(file))copyFileSync(file,join(dest,file));
 const film='assets/ceremony/legend-v2.mp4';
 if(existsSync(film)){
  const target=join(dest,film);mkdirSync(dirname(target),{recursive:true});copyFileSync(film,target);
 }
 const frameSheet=html.match(/href="(frames-v\d+\.css)(?:\?[^"]*)?"/)?.[1];
 if(!frameSheet)throw Error('Missing frame stylesheet');
 for(const [,file] of read(frameSheet).matchAll(/url\("([^"]+\.webp)"\)/g)){
  const target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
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
 window.fixtureForward=[];window.chatCtx={data:()=>({game_id:fixtureUser,nick:'Командир',people:[{nick:'Ghost'},{nick:'Raven'}]}),say:()=>{},list:()=>({conversations:[{nick:'Ghost'},{nick:'Raven'}]}),person:n=>({nick:n}),call:async(body,target)=>{window.fixtureForward.push({body,target});return {}},refresh:()=>{}};
 const state={balance:200,day:'2026-12-30',weekEnd:'03.01',operation:0,owned:['aurora'],skin:'aurora',marks:{Ghost:'fox'},streak:1,claimed:false,bonus:20,total:3,opened:[],hits:[],found:0,history:[],roles:{},prices:{northern:20,sunset:55,aurora:110,fox:35,pilot:75,crown:160}};
 if(location.search.includes('expanded'))Object.assign(state.prices,{sentinel:90,compass:130,phoenix:190,eclipse:220,summit:115,orca:65});
 const cycle=new URLSearchParams(location.search).get('route')==='cycle';
 if(cycle)Object.assign(state,{route:0,clues:{},completed:false},JSON.parse(sessionStorage.getItem('fixture-expedition')||'{}'));
 if(location.search.includes('route=ready'))Object.assign(state,{route:0,opened:[1,2,3],role:'medic',claimed:true,completed:false});
 window.fixtureProgress={xp:110,level:2,level_xp:10,level_size:100,missions:1,expeditions:4};
 window.syndicateProfileTrophies=[{id:'spark',name:'Искра',icon:'⚡'},{id:'frost',name:'Ледяной боец',icon:'❄️'}];
 window.fixtureActions=[];window.stickerCtx={code,db:{rpc:(fn,a)=>({abortSignal:async()=>{
 if(fn==='player_progress')return a.p_code===code?{data:window.fixtureProgress}:{error:{message:'invite'}};
 if(window.fixtureRewardsRpc)return window.fixtureRewardsRpc(a);
 window.fixtureActions.push(a.p_action);state.delta=0;
 if(a.p_action==='expedition'&&!state.completed){state.completed=true;state.balance+=15;state.delta=15}
 if(a.p_action==='claim'&&!state.claimed){state.claimed=true;state.balance+=state.bonus;state.delta=state.bonus}
 if(cycle&&a.p_action==='mission'){state.role=a.p_value;state.total++;state.roles[a.p_value]=1;state.balance+=10;state.delta=10}
 if(cycle&&a.p_action==='scan'){
  const sector=Number(a.p_value);
  state.opened.push(sector);state.clues[sector]=1;state.feedback='miss';
 }
 if(cycle&&a.p_action==='expedition')state.history=[{reason:'expedition',amount:15,at_time:'2026-12-30T12:00:00Z'}];
 if(cycle)sessionStorage.setItem('fixture-expedition',JSON.stringify(state));
 if(a.p_action==='remove')delete state[a.p_value];
 const kind=['northern','sunset','aurora'].includes(a.p_value)?'skin':'badge';
 if(a.p_action==='equip')state[kind]=a.p_value;
 if(a.p_action==='buy'){state.owned.push(a.p_value);state.balance-=state.prices[a.p_value];state[kind]=a.p_value}
 return {data:JSON.parse(JSON.stringify(state))};
 }})}};
 function route(id){$('#pageTitle').textContent=({home:'Союз',roster:'Участники',news:'Новости',adm:'Штаб',chat:'Чат',profile:'Профиль'})[id]||'Союз';document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==id);document.body.classList.toggle('chat',id==='chat');document.querySelectorAll('nav [data-t]').forEach(e=>e.classList.toggle('on',e.dataset.t===id))}
 for(const b of document.querySelectorAll('nav [data-t]'))b.onclick=()=>route(b.dataset.t);
 const seenMap={};
 ${get(app,'function filterRoster(','function renderVs(')}
 $('#rosterSearch').addEventListener('input',()=>filterRoster());
 $('.roster-tools').addEventListener('change',e=>filterRoster(e.target.id==='rosterRank'));
 const say=()=>{},holdBuzz=()=>{},admin=false,openForwardSheet=()=>{},setReply=()=>{};
 ${get(html,'function compactMenu(', '</script>')}
 ${get(app,'const showChatMessageMenu=', '  const log=$(\'#log\')')}
 const testTheme=new URLSearchParams(location.search).get('theme');
 if(['light','dark','game'].includes(testTheme))document.documentElement.dataset.theme=testTheme;
 if(location.search.includes('portrait')){
  $('#ava').className='f-legend';$('#ava').append(el('i','К'));$('#profileNick').textContent='Командир';$('#gameIdDisplay').textContent='ID: 67890';
  for(const [x,y] of [[5,'Серия дней'],[63,'Сообщения'],[5,'Рамки']]){
   const item=el('div');item.append(el('b',x),el('span',y));$('#pmStats').append(item)
  }
  $('#pmNext').hidden=false;$('#pmNext').innerHTML='<span><small>Следующая цель</small><strong>Золотая корона</strong><b>63 / 100</b></span><progress max="100" value="63"></progress>';
  $('#pmAch').textContent='3 / 30';$('#pmFrames').textContent='5 / 15';
 }
 const log=document.getElementById('log');
 for(const [id,nick,text] of [['1','Ghost','Всем привет!'],['2','Командир','Сбор в 18:00'],['3','Ghost','Привет, командир']]){
  const row=el('div'),avatar=el('div',nick[0]),who=el('button',nick),col=el('div'),article=el('article');
  row.className='msg';row.dataset.id=id;avatar.className='ava';who.className='who';col.className='col';article.append(el('span',text));col.append(article);row.append(avatar,who,col);
  row.addEventListener('contextmenu',e=>{e.preventDefault();showChatMessageMenu({id,nick,body:text},text,false,false)});log.append(row)
 }
 ${get(app,"  $('.tiles').replaceChildren", '  dot();')}
 $('#hLeaderAvatar').textContent='К';$('#hMe').textContent='Командир';$('#hMembers').textContent='31 Участники';$('#hOnline').textContent='8 В сети';$('#hNews').textContent='Новости союза';$('#profileNick').textContent='Командир';$('#gameIdDisplay').textContent='ID: 67890';
 window.openFixtureDm=(target='Ghost')=>{
  document.getElementById('dm')?.remove();route('chat');
  const panel=el('div');panel.id='dm';
  const navigation=el('div');navigation.className='dm-head dm-navigation';navigation.append(el('button','← Назад'));
  const head=el('div');head.className='dm-head';const avatar=el('div',target[0]);avatar.className='dm-peer-avatar';head.append(avatar,el('h3',target));
  const wallpaper=el('button','◉');wallpaper.type='button';wallpaper.className='dm-wallpaper-button';wallpaper.setAttribute('aria-label','Обои чата');head.append(wallpaper);
  const stage=el('div');stage.className='dm-wall-stage';stage.style.cssText='display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden';const log=el('div');log.id='dmLog';stage.append(log);
  for(let n=0;n<16;n++){const row=el('div'),col=el('div'),a=el('article'),span=el('span'),mine=n%2===0;
   row.className='msg'+(mine?' me':'');row.dataset.id=String(100+n);col.className='col';if(mine)a.className='me';
   const text=target==='Ghost'?(n===3?'Сбор в 18:00 у штаба':n===8?'Сбор назначен на завтра':'Сообщение '+(n+1)):'Другая переписка '+(n+1);
   row._dmSearch={author:mine?'Командир':target,mine,date:'2026-12-'+(n<7?'29':'30')+'T12:00:00',text};
   span.textContent=text;const footer=el('div');footer.className='msg-footer';footer.append(el('time','12:00'));a.append(span,footer);col.append(a);row.append(col);log.append(row)
  }
  const form=el('form'),clip=el('label','📎'),file=el('input'),input=el('input'),send=el('button','➤');file.type='file';clip.append(file);input.type='text';input.placeholder='Сообщение…';send.type='submit';send.className='main';form.append(clip,input,send);
  panel.append(navigation,head,stage,form);document.body.append(panel);window.addChatSearch(log,head);log.scrollTop=log.scrollHeight
 };
 route(new URLSearchParams(location.search).get('page')||'home');
 </script>`;
 let fixture=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('<body>','<body>').replace('<html lang="ru">','<html data-theme="game" lang="ru">').replace('id="syndicate-splash"','style="display:none!important"');
 fixture=fixture.replace('</body>',mock+['frame-reveal','chat-tools','chat-v2','rewards','vendor/lucide-subset','bookmarks','profile-polish','profile-progression','sindikasha','achievement-moments','rank-events','app-8','product-tabs'].map(p=>'<script src="'+p+'.js"></script>').join('')+'</body>');
 writeFileSync(join(dest,'fixture.html'),fixture);
 for(const [w,h] of [[320,568],[390,844],[430,932]])for(const page of ['home','chat','profile']){
  writeFileSync(join(dest,page+w+'.html'),'<style>*{margin:0;border:0}</style><iframe src="fixture.html?page='+page+'" width="'+w+'" height="'+h+'"></iframe>')
 }
}
if(process.argv[2])buildFixture(process.argv[2]);
