(()=>{
//rules
const R=c=>c%9,S=c=>c/9|0;
function deal(){const d=[...Array(36).keys()];for(let i=35;i>0;i--){const j=Math.random()*(i+1)|0;[d[i],d[j]]=[d[j],d[i]]}
 const h=[d.splice(0,6),d.splice(0,6)],trump=S(d[0]);
 const low=p=>Math.min(99,...h[p].filter(c=>S(c)===trump).map(R));
 return{d,h,trump,t:[],att:low(1)<low(0)?1:0,win:null}}
const beats=(a,b,tr)=>S(a)===S(b)?R(a)>R(b):S(a)===tr;
function move(g,p,m,c){if(g.win!==null)return;const def=1-g.att,open=g.t.find(x=>x[1]===null),i=g.h[p].indexOf(c);
 if(m==='card'&&i>=0){
  if(p===g.att){const ok=!g.t.length||g.t.flat().some(x=>x!==null&&R(x)===R(c));
   if(!ok||g.t.length>=6||g.t.filter(x=>x[1]===null).length>=g.h[def].length)return;g.t.push([c,null])}
  else{if(!open||!beats(c,open[0],g.trump))return;open[1]=c}
  g.h[p].splice(i,1)}
 else if(m==='take'&&p===def&&open){g.h[def].push(...g.t.flat().filter(x=>x!==null));end(g,false)}
 else if(m==='done'&&p===g.att&&g.t.length&&!open)end(g,true);
 if(!g.d.length&&!g.t.some(x=>x[1]===null)){const a=!g.h[0].length,b=!g.h[1].length;if(a||b)g.win=a&&b?-1:a?0:1}}
function end(g,swap){g.t=[];for(const p of[g.att,1-g.att])while(g.h[p].length<6&&g.d.length)g.h[p].push(g.d.pop());if(swap)g.att=1-g.att}
//ui
const $=(t,p,x,c)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;if(c)e.className=c;p&&p.append(e);return e};
$('style',document.head,`
#gzb,#gz button,#gz a.b,#gz input{font:600 16px Rubik,system-ui;box-sizing:border-box;width:100%;padding:16px;margin:0 0 10px;border-radius:18px;border:1px solid #353d4d;background:#212836;color:#f2f4f8;text-align:center;text-decoration:none;display:block}
#gz{position:fixed;inset:0;z-index:9999;background:#12161d;color:#f2f4f8;overflow:auto;padding:calc(20px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));font:500 15px Rubik,system-ui;display:none}
#gz .w{max-width:440px;margin:auto}#gz h2{font-size:26px;margin:4px 0 20px}#gz p{color:#9aa3b5;margin:8px 0 14px;text-align:center}
#gz a.b.main{background:#f2f4f8;color:#12161d}#gz a.s{display:block;color:#9aa3b5;text-align:center;margin:0 0 26px}
#gz .row{display:flex;flex-wrap:wrap;gap:6px;justify-content:center;min-height:92px;margin:8px 0}
#gz .card{width:54px;height:80px;margin:0;padding:6px;border-radius:9px;border:0;background:#f7f7f4;color:#151a22;font-size:19px;line-height:1.25}
#gz .card.r{color:#c9283e}#gz .pair{display:flex;flex-direction:column}#gz .pair .card+.card{margin:-52px 0 0 14px;box-shadow:0 0 8px #0009}`);
const open=$('button',null,'Игры');open.id='gzb';open.type='button';
const home=document.getElementById('profileHome');home&&(document.getElementById('pf')?.after(open)??home.append(open));
const row=document.getElementById('profileNickRow'),cam=document.getElementById('phBtn');
if(row&&cam){row.prepend(cam);$('style',document.head,`
html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > #phBtn{grid-area:1/1!important;justify-self:end!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > strong{grid-area:1/2!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > #editNick{grid-area:1/3!important;justify-self:start!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > #phBtn,html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > #editNick{position:static!important;transform:none!important;inset:auto!important;display:grid!important;place-items:center!important;align-self:center!important;width:40px!important;height:40px!important;min-width:40px!important;min-height:40px!important;margin:0!important;padding:0!important;border-radius:50%!important;border:1px solid #3d4658!important;background:#29323f!important;color:#f2f4f8!important;box-shadow:none!important;font-size:0!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k,*) body #profile #profileHome #profileNickRow > button svg{width:20px!important;height:20px!important;fill:none!important;stroke:currentColor!important;stroke-width:1.8!important;stroke-linejoin:round}`);
 const pen=document.getElementById('editNick');pen.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1-4L16 5l3 3L8 19z"/></svg>'}
const root=$('div',document.body);root.id='gz';const box=$('div',root,null,'w');
let ch,timer;
const gameDb=()=>window.hubDb||null;
const stop=()=>{clearInterval(timer);if(ch){const client=gameDb();if(client)client.removeChannel(ch);ch=null}};
const screen=t=>{box.textContent='';$('h2',box,t)};
const btn=(t,f,p=box,c)=>{const b=$('button',p,t,c);b.type='button';b.onclick=f;return b};
const link=(t,h,c)=>{const a=$('a',box,t,c);a.href=h;return a};
function menu(){stop();screen('Игры');
 btn('Дурак по сети',lobby);if(!android)btn('Настроить запуск игры',setup);btn('Вернуться в чат',()=>{stop();root.style.display='none'})}
function lobby(){stop();screen('Дурак');btn('Создать стол',host);
 const i=$('input',box);i.placeholder='Код стола';i.inputMode='numeric';i.maxLength=6;
 btn('Сесть за стол',()=>{if(/^\d{6}$/.test(i.value))join(i.value)});btn('Назад',menu)}
function connect(code,on,ready){
 const client=gameDb();
 if(!client){wait('Не удалось подключиться: клиент базы данных не инициализирован. Вернитесь в профиль и откройте игру снова.');return}
 ch=client.channel('durak-'+code).on('broadcast',{event:'d'},e=>on(e.payload)).subscribe(status=>{
  if(status==='SUBSCRIBED'){ready&&ready();return}
  if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED'){
   clearInterval(timer);
   $('p',box,'Нет соединения с игровым сервером ('+status+'). Проверьте сеть и попробуйте войти снова.');
  }
 })
}
const send=p=>ch&&ch.send({type:'broadcast',event:'d',payload:p});
function wait(text){screen('Дурак');$('p',box,text);btn('Выйти из-за стола',lobby)}
function host(){stop();const code=String(100000+Math.random()*900000|0);let g,guest;
 const view=p=>({hand:g.h[p],other:g.h[1-p].length,t:g.t,trump:g.trump,deck:g.d.length,att:g.att===p,win:g.win===null?null:g.win<0?'draw':g.win===p?'you':'other'});
 const update=()=>{send({to:guest,v:view(1)});table(view(0),act,()=>{g=deal();update()})};
 const act=(m,c)=>{move(g,0,m,c);update()};
 wait('Код стола: '+code+'. Оставайтесь на этом экране, пока второй игрок подключается.');
 btn('Скопировать код '+code,async()=>{
  try{await navigator.clipboard.writeText(code);$('p',box,'Код '+code+' скопирован. Отправьте его второму игроку, не закрывая стол.')}
  catch{const field=$('input',box);field.value=code;field.readOnly=true;field.select();$('p',box,'Не удалось скопировать автоматически. Выделите код выше и скопируйте его вручную.')}
 });
 btn('Поделиться кодом',async()=>{
  try{if(navigator.share)await navigator.share({title:'Стол в Дурака',text:'Подключайся к моему столу в Syndicate. Код: '+code});else{await navigator.clipboard.writeText(code);$('p',box,'Код скопирован: '+code)}}
  catch(e){if(e?.name!=='AbortError')$('p',box,'Не удалось открыть отправку. Используйте кнопку копирования.')}
 });
 connect(code,m=>{if(m.join){if(!guest){guest=m.id;g=deal();update()}else if(m.id===guest)send({to:guest,v:view(1)})}
  else if(m.id===guest&&g){move(g,1,m.m,m.c);update()}})}
function join(code){stop();const id=Math.random().toString(36).slice(2);let last;
 const hello=()=>send({join:1,id});
 wait('Подключаюсь к столу '+code+'…');
 connect(code,m=>{if(m.to!==id)return;const s=JSON.stringify(m.v);if(s!==last){last=s;table(m.v,(mv,c)=>send({id,m:mv,c}))}},hello);
 timer=setInterval(hello,3000)}
function card(c,p,f){const s=S(c),b=btn('',f||null,p,'card'+(s%2?' r':''));b.textContent=['6','7','8','9','10','В','Д','К','Т'][R(c)]+' '+'♠♥♣♦'[s]+'\uFE0E';return b}
function table(v,act,again){screen('Дурак');
 $('p',box,`Козырь ${'♠♥♣♦'[v.trump]}\uFE0E   В колоде: ${v.deck}   У соперника: ${v.other}`);
 const t=$('div',box,null,'row');v.t.forEach(([a,d])=>{const x=$('div',t,null,'pair');card(a,x);if(d!==null)card(d,x)});
 const open=v.t.some(x=>x[1]===null);
 $('p',box,v.win?{you:'Вы выиграли',other:'Вы остались в дураках',draw:'Ничья'}[v.win]:v.att?(open?'Соперник отбивается':'Ваш ход'):(open?'Отбивайтесь':'Ход соперника'));
 const h=$('div',box,null,'row');[...v.hand].sort((a,b)=>(S(a)===v.trump)-(S(b)===v.trump)||R(a)-R(b)).forEach(c=>card(c,h,()=>act('card',c)));
 if(!v.win&&v.att&&v.t.length&&!open)btn('Бито',()=>act('done'));
 if(!v.win&&!v.att&&open)btn('Взять',()=>act('take'));
 if(v.win&&again)btn('Сыграть ещё',again);
 btn('Выйти из-за стола',lobby)}
//tiles
const android=/Android/.test(navigator.userAgent);
const RUN=android?'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=com.funplus.ts.global;S.browser_fallback_url='+encodeURIComponent('https://play.google.com/store/apps/details?id=com.funplus.ts.global')+';end':'shortcuts://run-shortcut?name=Tiles';
const ready=()=>{try{return !!localStorage.getItem('gz_ts')}catch{return false}};
$('style',document.head,`#tsb{display:block;box-sizing:border-box;width:100%;margin:0 0 6px;padding:18px;border-radius:20px;background:linear-gradient(135deg,#ffc45c,#f08a24);color:#171006;font:800 18px Rubik,system-ui;text-align:center;text-decoration:none}#tsr{display:block;text-align:center;color:#9aa3b5;font:13px Rubik,system-ui;margin:0 0 14px}`);
const wrap=$('div'),tsb=$('a',wrap,'Запустить Tiles Survive');tsb.id='tsb';tsb.href=RUN;
function setup(){stop();root.style.display='block';screen('Настройка запуска');$('p',box,'Нужна один раз. Добавьте команду, не меняя название Tiles, и вернитесь сюда.');
 link('1. Добавить команду','https://www.icloud.com/shortcuts/e59f4e70539749f9b9dcad53a5286cc5','b').target='_blank';
 link('2. Запустить игру',RUN,'b main').onclick=()=>{try{localStorage.setItem('gz_ts','1')}catch{}root.style.display='none'};
 btn('Закрыть',()=>{root.style.display='none'})}
if(!android)tsb.onclick=e=>{if(!ready()){e.preventDefault();setup()}};
$('style',document.head,`#home #hNews{display:none!important}#home #tsb{margin:12px 0;padding:19px}`);
document.getElementById('hNews')?.before(wrap);
open.onclick=()=>{root.style.display='block';menu()};
})();
