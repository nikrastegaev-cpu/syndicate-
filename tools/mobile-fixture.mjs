/* Generate an isolated mobile fixture from the real shell. No network/database credentials. */
import {readFileSync,mkdirSync,copyFileSync,existsSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {ceremonyAssets} from './ceremony-assets.mjs';
// Speculative preconnect can run before Playwright request routing.
const localOnly=html=>html
 .replace(/<link\s+rel="(?:preconnect|dns-prefetch)"[^>]*>/gi,'')
 .replace(/<head>/i,`<head><meta http-equiv="Content-Security-Policy" content="default-src 'self'; connect-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; worker-src 'none'; object-src 'none'">`);
export function buildFixture(dest){
 const read=p=>readFileSync(p,'utf8'),entry=read('index.html'),app=read('app-4.js');
 const parked=entry.split('<template id="syndicate-paused-application">\n')[1];
 const html=parked ? parked.split('\n</template>')[0] : entry;
 mkdirSync(dest,{recursive:true});
 if(parked)writeFileSync(join(dest,'maintenance.html'),localOnly(entry));
 for(const [,url] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js|png|jpg|webp|woff2)(?:\?[^"]*)?)"/g)){
  const file=url.split('?')[0];if(!existsSync(file)||file.endsWith('.js')&&!/^(news|polls|frame-reveal|chat-tools|chat-v2|rewards|bookmarks|profile-progression|profile-polish|product-tabs|sindikasha|sindikasha-3d|achievement-moments|rank-events|app-8|vendor\/lucide-subset)\.js$/.test(file))continue;
  const target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
 }
 for(const file of ['outpost.webp','flag.png','expedition-reward-scene.js','frame-ceremony-scene.js'])if(existsSync(file))copyFileSync(file,join(dest,file));
 for(const film of ceremonyAssets().flatMap(({poster,mp4,webm})=>[poster,mp4,webm])){
  const target=join(dest,film);mkdirSync(dirname(target),{recursive:true});copyFileSync(film,target);
 }
 const frameSheet=html.match(/href="(frames-v\d+\.css)(?:\?[^"]*)?"/)?.[1];
 if(!frameSheet)throw Error('Missing frame stylesheet');
 for(const [,file] of read(frameSheet).matchAll(/url\("([^"]+\.webp)"\)/g)){
  const target=join(dest,file);mkdirSync(dirname(target),{recursive:true});copyFileSync(file,target);
 }
 for(const id of ['aurora','northern','sunset','quiet_citadel','night_chart'])for(const suffix of ['', '-small']){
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
 const newCatalog=new URLSearchParams(location.search).has('insignia');
 if(newCatalog){
  state.mascot=null;
  Object.assign(state.prices,{sentinel:90,compass:130,phoenix:190,eclipse:220,summit:115,orca:65,mascot_white:600,polar_beacon:145,iron_lattice:205});
  if(new URLSearchParams(location.search).has('owner'))for(const id of Object.keys(state.prices))state.prices[id]=0;
 }
 const wallMode=new URLSearchParams(location.search).has('wallpapers');
 if(wallMode){
  Object.assign(state.prices,{quiet_citadel:125,night_chart:90});
  if(new URLSearchParams(location.search).has('owner'))for(const id of Object.keys(state.prices))state.prices[id]=0;
  Object.assign(state,JSON.parse(sessionStorage.getItem('fixture-wallpapers')||'{}'));
 }
 const seasonMode=new URLSearchParams(location.search).has('season');
 const seasonFixture={starts:'2027-01-04',ends:'2027-02-01',goal:2,participants:1,eligible:true,contributed:false,status:'active',reward:40,claimed:false};
 if(seasonMode)Object.assign(seasonFixture,JSON.parse(sessionStorage.getItem('fixture-season')||'{}'));
 const cycle=new URLSearchParams(location.search).get('route')==='cycle';
 if(cycle)Object.assign(state,{route:0,clues:{},completed:false},JSON.parse(sessionStorage.getItem('fixture-expedition')||'{}'));
 if(location.search.includes('route=ready'))Object.assign(state,{route:0,opened:[1,2,3],role:'medic',claimed:true,completed:false});
 window.fixtureProgress={xp:110,level:2,level_xp:10,level_size:100,missions:1,expeditions:4};
 window.syndicateProfileTrophies=[{id:'spark',name:'Искра',icon:'⚡'},{id:'frost',name:'Ледяной боец',icon:'❄️'}];
 window.fixtureActions=[];window.stickerCtx={code,db:{rpc:(fn,a)=>({abortSignal:async()=>{
 if(fn==='syndicate_claim_season'){
  if(!seasonMode||seasonFixture.status!=='complete'||a.p_season!==seasonFixture.starts)return {error:{message:'locked'}};
  const delta=seasonFixture.claimed?0:seasonFixture.reward;
  seasonFixture.claimed=true;state.balance+=delta;window.fixtureActions.push('season');
  sessionStorage.setItem('fixture-season',JSON.stringify(seasonFixture));
  return {data:{balance:state.balance,delta,season:{...seasonFixture},at_time:'2027-01-05T13:00:00Z'}};
 }
 if(fn==='syndicate_season')return seasonMode?{data:{...seasonFixture}}:{error:{message:'not installed'}};
 if(fn==='player_progress')return a.p_code===code?{data:window.fixtureProgress}:{error:{message:'invite'}};
 if(window.fixtureRewardsRpc)return window.fixtureRewardsRpc(a);
 window.fixtureActions.push(a.p_action);state.delta=0;
 if(a.p_action==='expedition'&&!state.completed){
  state.completed=true;state.balance+=15;state.delta=15;
  if(seasonMode&&!seasonFixture.contributed){
   Object.assign(seasonFixture,{participants:2,contributed:true,status:'complete'});
   sessionStorage.setItem('fixture-season',JSON.stringify(seasonFixture));
  }
 }
 if(a.p_action==='claim'&&!state.claimed){state.claimed=true;state.balance+=state.bonus;state.delta=state.bonus}
 if(cycle&&a.p_action==='mission'){state.role=a.p_value;state.total++;state.roles[a.p_value]=1;state.balance+=10;state.delta=10}
 if(cycle&&a.p_action==='scan'){
  const sector=Number(a.p_value);
  state.opened.push(sector);state.clues[sector]=1;state.feedback='miss';
 }
 if(cycle&&a.p_action==='expedition')state.history=[{reason:'expedition',amount:15,at_time:'2026-12-30T12:00:00Z'}];
 if(cycle)sessionStorage.setItem('fixture-expedition',JSON.stringify(state));
 if(a.p_action==='remove')delete state[a.p_value];
 const kind=a.p_value==='mascot_white'?'mascot':['northern','sunset','aurora','quiet_citadel','night_chart'].includes(a.p_value)?'skin':'badge';
 if(a.p_action==='equip')state[kind]=a.p_value;
 if(a.p_action==='buy'){state.owned.push(a.p_value);state.balance-=state.prices[a.p_value];state[kind]=a.p_value}
 if(wallMode)sessionStorage.setItem('fixture-wallpapers',JSON.stringify({owned:state.owned,skin:state.skin,balance:state.balance}));
 if(newCatalog){if(state.badge)state.marks['Командир']=state.badge;else delete state.marks['Командир']}
 return {data:JSON.parse(JSON.stringify(state))};
 }})}};
 function route(id){$('#pageTitle').textContent=({home:'Союз',roster:'Участники',news:'Новости',adm:'Штаб',chat:'Чат',profile:'Профиль'})[id]||'Союз';document.querySelectorAll('main>section').forEach(e=>e.hidden=e.id!==id);document.body.classList.toggle('chat',id==='chat');document.querySelectorAll('nav [data-t]').forEach(e=>{const active=e.dataset.t===id;e.classList.toggle('on',active);if(active)e.setAttribute('aria-current','page');else e.removeAttribute('aria-current')})}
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
 if(new URLSearchParams(location.search).has('people')){
  const memberRank=(d,nick)=>d.ranks[nick];
  const openMemberProfile=nick=>{window.fixtureMemberOpened=nick};
  const openDm=nick=>window.openFixtureDm(nick);
  const photo=url=>Object.assign(el('img'),{src:url});
  const seenEl=(_nick,_online,offline)=>el('span',offline);
  const rankCell=(_data,row)=>{const cell=el('div');cell.className='roster-cell';cell.append(row);return cell};
  ${get(app,'function renderRoster(','const gameIds=')}
  const showId=(node,id)=>{node.textContent=id?'ID: '+id:''};
  renderRoster({nick:'Командир',people:[{nick:'Север',online:true},{nick:'Командир',online:true},{nick:'Следопыт Северного рубежа',online:false},{nick:'Рубеж',online:false}],ranks:{Север:5,Командир:3,'Следопыт Северного рубежа':3,Рубеж:1},frames:{Север:'legend',Командир:'legend'}});
  $('#profileRank').hidden=false;$('#profileRank').textContent='Ранг · Р3';
  ${get(app,"$('#openFrames').onclick=", '\n')}
 }
 if(new URLSearchParams(location.search).has('editorial')){
  $('#toNews').onclick=()=>route('news');$('#dmTab').onclick=()=>window.openFixtureDm();
  window.addEventListener('DOMContentLoaded',()=>{
   const d={people:[],news:[
    {id:2,important:true,author:'Командир',created_at:'2026-12-30T12:00:00Z',title:'Операция «Северный рубеж»',body:'Сбор разведгрупп начнётся после вечернего доклада.'},
    {id:3,poll:true,created_at:'2026-12-31T16:15:00Z',title:'Какой маршрут выберем?',body:'Голосование определит следующий выход отряда.'},
    {id:1,created_at:'2026-12-29T13:30:00Z',title:'Отчёт дозора',body:'Передовые посты передали сводку.'}
   ]};
   const when=value=>new Date(value).toLocaleString('ru',{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
   const rich=body=>[document.createTextNode(body)];
   const photo=url=>Object.assign(el('img'),{src:url});
   const api=async()=>{};
   const poll={id:3,q:'Какой маршрут выберем?',options:['Через перевал','В обход'],counts:[1,0],my:null};
   ${get(app,"  $('#newsList').replaceChildren(...[...d.news]",'  if(!d.news.length)')}
   window.Polls.sync({rpc:async(_name,args)=>{
    if(args.p_action==='vote'){poll.my=args.p_data.opt;poll.counts[poll.my]++}
    return {data:{polls:[poll],boss:false}};
   }},code);
  });
 }
 const log=document.getElementById('log');
 for(const [id,nick,text] of [['1','Ghost','Всем привет!'],['2','Командир','Сбор в 18:00'],['3','Ghost','Привет, командир']]){
  const row=el('div'),avatar=el('div',nick[0]),who=el('button',nick),col=el('div'),article=el('article');
  row.className='msg';row.dataset.id=id;avatar.className='ava';who.className='who';col.className='col';article.append(el('span',text));col.append(article);row.append(avatar,who,col);
  row.addEventListener('contextmenu',e=>{e.preventDefault();showChatMessageMenu({id,nick,body:text},text,false,false)});log.append(row)
 }
 ${get(app,"  $('.tiles').replaceChildren", '  dot();')}
 $('#hLeaderAvatar').textContent='К';$('#hMe').textContent='Командир';$('.alliance-rank').hidden=false;const staff=new URLSearchParams(location.search).get('staff')==='1';$('.alliance-rank').textContent='Ваш ранг · Р'+(staff?4:3);document.querySelector('nav [data-t="adm"]').hidden=!staff;$('#hMembers').append(el('b','31'),el('span','Участники'));$('#hOnline').append(el('b','8'),el('span','В сети'));$('#hNews').textContent='Новости союза';$('#profileNick').textContent='Командир';$('#gameIdDisplay').textContent='ID: 67890';
 const hqRole=new URLSearchParams(location.search).get('hq');
 if(hqRole){
  const d={nick:'Учебный командир',owner:hqRole==='5',ranks:{'Учебный командир':Number(hqRole)},join:hqRole==='5'?'fixture-only':null};
  const t=value=>value,btn=(title,action)=>{const b=el('button',title);b.type='button';b.onclick=action;return b};
  const say=()=>{},api=async()=>{};
  ${get(app,'function memberRank(','function rankNotice(')}
  ${get(app,"  $('#if').hidden=$('#me').hidden=",'  const people=d.people||[];')}
  ${get(app,'  const hqAccess=d.owner===true', "  $('#nf').dataset.allowed")}
  const sample=$('#common p');if(sample)sample.textContent='Ссылка скрыта в предпросмотре';
  window.fixtureInvites=[];
  $('#if').addEventListener('submit',event=>{event.preventDefault();window.fixtureInvites.push(event.target.elements.nick.value)});
 }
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
 let fixture=localOnly(html).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace('<body>','<body>').replace('<html lang="ru">','<html data-theme="game" lang="ru">').replace('id="syndicate-splash"','style="display:none!important"');
 fixture=fixture.replace('</body>',mock+['news','polls','frame-reveal','chat-tools','chat-v2','rewards','vendor/lucide-subset','bookmarks','profile-polish','profile-progression','sindikasha','achievement-moments','rank-events','app-8','product-tabs'].map(p=>'<script src="'+p+'.js"></script>').join('')+'</body>');
 writeFileSync(join(dest,'fixture.html'),fixture);
 for(const [w,h] of [[320,568],[390,844],[430,932]])for(const page of ['home','chat','profile']){
  writeFileSync(join(dest,page+w+'.html'),'<style>*{margin:0;border:0}</style><iframe src="fixture.html?page='+page+'" width="'+w+'" height="'+h+'"></iframe>')
 }
}
if(process.argv[2])buildFixture(process.argv[2]);
