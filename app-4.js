
// ВСТАВЬТЕ СЮДА СВОИ ДАННЫЕ ИЗ SUPABASE
const URL_DB="https://brtrtmszenajmdxzthgn.supabase.co";
const KEY="sb_publishable_H4V6qd6vsuNrx36UaeeNuQ_3-Qgg6ZB"; // только anon / publishable, НЕ service_role

const RELAY_DB="https://syndicate-relay.onrender.com";
const nativeFetch=window.fetch.bind(window);
/* Российский шлюз (Yandex API Gateway): только регистрация и вход */
const YANDEX_DB="https://d5dvkm2te6cir4vkk9tj.pzzsjmlr.apigw.yandexcloud.net";
const AUTH_RPC=/^\/rest\/v1\/rpc\/(join_camp|set_camp_password|login_camp)$/;
let yandexCheck=null;
/* проверяем шлюз безвредным запросом (пустой вход), чтобы не слать регистрацию туда, где он не отвечает */
function probeYandex(){
  if(yandexCheck)return yandexCheck;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),4000);
  yandexCheck=nativeFetch(YANDEX_DB+'/rest/v1/rpc/login_camp',{method:'POST',headers:{apikey:KEY,authorization:'Bearer '+KEY,'content-type':'application/json','content-profile':'public','x-client-info':'probe'},body:'{"p_game_id":"","p_password":""}',cache:'no-store',signal:controller.signal})
    .then(r=>r.ok,()=>false)
    .then(ok=>{clearTimeout(timeout);if(!ok)yandexCheck=null;return ok});
  return yandexCheck;
}
/* Два маршрута: прямой и резервный. Если один не отвечает, переходим на другой */
let route='',probeAt=0,probing=null;
try{const saved=localStorage.getItem('syndicate-route');if(saved==='direct'||saved==='relay')route=saved}catch(_){}
const setRoute=r=>{route=r;try{localStorage.setItem('syndicate-route',r)}catch(_){}};
const otherRoute=r=>r==='direct'?'relay':'direct';
function probeDirect(){
  if(probing)return probing;
  probeAt=Date.now();
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),2500);
  probing=nativeFetch(URL_DB+'/auth/v1/health',{headers:{apikey:KEY},cache:'no-store',signal:controller.signal})
    .then(r=>r.ok,()=>false)
    .then(ok=>{clearTimeout(timeout);probing=null;if(ok)setRoute('direct');else if(!route)setRoute('relay');return ok});
  return probing;
}
/* запросы, которые только читают: их можно без риска повторить на другом сервере */
function isRead(method,path,body){
  if(method==='GET'||method==='HEAD')return true;
  let b={};try{b=JSON.parse(body)||{}}catch(_){}
  if(path==='/functions/v1/push')return b.action==='upload';
  const fn=path.split('/rest/v1/rpc/')[1];
  return (fn==='api'&&(b.p_action==='load'||b.p_action==='img'))||((fn==='profile_api'||fn==='syndicate_rewards')&&b.p_action==='load')||
    (fn==='sticker_api'&&(b.p_action==='packs'||b.p_action==='items'))||(fn==='dm'&&b.p_body==null)||
    fn==='dm_reaction_list'||fn==='presence_seen'||(fn==='sticker_edit'&&b.p_action==='list')||(fn==='vs_bot_avatar'&&!b.p_img)||(fn==='dm_group_avatar'&&!b.p_img);
}
async function sendVia(via,target,init,limit){
  const base=via==='relay'?RELAY_DB:via==='yandex'?YANDEX_DB:'';
  const url=base?new URL(target.pathname+target.search,base).href:target.href;
  if(!limit)return nativeFetch(url,init);
  const controller=new AbortController(),outer=init&&init.signal,stop=()=>controller.abort();
  if(outer){if(outer.aborted)stop();else outer.addEventListener('abort',stop,{once:true})}
  const timeout=setTimeout(stop,limit);
  try{return await nativeFetch(url,{...init,signal:controller.signal})}
  finally{clearTimeout(timeout);outer?.removeEventListener('abort',stop)}
}
async function syndicateFetch(input,init){
  let target;
  try{target=new URL(input instanceof Request?input.url:String(input),location.href)}catch(_){return nativeFetch(input,init)}
  if(target.origin!==URL_DB||input instanceof Request)return nativeFetch(input,init);
  if(AUTH_RPC.test(target.pathname)&&await probeYandex()){
    try{const response=await sendVia('yandex',target,init,30000);if(response.status>=502)yandexCheck=null;return response}
    catch(error){yandexCheck=null;throw error}
  }
  if(!route)await probeDirect();
  else if(route==='relay'&&Date.now()-probeAt>30000)probeDirect(); // в фоне, запрос не ждёт
  const method=String((init&&init.method)||'GET').toUpperCase();
  const isPush=target.pathname==='/functions/v1/push';
  let pushAction='';
  if(isPush){try{pushAction=JSON.parse(init&&init.body||'{}').action||''}catch(_){}}
  // Получение VAPID-ключа и сохранение подписки безопасно повторять:
  // сначала обращаемся напрямую к Supabase, чтобы холодный Render relay
  // не блокировал открытие настроек уведомлений.
  const safePush=isPush&&['key','sub','unsub'].includes(pushAction);
  const read=isRead(method,target.pathname,init&&init.body);
  const file=target.pathname.startsWith('/storage/'); // большие файлы по времени не обрываем
  // Отправку уведомлений оставляем через relay, чтобы не повторить побочный эффект.
  const first=isPush?(safePush?'direct':'relay'):(!read&&(target.pathname==='/rest/v1/rpc/dm'||file))?'relay':route;
  const attempt=via=>sendVia(via,target,init,safePush&&via==='direct'?8000:file?0:read?(via==='relay'?25000:8000):30000);
  const down=r=>r.status>=502&&r.status<=524;
  const fail=via=>{if(navigator.onLine!==false&&!isPush)setRoute(otherRoute(via))};
  if(read&&!file&&!isPush)return raceRoutes(first,attempt,down,init&&init.signal);
  try{
    const response=await attempt(first);
    if(!down(response))return response;
    if(safePush)return attempt('relay');
    fail(first);
    if(!read)return response;
  }catch(error){
    if(safePush)return attempt('relay');
    if((init&&init.signal&&init.signal.aborted)||navigator.onLine===false)throw error;
    fail(first);
    if(!read)throw error;
  }
  const response=await attempt(otherRoute(first));
  if(!isPush&&!down(response))setRoute(otherRoute(first));
  return response;
}
/* чтение: если основной сервер молчит 2,5 с, параллельно спрашиваем резервный и берём первый ответ */
function raceRoutes(first,attempt,down,signal){return new Promise((ok,no)=>{
  let started=1,failed=0,done=false,bad,timer;
  const end=()=>{done=true;clearTimeout(timer)};
  const backup=()=>{if(done||started>1||(signal&&signal.aborted))return;started=2;run(otherRoute(first))};
  const miss=e=>{failed++;backup();if(failed>=started){end();bad?ok(bad):no(e)}};
  const run=via=>attempt(via).then(res=>{if(done)return;if(down(res)){bad=res;return miss()}end();setRoute(via);ok(res)},e=>{if(!done)miss(e)});
  timer=setTimeout(backup,2500);run(first);
})}
/* картинки, голосовые и видео: не открылись с одного сервера — пробуем другой */
const otherStorage=src=>{for(const[a,b]of[[RELAY_DB,URL_DB],[URL_DB,RELAY_DB]])if(src.startsWith(a+'/storage/'))return b+src.slice(a.length);return''};
document.addEventListener('error',e=>{const m=e.target;if(!m||!/^(IMG|AUDIO|VIDEO)$/.test(m.tagName)||m.dataset.retried)return;
  const next=otherStorage(m.getAttribute('src')||'');if(!next)return;m.dataset.retried='1';m.src=next;if(m.load)m.load()},true);
window.addEventListener('online',()=>{probeAt=0});
const CLIENT_OPTIONS={global:{fetch:syndicateFetch}};

const $=s=>document.querySelector(s);
const el=(t,x)=>{const e=document.createElement(t);if(x!=null)e.textContent=x;return e};
let statusMessageTimer=0,statusMessageToken=0;
const say=t=>{
  const status=$('#status');if(!status)return;
  clearTimeout(statusMessageTimer);
  const token=++statusMessageToken;
  status.textContent=t||'';
  if(t)statusMessageTimer=setTimeout(()=>{
    if(token===statusMessageToken&&status.textContent===t)status.textContent='';
  },5000);
};
try{localStorage.removeItem('syndicate-server-mode')}catch(_){}
let frameUnlockToastTimer=0;
function showFrameUnlockToast(name,goal,icon,extra=0){
  let style=document.getElementById('frameUnlockToastStyle');
  if(!style){
    style=el('style');
    style.id='frameUnlockToastStyle';
    style.textContent=`
      #frameUnlockToast{position:fixed;z-index:9999;left:50%;bottom:calc(82px + env(safe-area-inset-bottom,0px));transform:translate(-50%,18px);width:min(420px,calc(100vw - 28px));display:flex;align-items:center;gap:13px;padding:14px 14px 16px;border:1px solid rgba(255,215,120,.72);border-radius:19px;background:linear-gradient(125deg,#142b4b 0%,#1d4772 58%,#263c61 100%);color:#fff;box-shadow:0 14px 38px rgba(0,0,0,.38),inset 0 1px rgba(255,255,255,.13);opacity:0;pointer-events:none;overflow:hidden;transition:opacity .22s ease,transform .22s ease}
      #frameUnlockToast.show{opacity:1;transform:translate(-50%,0);pointer-events:auto}
      #frameUnlockToast .fut-icon{width:54px;height:54px;flex:0 0 54px;display:grid;place-items:center;border-radius:16px;background:linear-gradient(145deg,#ffe9a7,#d99b37);color:#3d2a0a;font-size:29px;box-shadow:inset 0 1px 3px #fff8,0 4px 12px #071a33}
      #frameUnlockToast .fut-copy{min-width:0;flex:1}
      #frameUnlockToast .fut-kicker{font-size:10px;font-weight:900;letter-spacing:1.45px;color:#ffd77c;margin-bottom:3px}
      #frameUnlockToast .fut-name{font-size:16px;font-weight:900;line-height:1.2;color:#fff}
      #frameUnlockToast .fut-goal{font-size:11px;line-height:1.3;color:#d4e5f7;margin-top:4px}
      #frameUnlockToast .fut-extra{font-size:10px;color:#ffe2a0;margin-top:3px}
      #frameUnlockToast .fut-close{align-self:flex-start;border:0;background:transparent;color:#d8e8f7;padding:0 2px;font-size:20px;line-height:1}
      #frameUnlockToast .fut-progress{position:absolute;left:0;bottom:0;height:3px;width:100%;background:linear-gradient(90deg,#ffe39a,#d99b37);transform-origin:left;animation:futLife 6.5s linear forwards}
      @keyframes futLife{to{transform:scaleX(0)}}
      @media(prefers-reduced-motion:reduce){#frameUnlockToast,#frameUnlockToast .fut-progress{animation:none;transition:none}}
    `;
    document.head.append(style);
  }
  let toast=document.getElementById('frameUnlockToast');
  if(!toast){toast=el('div');toast.id='frameUnlockToast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);}
  clearTimeout(frameUnlockToastTimer);
  const badge=el('div',icon||'🏆');badge.className='fut-icon';
  const copy=el('div');copy.className='fut-copy';
  const kicker=el('div','НАГРАДА ОТКРЫТА');kicker.className='fut-kicker';
  const title=el('div',name);title.className='fut-name';
  const detail=el('div',goal);detail.className='fut-goal';
  copy.append(kicker,title,detail);
  if(extra){const more=el('div','И ещё открыто рамок: '+extra);more.className='fut-extra';copy.append(more);}
  const close=el('button','×');close.type='button';close.className='fut-close';close.setAttribute('aria-label','Закрыть уведомление');close.onclick=()=>{toast.classList.remove('show');clearTimeout(frameUnlockToastTimer);};
  const progress=el('div');progress.className='fut-progress';
  toast.replaceChildren(badge,copy,close,progress);
  requestAnimationFrame(()=>toast.classList.add('show'));
  frameUnlockToastTimer=setTimeout(()=>toast.classList.remove('show'),6500);
}
const setPageTitle=title=>{const h=$('#pageTitle');if(h)h.textContent=title||'Союз'};
$('.map').append(...Array.from({length:9},()=>el('i')));
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  $('#faq').hidden=true;
  setPageTitle(({home:'Союз',roster:'Участники',news:$('#vsTab')?.classList.contains('on')?'VS':'Новости',chat:'Чат',adm:'Штаб',profile:'Профиль'})[b.dataset.t]||'Союз');
  // A tab switch must never be blocked by media cleanup or a private-chat refresh.
  try{if(typeof dmVoiceCleanup==='function')dmVoiceCleanup()}catch(e){}
  try{$('#dm')?.remove()}catch(e){}
  try{dmContactsOpen=false;dmWith=null;dmSeen=''}catch(e){}
  document.querySelectorAll('nav button').forEach(x=>{
    x.classList.toggle('on',x===b);
    if(x===b){x.setAttribute('aria-current','page');delete x.dataset.n}else x.removeAttribute('aria-current');
    if(x===b&&b.dataset.t==='news')try{seeNews()}catch(e){}
    document.body.classList.toggle('chat',b.dataset.t==='chat');
    const section=$('#'+x.dataset.t);
    if(section)section.hidden=x!==b;
    if(b.dataset.t==='profile'){$('#profileHome').hidden=false;$('#settingsPage').hidden=true;$('#framesPage').hidden=true;}
  });
  const log=$('#log');if(log)log.scrollTop=1e9;
  if(b.dataset.t==='chat')try{chatN=0;paintDm()}catch(e){}
});
$('#faqBack').onclick=()=>document.querySelector('nav [data-t=home]').click();
$('#openFrames').onclick=()=>{$('#profileHome').hidden=true;$('#settingsPage').hidden=true;$('#framesPage').hidden=false;};
$('#settingsOpen').onclick=()=>{$('#profileHome').hidden=true;$('#framesPage').hidden=true;$('#settingsPage').hidden=false;};
$('#settingsBack').onclick=()=>{$('#settingsPage').hidden=true;$('#profileHome').hidden=false;};
$('#framesBack').onclick=()=>{$('#framesPage').hidden=true;$('#profileHome').hidden=false;$('#settingsPage').hidden=true;};
const when=t=>new Date(t).toLocaleString(lang,{day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
const newsSubtab=tab=>{for(const id of ['newsTab','vsTab'])$('#'+id).classList.toggle('on',id===tab);setPageTitle(tab==='vsTab'?'VS':'Новости');$('#newsList').hidden=tab!=='newsTab';$('#vsPanel').hidden=tab!=='vsTab';$('#nf').hidden=tab!=='newsTab'||$('#nf').dataset.allowed!=='1'};$('#newsTab').onclick=()=>newsSubtab('newsTab');$('#vsTab').onclick=()=>newsSubtab('vsTab');


let ac,sound=localStorage.getItem('sound')!=='off';
const label=()=>$('#snd').textContent=t(sound?'🔔 Звук включён':'🔕 Звук выключен');
const unlock=()=>{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume()};
['pointerdown','touchend','click','keydown'].forEach(e=>addEventListener(e,unlock));
const beep=(...notes)=>{if(!sound||!ac)return;ac.resume();notes.forEach((f,i)=>{const o=ac.createOscillator(),g=ac.createGain(),t=ac.currentTime+i*.13;o.frequency.value=f;g.gain.setValueAtTime(.18,t);g.gain.exponentialRampToValueAtTime(.001,t+.25);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.26)});navigator.vibrate&&navigator.vibrate(80)};
$('#snd').onclick=()=>{sound=!sound;localStorage.setItem('sound',sound?'on':'off');label();unlock();beep(660,990)};
let last,missed=0,chatN=0,paintDm=()=>{};
const mentionsMe=(m,nick)=>{const tags=Array.from(String(m.body||'').matchAll(/@([\p{L}\p{N}_-]{1,24})/gu),x=>x[1].toLocaleLowerCase());return tags.includes(String(nick||'').toLocaleLowerCase())||tags.includes('все')||tags.includes('all')};
function notify(d){
  if(!Array.isArray(d.events))d={...d,events:[]};
  const top=a=>Math.max(0,...a.map(x=>x.id)),now={chat:top(d.chat),news:top(d.news),events:top(d.events)};
  if(last){
    for(const[k,tune]of[['chat',[880]],['news',[523,784]],['events',[659,880]]]){
      const fresh=d[k].filter(x=>x.id>last[k]&&!(k==='chat'&&(x.nick===d.nick||(!mentionsMe(x,d.nick)&&x.nick!=='🏆 СИСТЕМА'))));
      if(!fresh.length)continue;
      beep(...tune);
      const badgeTab=k==='events'?'news':k,b=document.querySelector('[data-t='+badgeTab+']');
      if(b&&(!b.classList.contains('on')||document.hidden)){const n=(parseInt(b.dataset.n)||0)+fresh.length;b.dataset.n=n>99?'99+':n}
      if(document.hidden)document.title='('+(missed+=fresh.length)+') 1st Syndicate';
    }
    for(const k in now)now[k]=Math.max(now[k],last[k]);
  }
  last=now;
}
const protectDm=()=>{$('#dm')?.classList.add('dm-protected')};
const revealDm=()=>{if(!document.hidden)$('#dm')?.classList.remove('dm-protected')};
// Не скрываем личку на window.blur: на iOS это событие может срабатывать при открытии клавиатуры.
window.addEventListener('pagehide',protectDm);
document.addEventListener('visibilitychange',()=>{if(document.hidden)protectDm();else{revealDm();missed=0;document.title='1st Syndicate'}});
let installPrompt=null;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e});
/* подсказка зависит от браузера: не везде есть системное окно установки, а на iPhone его нет вовсе */
const installHelp=()=>{
  const ua=navigator.userAgent;
  const ios=/iPhone|iPad|iPod/.test(ua)||(/Macintosh/.test(ua)&&navigator.maxTouchPoints>1); // iPad представляется как Mac
  const yandex=/YaBrowser|YaApp|YandexSearch/i.test(ua);
  const inApp=/Instagram|FBAN|FBAV|VKAndroidApp|VKClient|Telegram|\bLine\/|; wv\)/i.test(ua)||(ios&&!/Safari\//.test(ua));
  if(inApp)return{inApp:true,text:'Вы открыли сайт внутри другого приложения, отсюда его добавить нельзя.\n\nОткройте ссылку в '+(ios?'Safari':'Chrome или Яндекс Браузере')+' и нажмите эту кнопку ещё раз.'};
  if(yandex)return{text:ios
    ?'Яндекс Браузер:\n1. Нажмите «⋯» в нижнем меню.\n2. Выберите «Добавить ярлык на телефон».\n3. Нажмите «Добавить на экран „Домой“», затем «Добавить».\n\nЕсли такого пункта нет, откройте сайт в Safari.'
    :'Яндекс Браузер:\n1. Откройте меню «⋮».\n2. Выберите «Добавить ярлык» (или «Добавить на главный экран»).\n3. Подтвердите добавление.'};
  if(ios){
    const safari=!/CriOS|FxiOS|EdgiOS|OPiOS|OPT\//.test(ua);
    return{text:'Чтобы добавить Syndicate на экран домой:\n1. Нажмите «Поделиться»'+(safari?' в Safari.':' в браузере.')+'\n2. Выберите «На экран „Домой“».\n3. Нажмите «Добавить».'+(safari?'':'\n\nЕсли такого пункта нет, откройте сайт в Safari.')+'\n\nПри первом запуске с ярлыка может понадобиться снова войти.'};
  }
  if(/SamsungBrowser/i.test(ua))return{text:'Откройте меню «≡», выберите «Добавить страницу на», затем «Главный экран».'};
  if(/Firefox/i.test(ua))return{text:'Откройте меню «⋮» и выберите «Установить» или «Добавить на главный экран».'};
  return{text:'Откройте меню браузера «⋮» и выберите «Установить приложение» или «Добавить на главный экран».'};
};
window.addEventListener('appinstalled',()=>{installPrompt=null});
$('#installApp').onclick=async()=>{
  if(window.matchMedia('(display-mode: standalone)').matches||navigator.standalone){say('Приложение уже добавлено на экран домой.');return}
  if(installPrompt){
    const prompt=installPrompt;installPrompt=null;
    try{
      await prompt.prompt();
      const choice=await prompt.userChoice;
      if(choice?.outcome==='accepted')say('Приложение добавлено на экран домой.');
      return;
    }catch(_){}
  }
  const help=installHelp();
  if(!help.inApp){alert(help.text);return}
  if(!confirm(help.text+'\n\nСкопировать ссылку?'))return;
  const link=location.origin+location.pathname;
  try{await navigator.clipboard.writeText(link);say('Ссылка скопирована.')}catch(_){prompt('Скопируйте ссылку:',link)}
};
const left=at=>{let m=Math.ceil((new Date(at)-Date.now())/6e4);if(m<=0)return t('Началось!');const d=Math.floor(m/1440),h=Math.floor(m%1440/60);return t('Через')+' '+(d?d+' '+t('д')+' ':'')+(h?h+' '+t('ч')+' ':'')+m%60+' '+t('мин')};
setInterval(()=>document.querySelectorAll('.left').forEach(e=>e.textContent=left(e.dataset.at)),10000);
const X={"🏆 Секретные рамки":["🏆 Geheime Rahmen","🏆 Тайни рамки","🏆 إطارات سرية"],"Открыта новая рамка!":["Neuer Rahmen freigeschaltet!","Отключена е нова рамка!","تم فتح إطار جديد!"],"Объявления":["Ankündigungen","Обявления","الإعلانات"],"Союз":["Allianz","Съюз","التحالف"],"Профиль": ["Profil", "Профил", "الملف الشخصي"], "Фото профиля": ["Profilfoto", "Профилна снимка", "صورة الملف"], "Сохранить": ["Speichern", "Запази", "حفظ"], "Включить уведомления": ["Mitteilungen aktivieren", "Включи известията", "تفعيل الإشعارات"], "Уведомления включены.": ["Mitteilungen sind aktiv.", "Известията са включени.", "الإشعارات مفعّلة."], "Уведомления запрещены в настройках телефона.": ["Mitteilungen sind in den Telefoneinstellungen blockiert.", "Известията са забранени в настройките на телефона.", "الإشعارات محظورة في إعدادات الهاتف."], "Чтобы получать уведомления, добавьте сайт на экран «Домой» и откройте оттуда.": ["Für Mitteilungen die Seite zum Home-Bildschirm hinzufügen und von dort öffnen.", "За известия добавете сайта на началния екран и го отворете оттам.", "لتلقي الإشعارات أضف الموقع إلى الشاشة الرئيسية وافتحه من هناك."], "Войти в лагерь": ["Lager beitreten", "Влез в лагера", "انضم إلى المعسكر"], "Вход в Syndicate": ["Bei Syndicate anmelden", "Вход в Syndicate", "تسجيل الدخول إلى Syndicate"], "Пароль": ["Passwort", "Парола", "كلمة المرور"], "Войти": ["Anmelden", "Вход", "دخول"], "Есть приглашение? Вставьте ссылку ниже.": ["Hast du eine Einladung? Füge den Link unten ein.", "Имате покана? Поставете връзката по-долу.", "لديك دعوة؟ الصق الرابط أدناه."], "Неверный ник или пароль.": ["Falscher Nickname oder Passwort.", "Грешен ник или парола.", "اسم المستخدم أو كلمة المرور غير صحيحة."], "Слишком много попыток. Попробуйте через 15 минут.": ["Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.", "Твърде много опити. Опитайте след 15 минути.", "محاولات كثيرة. حاول بعد 15 دقيقة."], "Новый пароль (минимум 8 символов)": ["Neues Passwort (mindestens 8 Zeichen)", "Нова парола (поне 8 символа)", "كلمة مرور جديدة (8 أحرف على الأقل)"], "Пароль для входа с других устройств": ["Passwort für die Anmeldung auf anderen Geräten", "Парола за вход от други устройства", "كلمة المرور لتسجيل الدخول من أجهزة أخرى"], "Сохранить пароль": ["Passwort speichern", "Запази паролата", "حفظ كلمة المرور"], "Пароль сохранён. Теперь можно входить с других устройств.": ["Passwort gespeichert. Du kannst dich jetzt auf anderen Geräten anmelden.", "Паролата е запазена. Вече можете да влизате от други устройства.", "تم حفظ كلمة المرور. يمكنك الآن تسجيل الدخول من أجهزة أخرى."], "Пароль должен содержать не менее 8 символов.": ["Das Passwort muss mindestens 8 Zeichen lang sein.", "Паролата трябва да е поне 8 символа.", "يجب أن تتكون كلمة المرور من 8 أحرف على الأقل."], "Ваш ник в игре": ["Dein Nickname im Spiel", "Вашият ник в играта", "اسمك في اللعبة"], "Этот ник уже занят.": ["Dieser Name ist vergeben.", "Този ник е зает.", "هذا الاسم مستخدم."], "Ссылка больше не действует.": ["Dieser Link gilt nicht mehr.", "Връзката вече не е валидна.", "هذا الرابط لم يعد صالحًا."], "Ссылка скопирована.": ["Link kopiert.", "Връзката е копирана.", "تم نسخ الرابط."], "Мой личный вход": ["Mein persönlicher Zugang", "Моят личен вход", "رابط دخولي الشخصي"], "Общая ссылка-приглашение": ["Gemeinsamer Einladungslink", "Обща връзка за покана", "رابط الدعوة العام"], "Копировать": ["Kopieren", "Копирай", "نسخ"], "Сменить ссылку": ["Link ändern", "Смени връзката", "تغيير الرابط"], "Передать главу": ["Anführer übergeben", "Предай водачеството", "نقل القيادة"], "Вставьте ссылку-приглашение": ["Einladungslink einfügen", "Поставете връзката за покана", "الصق رابط الدعوة"], "Участников": ["Mitglieder", "Участници", "الأعضاء"], "онлайн": ["online", "на линия", "متصل"], "Новости": ["News", "Новини", "الأخبار"], "События": ["Events", "Събития", "الفعاليات"], "Чат": ["Chat", "Чат", "الدردشة"], "Штаб": ["Zentrale", "Щаб", "المقر"], "Отправить": ["Senden", "Изпрати", "إرسال"], "Сообщение союзникам": ["Nachricht an Verbündete", "Съобщение до съюзниците", "رسالة إلى الحلفاء"], "Лагерь альянса в Tiles Survive!": ["Allianzlager in Tiles Survive!", "Лагерът на алианса в Tiles Survive!", "معسكر التحالف في Tiles Survive!"], "Ник союзника": ["Name des Verbündeten", "Ник на съюзника", "اسم الحليف"], "Создать приглашение": ["Einladung erstellen", "Създай покана", "إنشاء دعوة"], "Заголовок новости": ["Titel der Nachricht", "Заглавие на новината", "عنوان الخبر"], "Текст": ["Text", "Текст", "النص"], "Опубликовать": ["Veröffentlichen", "Публикувай", "نشر"], "Название события": ["Name des Events", "Име на събитието", "اسم الفعالية"], "Добавить событие": ["Event hinzufügen", "Добави събитие", "إضافة فعالية"], "Новостей пока нет.": ["Noch keine News.", "Все още няма новини.", "لا توجد أخبار بعد."], "Ближайших событий нет.": ["Keine anstehenden Events.", "Няма предстоящи събития.", "لا توجد فعاليات قادمة."], "Удалить": ["Löschen", "Изтрий", "حذف"], "Точно?": ["Sicher?", "Сигурни ли сте?", "متأكد؟"], "Я иду": ["Ich bin dabei", "Идвам", "سأشارك"], "Не смогу": ["Ich kann nicht", "Няма да мога", "لن أشارك"], "Идут": ["Dabei", "Идват", "المشاركون"], "по вашему времени": ["deine Zeit", "по вашето време", "بتوقيتك"], "админ": ["Admin", "админ", "مشرف"], "АДМИН": ["ADMIN", "АДМИН", "مشرف"], "Снять админа": ["Admin entfernen", "Махни админ", "إزالة الإشراف"], "Сделать админом": ["Zum Admin machen", "Направи админ", "تعيين مشرفًا"], "Исключить": ["Entfernen", "Изключи", "طرد"], "🔔 Звук включён": ["🔔 Ton an", "🔔 Звукът е включен", "🔔 الصوت مفعّل"], "🔕 Звук выключен": ["🔕 Ton aus", "🔕 Звукът е изключен", "🔕 الصوت متوقف"], "Началось!": ["Gestartet!", "Започна!", "بدأت!"], "Через": ["In", "След", "بعد"], "д": ["T", "д", "ي"], "ч": ["Std", "ч", "س"], "мин": ["Min", "мин", "د"], "Не получилось": ["Fehlgeschlagen", "Неуспешно", "تعذّر التنفيذ"], "Готово.": ["Fertig.", "Готово.", "تم."], "Скопируйте ссылку и отправьте лично союзнику.": ["Link kopieren und privat an den Verbündeten senden.", "Копирайте връзката и я изпратете лично на съюзника.", "انسخ الرابط وأرسله إلى حليفك على الخاص."], "Вход только по приглашению. Попросите ссылку у главы альянса.": ["Nur mit Einladung. Bitte den Anführer um einen Link.", "Вход само с покана. Поискайте връзка от водача.", "الدخول بدعوة فقط. اطلب رابطًا من القائد."], "🌙 Тёмная тема": ["🌙 Dunkles Design", "🌙 Тъмна тема", "🌙 الوضع الداكن"], "☀️ Светлая тема": ["☀️ Helles Design", "☀️ Светла тема", "☀️ الوضع الفاتح"]};
const L={
'🏆 Секретные рамки':['🏆 Секретні рамки','🏆 Secret frames'],'Открыта новая рамка!':['Відкрито нову рамку!','New frame unlocked!'],
'Объявления':['Оголошення','Announcements'],
'Союз':['Союз','Alliance'],
'🌙 Тёмная тема':['🌙 Темна тема','🌙 Dark theme'],'☀️ Светлая тема':['☀️ Світла тема','☀️ Light theme'],
'Профиль':['Профіль','Profile'],'Фото профиля':['Фото профілю','Profile photo'],'Сохранить':['Зберегти','Save'],
'Включить уведомления':['Увімкнути сповіщення','Turn on notifications'],'Уведомления включены.':['Сповіщення увімкнено.','Notifications are on.'],
'Уведомления запрещены в настройках телефона.':['Сповіщення заборонені в налаштуваннях телефону.','Notifications are blocked in phone settings.'],
'Чтобы получать уведомления, добавьте сайт на экран «Домой» и откройте оттуда.':['Щоб отримувати сповіщення, додайте сайт на екран «Домів» і відкрийте звідти.','To get notifications, add the site to your Home Screen and open it from there.'],
'Войти в лагерь':['Увійти в табір','Join the camp'],'Вход в Syndicate':['Увійти в Syndicate','Sign in to Syndicate'],'Пароль':['Пароль','Password'],'Войти':['Увійти','Sign in'],'Есть приглашение? Вставьте ссылку ниже.':['Є запрошення? Вставте посилання нижче.','Have an invitation? Paste the link below.'],'Неверный ник или пароль.':['Неправильний нік або пароль.','Incorrect nickname or password.'],'Слишком много попыток. Попробуйте через 15 минут.':['Забагато спроб. Спробуйте через 15 хвилин.','Too many attempts. Try again in 15 minutes.'],'Новый пароль (минимум 8 символов)':['Новий пароль (мінімум 8 символів)','New password (at least 8 characters)'],'Пароль для входа с других устройств':['Пароль для входу з інших пристроїв','Password for signing in on other devices'],'Сохранить пароль':['Зберегти пароль','Save password'],'Пароль сохранён. Теперь можно входить с других устройств.':['Пароль збережено. Тепер можна входити з інших пристроїв.','Password saved. You can now sign in on other devices.'],'Пароль должен содержать не менее 8 символов.':['Пароль має містити щонайменше 8 символів.','Password must be at least 8 characters.'],'Ваш ник в игре':['Ваш нік у грі','Your in-game nick'],
'Этот ник уже занят.':['Цей нік уже зайнятий.','This nick is taken.'],'Ссылка больше не действует.':['Посилання більше не діє.','This link no longer works.'],
'Ссылка скопирована.':['Посилання скопійовано.','Link copied.'],'Мой личный вход':['Мій особистий вхід','My personal link'],
'Общая ссылка-приглашение':['Загальне посилання-запрошення','Shared invite link'],'Копировать':['Копіювати','Copy'],
'Сменить ссылку':['Змінити посилання','Reset link'],'Передать главу':['Передати главу','Make leader'],
'Вставьте ссылку-приглашение':['Вставте посилання-запрошення','Paste your invite link'],
'Участников':['Учасників','Members'],'онлайн':['онлайн','online'],
'Новости':['Новини','News'],'События':['Події','Events'],'Чат':['Чат','Chat'],'Штаб':['Штаб','HQ'],
'Отправить':['Надіслати','Send'],'Сообщение союзникам':['Повідомлення союзникам','Message your allies'],
'Лагерь альянса в Tiles Survive!':['Табір альянсу в Tiles Survive!','Alliance camp in Tiles Survive!'],
'Ник союзника':['Нік союзника','Ally nickname'],'Создать приглашение':['Створити запрошення','Create invite'],
'Заголовок новости':['Заголовок новини','News title'],'Текст':['Текст','Text'],'Опубликовать':['Опублікувати','Publish'],
'Название события':['Назва події','Event name'],'Добавить событие':['Додати подію','Add event'],
'Новостей пока нет.':['Новин поки немає.','No news yet.'],'Ближайших событий нет.':['Найближчих подій немає.','No upcoming events.'],
'Удалить':['Видалити','Delete'],'Точно?':['Точно?','Sure?'],'Я иду':['Я йду','I am in'],'Не смогу':['Не зможу','I am out'],
'Идут':['Йдуть','Going'],'по вашему времени':['за вашим часом','your time'],'админ':['адмін','admin'],'АДМИН':['АДМІН','ADMIN'],
'Снять админа':['Зняти адміна','Remove admin'],'Сделать админом':['Зробити адміном','Make admin'],'Исключить':['Виключити','Remove'],
'🔔 Звук включён':['🔔 Звук увімкнено','🔔 Sound on'],'🔕 Звук выключен':['🔕 Звук вимкнено','🔕 Sound off'],
'Началось!':['Почалося!','Started!'],'Через':['Через','In'],'д':['д','d'],'ч':['год','h'],'мин':['хв','min'],
'Не получилось':['Не вдалося','Something went wrong'],'Готово.':['Готово.','Done.'],
'Скопируйте ссылку и отправьте лично союзнику.':['Скопіюйте посилання та надішліть союзнику особисто.','Copy the link and send it to your ally privately.'],
'Вход только по приглашению. Попросите ссылку у главы альянса.':['Вхід лише за запрошенням. Попросіть посилання у глави альянсу.','Invite only. Ask the alliance leader for a link.']};
const langs=['ru','uk','en','de','bg','ar'],nav0=navigator.language.slice(0,2);
let lang=localStorage.getItem('lang')||(langs.includes(nav0)?nav0:'en');
Object.assign(L,{"Игровой ID (уникальный)":["Ігровий ID (унікальний)","Game ID (unique)"],"Пароль (минимум 8 символов)":["Пароль (мінімум 8 символів)","Password (at least 8 characters)"],"Запомнить меня":["Запам’ятати мене","Remember me"],"Регистрация в Syndicate":["Реєстрація в Syndicate","Sign up for Syndicate"],"Игровой ID":["Ігровий ID","Game ID"],"Участники":["Учасники","Members"],"В сети":["У мережі","Online"],"Комментарии":["Коментарі","Comments"],"Написать комментарий…":["Написати коментар…","Write a comment…"],"Личные":["Особисті","Direct messages"],"Выключить уведомления":["Вимкнути сповіщення","Turn off notifications"],"Уведомления выключены.":["Сповіщення вимкнено.","Notifications are off."],"Этот браузер не поддерживает push-уведомления.":["Цей браузер не підтримує push-сповіщення.","This browser does not support push notifications."],"На iPhone сначала добавьте сайт на экран «Домой» и откройте его оттуда.":["На iPhone спочатку додайте сайт на екран «Домівка» й відкрийте його звідти.","On iPhone, first add the site to your Home Screen and open it from there."],"Уведомления недоступны":["Сповіщення недоступні","Notifications unavailable"]});
Object.assign(X,{"Игровой ID (уникальный)":["Spiel-ID (eindeutig)","Игрови ID (уникален)","معرّف اللعبة (فريد)"],"Пароль (минимум 8 символов)":["Passwort (mindestens 8 Zeichen)","Парола (поне 8 символа)","كلمة المرور (8 أحرف على الأقل)"],"Запомнить меня":["Angemeldet bleiben","Запомни ме","تذكرني"],"Регистрация в Syndicate":["Registrierung bei Syndicate","Регистрация в Syndicate","التسجيل في Syndicate"],"Игровой ID":["Spiel-ID","Игрови ID","معرّف اللعبة"],"Участники":["Mitglieder","Участници","الأعضاء"],"В сети":["Online","На линия","متصل"],"Комментарии":["Kommentare","Коментари","التعليقات"],"Написать комментарий…":["Kommentar schreiben…","Напишете коментар…","اكتب تعليقًا…"],"Личные":["Private Nachrichten","Лични съобщения","الرسائل الخاصة"],"Выключить уведомления":["Mitteilungen deaktivieren","Изключи известията","إيقاف الإشعارات"],"Уведомления выключены.":["Mitteilungen sind ausgeschaltet.","Известията са изключени.","الإشعارات متوقفة."],"Этот браузер не поддерживает push-уведомления.":["Dieser Browser unterstützt keine Push-Mitteilungen.","Този браузър не поддържа push известия.","هذا المتصفح لا يدعم إشعارات الدفع."],"На iPhone сначала добавьте сайт на экран «Домой» и откройте его оттуда.":["Füge die Website auf dem iPhone zuerst zum Home-Bildschirm hinzu und öffne sie von dort.","На iPhone първо добавете сайта към началния екран и го отворете оттам.","على iPhone، أضف الموقع أولاً إلى الشاشة الرئيسية ثم افتحه منها."],"Уведомления недоступны":["Mitteilungen nicht verfügbar","Известията не са налични","الإشعارات غير متاحة"]});
Object.assign(L,{"Внешний вид и язык":["Вигляд і мова","Appearance and language"],"Настройте оформление, язык интерфейса и звуковые сигналы.":["Налаштуйте оформлення, мову інтерфейсу та звукові сигнали.","Customize appearance, interface language and sound alerts."],"Уведомления":["Сповіщення","Notifications"],"Push-уведомления о новостях, личных сообщениях и упоминаниях.":["Push-сповіщення про новини, особисті повідомлення та згадки.","Push notifications for news, direct messages and mentions."],"Приложение":["Застосунок","App"],"Установка и обновление Syndicate.":["Встановлення й оновлення Syndicate.","Install and update Syndicate."],"Безопасность аккаунта":["Безпека облікового запису","Account security"],"Смена пароля и восстановление доступа.":["Зміна пароля та відновлення доступу.","Change your password and recover access."],"Сменить пароль":["Змінити пароль","Change password"],"Смена пароля для входа с других устройств":["Зміна пароля для входу з інших пристроїв","Change the password used to sign in on other devices"],"Код восстановления":["Код відновлення","Recovery code"],"Код восстановления аккаунта":["Код відновлення облікового запису","Account recovery code"],"Создайте и сохраните этот код отдельно от пароля. Он понадобится, если вы забудете пароль и захотите вернуть доступ к аккаунту. Без кода восстановить доступ самостоятельно не получится.":["Створіть і збережіть цей код окремо від пароля. Він знадобиться, якщо ви забудете пароль і захочете відновити доступ до облікового запису. Без коду самостійно відновити доступ не вдасться.","Create and save this code separately from your password. You will need it if you forget your password and want to regain access. Without the code, you cannot restore access yourself."],"Создать код восстановления":["Створити код відновлення","Create recovery code"],"Копировать код":["Копіювати код","Copy code"]});
Object.assign(X,{"Внешний вид и язык":["Darstellung und Sprache","Външен вид и език","المظهر واللغة"],"Настройте оформление, язык интерфейса и звуковые сигналы.":["Passe Design, Oberflächensprache und Tonsignale an.","Настройте изгледа, езика на интерфейса и звуковите сигнали.","خصص المظهر ولغة الواجهة والتنبيهات الصوتية."],"Уведомления":["Mitteilungen","Известия","الإشعارات"],"Push-уведомления о новостях, личных сообщениях и упоминаниях.":["Push-Mitteilungen zu Neuigkeiten, privaten Nachrichten und Erwähnungen.","Push известия за новини, лични съобщения и споменавания.","إشعارات فورية للأخبار والرسائل الخاصة والإشارات."],"Приложение":["App","Приложение","التطبيق"],"Установка и обновление Syndicate.":["Installation und Aktualisierung von Syndicate.","Инсталиране и актуализиране на Syndicate.","تثبيت Syndicate وتحديثه."],"Безопасность аккаунта":["Kontosicherheit","Сигурност на акаунта","أمان الحساب"],"Смена пароля и восстановление доступа.":["Passwort ändern und Zugang wiederherstellen.","Смяна на парола и възстановяване на достъпа.","تغيير كلمة المرور واستعادة الوصول."],"Сменить пароль":["Passwort ändern","Смени паролата","تغيير كلمة المرور"],"Смена пароля для входа с других устройств":["Passwort für die Anmeldung auf anderen Geräten ändern","Смяна на паролата за вход от други устройства","تغيير كلمة المرور لتسجيل الدخول من أجهزة أخرى"],"Код восстановления":["Wiederherstellungscode","Код за възстановяване","رمز الاسترداد"],"Код восстановления аккаунта":["Kontowiederherstellungscode","Код за възстановяване на акаунта","رمز استرداد الحساب"],"Создайте и сохраните этот код отдельно от пароля. Он понадобится, если вы забудете пароль и захотите вернуть доступ к аккаунту. Без кода восстановить доступ самостоятельно не получится.":["Erstelle und speichere diesen Code getrennt von deinem Passwort. Du benötigst ihn, wenn du dein Passwort vergisst und wieder Zugriff auf dein Konto erhalten möchtest. Ohne diesen Code kannst du den Zugang nicht selbst wiederherstellen.","Създайте и запазете този код отделно от паролата. Ще ви трябва, ако забравите паролата си и искате да възстановите достъпа до акаунта. Без кода няма да можете сами да възстановите достъпа.","أنشئ هذا الرمز واحفظه منفصلاً عن كلمة المرور. ستحتاج إليه إذا نسيت كلمة المرور وأردت استعادة الوصول إلى حسابك. بدون الرمز لن تتمكن من استعادة الوصول بنفسك."],"Создать код восстановления":["Wiederherstellungscode erstellen","Създай код за възстановяване","إنشاء رمز استرداد"],"Копировать код":["Code kopieren","Копирай кода","نسخ الرمز"]});
const t=k=>{if(lang==='ru')return k;const i=['de','bg','ar'].indexOf(lang);return (i<0?(L[k]||[])[lang==='uk'?0:1]:(X[k]||[])[i])||k};
label();const statics=[];
let theme=localStorage.getItem('theme')||'game';
if(theme==='dark'&&!localStorage.getItem('theme-migrated-3')){theme='game';localStorage.setItem('theme','game');localStorage.setItem('theme-migrated-3','1')}
function themeLabel(){const colors={light:'#edf2f6',dark:'#10151d',game:'#142b55'};if(!colors[theme])theme='game';document.documentElement.dataset.theme=theme;document.querySelector('meta[name=theme-color]').content=colors[theme];const names={game:['🎮 Игровая','🎮 Ігрова','🎮 Game','🎮 Spiel','🎮 Игрова','🎮 لعبة'],dark:['🌙 Тёмная','🌙 Темна','🌙 Dark','🌙 Dunkel','🌙 Тъмна','🌙 داكن'],light:['☀️ Светлая','☀️ Світла','☀️ Light','☀️ Hell','☀️ Светла','☀️ فاتح']};const li=Math.max(0,langs.indexOf(lang));document.querySelectorAll('[data-theme-choice]').forEach(x=>{const k=x.dataset.themeChoice,on=k===theme;x.textContent=names[k][li];x.classList.toggle('selected',on);x.setAttribute('aria-pressed',on)})}
function tx(k){try{return t(k)}catch(e){return k}}
for(const [k,v] of Object.entries({"Сейчас на вас":["Зараз на вас","Wearing now","Gerade angelegt","Сега носите","ترتديه الآن"],"Напишите в чат, чтобы получить рамку":["Напишіть у чат, щоб отримати рамку","Send a chat message to get the frame","Schreib im Chat, um den Rahmen zu erhalten","Пишете в чата, за да получите рамката","اكتب في الدردشة للحصول على الإطار"],"Отправьте фото, чтобы получить рамку":["Надішліть фото, щоб отримати рамку","Send a photo to get the frame","Sende ein Foto, um den Rahmen zu erhalten","Изпратете снимка, за да получите рамката","أرسل صورة للحصول على الإطار"],"Код восстановления":["Код відновлення","Recovery code","Wiederherstellungscode","Код за възстановяване","رمز الاسترداد"],"Серия дней":["Серія днів","Day streak","Tage in Folge","Поредни дни","أيام متتالية"],"Сообщения":["Повідомлення","Messages","Nachrichten","Съобщения","الرسائل"],"Рамки":["Рамки","Frames","Rahmen","Рамки","الإطارات"],"Без рамки":["Без рамки","No frame","Kein Rahmen","Без рамка","بدون إطار"],"Снять":["Зняти","Remove","Ablegen","Свали","إزالة"],"Фото":["Фото","Photos","Fotos","Снимки","الصور"],"События":["Події","Events","Events","Събития","الفعاليات"],"Тайные":["Таємні","Secret","Geheim","Тайни","سرية"],"Особые":["Особливі","Special","Besondere","Специални","خاصة"],"Новая рамка":["Нова рамка","New frame","Neuer Rahmen","Нова рамка","إطار جديد"],"🎉 Поздравить":["🎉 Привітати","🎉 Congratulate","🎉 Gratulieren","🎉 Поздрави","🎉 تهنئة"],"поздравляю с новой рамкой! 🎉":["вітаю з новою рамкою! 🎉","congrats on the new frame! 🎉","Glückwunsch zum neuen Rahmen! 🎉","честита нова рамка! 🎉","مبروك الإطار الجديد! 🎉"],"Закрыть":["Закрити","Close","Schließen","Затвори","إغلاق"],"Следующая цель":["Наступна мета","Next goal","Nächstes Ziel","Следваща цел","الهدف التالي"],"Это высшая рамка на этом пути 👑":["Це найвища рамка на цьому шляху 👑","The top frame on this path 👑","Höchster Rahmen auf diesem Weg 👑","Най-високата рамка по този път 👑","أعلى إطار في هذا المسار 👑"],"Первое сообщение в чате":["Перше повідомлення в чаті","First chat message","Erste Chatnachricht","Първо съобщение в чата","أول رسالة في الدردشة"],"50 сообщений в чате":["50 повідомлень у чаті","50 chat messages","50 Chatnachrichten","50 съобщения в чата","50 رسالة في الدردشة"],"100 сообщений в чате":["100 повідомлень у чаті","100 chat messages","100 Chatnachrichten","100 съобщения в чата","100 رسالة في الدردشة"],"250 сообщений в чате":["250 повідомлень у чаті","250 chat messages","250 Chatnachrichten","250 съобщения в чата","250 رسالة في الدردشة"],"500 сообщений в чате":["500 повідомлень у чаті","500 chat messages","500 Chatnachrichten","500 съобщения в чата","500 رسالة في الدردشة"],"10 изображений":["10 зображень","10 images","10 Bilder","10 изображения","10 صور"],"25 изображений":["25 зображень","25 images","25 Bilder","25 изображения","25 صورة"],"50 изображений":["50 зображень","50 images","50 Bilder","50 изображения","50 صورة"],"Участие в 5 событиях":["Участь у 5 подіях","Join 5 events","Teilnahme an 5 Events","Участие в 5 събития","المشاركة في 5 أحداث"],"Участие в 10 событиях":["Участь у 10 подіях","Join 10 events","Teilnahme an 10 Events","Участие в 10 събития","المشاركة في 10 أحداث"],"Участие в 20 событиях":["Участь у 20 подіях","Join 20 events","Teilnahme an 20 Events","Участие в 20 събития","المشاركة في 20 حدثًا"],"Действия с сообщением":["Дії з повідомленням","Message actions","Nachrichtenaktionen","Действия със съобщението","إجراءات الرسالة"],"Ответить":["Відповісти","Reply","Antworten","Отговори","رد"],"Копия":["Копія","Copy","Kopieren","Копирай","نسخ"],"Изменить":["Змінити","Edit","Ändern","Редактирай","تعديل"],"Удалить":["Видалити","Delete","Löschen","Изтрий","حذف"],"Отмена":["Скасувати","Cancel","Abbrechen","Отказ","إلغاء"],"＋ Написать новость":["＋ Написати новину","＋ Write news","＋ News schreiben","＋ Напиши новина","＋ كتابة خبر"],"✕ Свернуть":["✕ Згорнути","✕ Collapse","✕ Einklappen","✕ Свий","✕ طي"],"✨ Что нового":["✨ Що нового","✨ What’s new","✨ Neu","✨ Какво ново","✨ الجديد"],"Что есть в меню сообщения?":["Що є в меню повідомлення?","What is in the message menu?","Was bietet das Nachrichtenmenü?","Какво има в менюто на съобщението?","ماذا في قائمة الرسالة؟"],"Зажмите сообщение: реакции, ответ, копия, изменение и удаление. Набор зависит от ваших прав.":["Утримуйте повідомлення: реакції, відповідь, копія, зміна та видалення. Набір залежить від ваших прав.","Press and hold a message: reactions, reply, copy, edit and delete. Options depend on your rights.","Nachricht gedrückt halten: Reaktionen, Antworten, Kopieren, Ändern, Löschen. Je nach Ihren Rechten.","Задръжте съобщение: реакции, отговор, копиране, редакция и изтриване. Зависи от правата ви.","اضغط مطولًا على الرسالة: تفاعلات ورد ونسخ وتعديل وحذف، حسب صلاحياتك."],"Что делает кнопка «↓»?":["Що робить кнопка «↓»?","What does the “↓” button do?","Was macht die Taste „↓“?","Какво прави бутонът „↓“?","ما وظيفة الزر «↓»؟"],"Возвращает к последним сообщениям общего чата и показывает число новых.":["Повертає до останніх повідомлень загального чату та показує кількість нових.","Jumps to the latest messages in the general chat and shows how many are new.","Springt zu den neuesten Nachrichten im Gruppenchat und zeigt die Anzahl neuer.","Връща към последните съобщения в общия чат и показва броя на новите.","ينقلك إلى أحدث رسائل الدردشة العامة ويعرض عدد الجديدة."],"Как повторить анимацию новой рамки?":["Як повторити анімацію нової рамки?","How do I replay the new frame animation?","Wie spiele ich die Rahmen-Animation erneut ab?","Как да пусна отново анимацията на рамката?","كيف أعيد حركة الإطار الجديد؟"],"Нажмите на рамку в карточке в чате. «Поздравить» подставит текст, отправьте его сами.":["Натисніть на рамку в картці в чаті. «Привітати» підставить текст, надішліть його самі.","Tap the frame on the card in chat. “Congratulate” fills in the text; you send it.","Tippen Sie auf den Rahmen in der Chatkarte. „Gratulieren“ fügt Text ein, Sie senden ihn.","Докоснете рамката в картата в чата. „Поздрави“ попълва текст, изпратете го сами.","اضغط على الإطار في البطاقة. زر التهنئة يكتب النص وأنت ترسله."],"Почему нет вибрации при зажатии?":["Чому немає вібрації при утриманні?","Why is there no vibration on long press?","Warum vibriert es beim Halten nicht?","Защо няма вибрация при задържане?","لماذا لا يهتز الهاتف عند الضغط المطول؟"],"На iPhone браузер не даёт вибрацию. На Android проверьте настройки вибрации телефона.":["На iPhone браузер не дає вібрацію. На Android перевірте налаштування вібрації телефону.","The iPhone browser does not allow vibration. On Android, check your vibration settings.","Der iPhone-Browser erlaubt keine Vibration. Bei Android die Vibrationseinstellungen prüfen.","Браузърът на iPhone не позволява вибрация. На Android проверете настройките.","متصفح iPhone لا يسمح بالاهتزاز. في Android تحقق من إعدادات الاهتزاز."],"Что значат красные числа?":["Що означають червоні числа?","What do the red numbers mean?","Was bedeuten die roten Zahlen?","Какво означават червените числа?","ماذا تعني الأرقام الحمراء؟"],"Это непрочитанное. Если больше 99, показывается «99+».":["Це непрочитане. Якщо більше 99, показується «99+».","Unread items. Anything over 99 shows as “99+”.","Ungelesenes. Über 99 wird als „99+“ angezeigt.","Непрочетени. Над 99 се показва „99+“.","عناصر غير مقروءة. ما يزيد على 99 يظهر «99+»."],"Участники":["Учасники","Members","Mitglieder","Участници","الأعضاء"],"Личные":["Особисті","Direct","Privat","Лични","الخاصة"]})){L[k]??=v.slice(0,2);X[k]??=v.slice(2)}
document.querySelectorAll('#framesTitle,#faqList .i18n,.tabs button,nav button .nav-label,form button.main,header small,#avaText,#passwordLabel,input[placeholder],textarea[placeholder],.settings-group h4,.settings-group p,.settings-group summary').forEach(e=>{const a=e.placeholder?'placeholder':'textContent';statics.push([e,a,e[a]])});
const translate=()=>{statics.forEach(([e,a,k])=>e[a]=t(k));document.documentElement.lang=lang;document.documentElement.dir=lang==='ar'?'rtl':'ltr';themeLabel()};
$('#lang').value=lang;translate();
const shrink=file=>new Promise((ok,no)=>{const i=new Image(),u=URL.createObjectURL(file);i.onload=()=>{let max=1000,q=.75,out;const c=document.createElement('canvas');do{const k=Math.min(1,max/Math.max(i.width,i.height));c.width=i.width*k;c.height=i.height*k;const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);out=c.toDataURL('image/jpeg',q);max*=.8}while(out.length>390000);URL.revokeObjectURL(u);ok(out)};i.onerror=()=>{URL.revokeObjectURL(u);no(new Error('Не удалось прочитать изображение'))};i.src=u});
document.querySelectorAll('.pick').forEach(p=>{const f=p.closest('form');
  window.EMOJI.forEach(m=>{const b=el('button',m);b.type='button';b.onclick=e=>{e.preventDefault();e.stopPropagation();const i=f.elements.body;const start=i.selectionStart??i.value.length,end=i.selectionEnd??start;i.setRangeText(m,start,end,'end');p.hidden=true};p.append(b)});
  f.querySelector('.emo').onclick=()=>p.hidden=!p.hidden;
  if(f.elements.photo)f.elements.photo.onchange=e=>f.querySelector('.fn').textContent=e.target.files[0]?.name||'';
  f.onreset=()=>{f.querySelector('.fn').textContent='';p.hidden=true};
});
let latestNews=0;
const dot=()=>{const fresh=latestNews>+(localStorage.getItem('seenNews')||0),open=!$('#news').hidden&&!document.hidden;if(fresh&&open)return seeNews();document.querySelectorAll('[data-t=news],.tiles [data-tile=news]').forEach(e=>e.classList.toggle('fresh',fresh))};
const seeNews=()=>{localStorage.setItem('seenNews',latestNews);dot()};
const swRegistration=('serviceWorker' in navigator)?navigator.serviceWorker.register('./sw.js',{scope:'./'}).catch(()=>null):Promise.resolve(null);
swRegistration.then(reg=>reg&&reg.update().catch(()=>null));
const updateAppButton=$('#updateApp'),updateStatus=$('#updateStatus');
if(updateAppButton)updateAppButton.onclick=async()=>{
  if(updateAppButton.disabled)return;
  updateAppButton.disabled=true;
  updateStatus.hidden=false;
  updateStatus.textContent='Проверяем наличие обновлений…';
  try{
    const registration=await swRegistration;
    if(!registration)throw new Error('Не удалось подключиться к обновлению приложения.');
    await registration.update();
    const worker=registration.installing;
    if(worker){
      await new Promise((resolve,reject)=>{
        const timeout=setTimeout(resolve,15000);
        const finish=()=>{
          if(worker.state==='activated'){clearTimeout(timeout);resolve()}
          else if(worker.state==='redundant'){clearTimeout(timeout);reject(new Error('Не удалось установить новую версию.'))}
        };
        worker.addEventListener('statechange',finish);
        finish();
      });
    }
    const response=await fetch('./index.html?app_update='+Date.now(),{cache:'no-store'});
    if(!response.ok)throw new Error('Сайт не ответил: '+response.status);
    await response.text();
    updateStatus.textContent='Проверка завершена. Перезапускаем приложение…';
    setTimeout(()=>location.reload(),350);
  }catch(error){
    updateStatus.textContent='Не удалось обновить: '+(error?.message||String(error))+' Проверьте подключение к интернету.';
    updateAppButton.disabled=false;
  }
};
const persistAuth=(token,remember)=>{localStorage.removeItem('code');sessionStorage.removeItem('code');(remember?localStorage:sessionStorage).setItem('code',token);localStorage.removeItem('lastCode')};
const saved=localStorage.getItem('code')||sessionStorage.getItem('code');
const hash=location.hash.slice(1),joinKey=hash.startsWith('join-')?hash.slice(5):'';
if(joinKey)localStorage.setItem('pendingJoin',joinKey);
// A direct account token must take precedence over a stale unfinished invite saved on this device.
if(hash&&!joinKey){localStorage.removeItem('pendingJoin');}
const activeJoin=joinKey||(hash?'':(localStorage.getItem('pendingJoin')||'')),foreignLink=!joinKey&&hash&&saved&&hash!==saved&&!confirm('Ссылка ведёт в другой аккаунт. Войти в него вместо своего?'),code=activeJoin?'':(foreignLink?saved:(hash||saved));
if(foreignLink)history.replaceState(null,'',location.pathname+location.search);
if(code){
  if(localStorage.getItem('code'))localStorage.setItem('code',code);
  else if(sessionStorage.getItem('code'))sessionStorage.setItem('code',code);
  else localStorage.setItem('code',code);
  if(hash&&!joinKey)history.replaceState(null,'',location.pathname+location.search);
}
addEventListener('hashchange',()=>location.reload());
function join(){
  const f=el('form'),g=el('input'),pw=el('input'),remember=el('input'),rememberLabel=el('label'),b=el('button',t('Войти в лагерь'));
  const draftKey='joinDraft:'+activeJoin;
  let draft={};try{draft=JSON.parse(localStorage.getItem(draftKey)||'{}')}catch(_){}
  g.value=draft.gameId||'';
  const saveDraft=()=>localStorage.setItem(draftKey,JSON.stringify({gameId:g.value}));
  g.addEventListener('input',saveDraft);
  g.placeholder=t('Игровой ID (уникальный)');g.required=true;g.minLength=3;g.maxLength=40;g.autocomplete='username';
  pw.type='password';pw.placeholder=t('Пароль (минимум 8 символов)');pw.required=true;pw.minLength=8;pw.maxLength=72;pw.autocomplete='new-password';
  remember.type='checkbox';remember.checked=true;rememberLabel.className='remember-row';rememberLabel.append(remember,el('span',t('Запомнить меня')));
  b.className='main';f.append(g,pw,rememberLabel,b);
  f.onsubmit=async e=>{e.preventDefault();b.disabled=true;
    const label=b.textContent;b.textContent='Входим…';
    const slowHint=setTimeout(()=>say('Сервер отвечает дольше обычного, подождите до минуты и не закрывайте страницу.'),5000);
    try{
      const client=supabase.createClient(URL_DB,KEY,CLIENT_OPTIONS);
      const provisional='__pending__'+crypto.randomUUID().replace(/-/g,'');
      const{data,error}=await client.rpc('join_camp',{p_join:activeJoin,p_nick:provisional,p_game_id:g.value.trim()});
      if(error)throw error;
      const passResult=await client.rpc('set_camp_password',{p_code:data,p_password:pw.value});
      if(passResult.error)throw passResult.error;
      persistAuth(data,remember.checked);localStorage.removeItem(draftKey);localStorage.removeItem('pendingJoin');location.hash=data;
    }catch(err){
      const msg=err?.message||'';
      say(t(msg==='taken'?'Этот ник уже занят.':msg==='game_id_taken'?'Этот игровой ID уже зарегистрирован.':msg==='game_id_required'?'Укажите игровой ID (от 3 до 40 символов).':msg==='invite'?'Ссылка больше не действует.':msg==='password_length'?'Пароль должен содержать не менее 8 символов.':'Не получилось')+(msg&& !['taken','game_id_taken','game_id_required','invite','password_length'].includes(msg)?': '+msg:''));
    }finally{b.disabled=false;b.textContent=label;clearTimeout(slowHint)}
  };
  /* будим резервный сервер заранее: на бесплатном тарифе он засыпает и просыпается около минуты */
  fetch(RELAY_DB+'/healthz',{mode:'no-cors',cache:'no-store'}).catch(()=>{});
  probeYandex();
  document.querySelector('main').replaceChildren(el('h3',t('Регистрация в Syndicate')),f,$('#status'));
}
const paste=()=>{const i=el('input');i.placeholder=t('Вставьте ссылку-приглашение');i.style.width='100%';i.onchange=()=>{const c=i.value.trim().split('#').pop();if(c)location.hash=c};return i};
const lock=()=>{if(activeJoin)return join();const m=document.querySelector('main');
  const f=el('form'),n=el('input'),p=el('input'),remember=el('input'),rememberLabel=el('label'),b=el('button',t('Войти'));
  n.placeholder=t('Игровой ID');n.required=true;n.maxLength=40;n.autocomplete='username';
  p.type='password';p.placeholder='Пароль (тестовый аккаунт — без пароля)';p.required=false;p.autocomplete='current-password';
  remember.type='checkbox';remember.checked=true;rememberLabel.className='remember-row';rememberLabel.append(remember,el('span',t('Запомнить меня')));
  b.className='main';f.append(n,p,rememberLabel,b);
  let remembered={};try{remembered=JSON.parse(localStorage.getItem('lastAccount')||'{}')}catch(_){}
  if(remembered.gameId){const quick=el('button',`Войти как ${remembered.nick||remembered.gameId}?`);quick.type='button';quick.className='secondary';quick.onclick=()=>{n.value=remembered.gameId;p.focus()};f.append(quick)}
  f.onsubmit=async e=>{e.preventDefault();b.disabled=true;try{
    const{data,error}=await supabase.createClient(URL_DB,KEY,CLIENT_OPTIONS).rpc('login_camp',{p_game_id:n.value.trim(),p_password:p.value||''});
    if(error)throw error;
    if(data?.ok&&data.code){if(remember.checked)localStorage.setItem('lastLoginId',n.value.trim());persistAuth(data.code,remember.checked);location.hash=data.code;return}
    say(t(data?.error==='login_locked'?'Слишком много попыток. Попробуйте через 15 минут.':'Неверный игровой ID или пароль.'));
  }catch(err){say(t('Не получилось')+': '+(err?.message||''))}finally{b.disabled=false}};
  const forgot=el('button','Забыли пароль?');forgot.type='button';forgot.className='secondary';forgot.style.width='100%';forgot.onclick=()=>{const reset=el('form'),game=el('input'),recovery=el('input'),next=el('input'),submit=el('button','Сбросить пароль'),back=el('button','Назад ко входу');game.placeholder='Игровой ID';game.required=true;game.autocomplete='username';recovery.placeholder='Код восстановления';recovery.required=true;recovery.autocomplete='one-time-code';next.type='password';next.placeholder='Новый пароль (минимум 8 символов)';next.minLength=8;next.maxLength=72;next.required=true;next.autocomplete='new-password';submit.className='main';back.type='button';back.onclick=()=>lock();reset.append(game,recovery,next,submit);reset.onsubmit=async ev=>{ev.preventDefault();submit.disabled=true;try{const{data,error}=await supabase.createClient(URL_DB,KEY,CLIENT_OPTIONS).rpc('reset_camp_password',{p_game_id:game.value.trim(),p_recovery_code:recovery.value.trim(),p_new_password:next.value});if(error)throw error;if(data!==true)throw new Error('Не удалось подтвердить код. Проверьте ID и код восстановления; после нескольких ошибок вход временно блокируется.');say('Пароль обновлён. Теперь войдите с новым паролем.');lock()}catch(err){say(err?.message||'Не удалось восстановить пароль.')}finally{submit.disabled=false}};m.replaceChildren(el('h3','Восстановление пароля'),el('p','Введите игровой ID, сохранённый код восстановления и новый пароль.'),reset,back,$('#status'));game.focus()};m.replaceChildren(el('h3',t('Вход в Syndicate')),f,forgot,el('p',t('Есть приглашение? Вставьте ссылку ниже.')),paste(),$('#status'));
};

if(!code){lock();window.dispatchEvent(new Event('syndicate:app-ready'))}
else{
const db=supabase.createClient(URL_DB,KEY,CLIENT_OPTIONS);window.hubDb=db;
let mentionCache;
let lightTick=null,memberStats=null,memberStatsAt=0,frameStats=null,frameStatsAt=0,earnedFrames=null,netError=false,seen='',timer,data0;const cache={},ready={};
const photo=id=>{const i=el('img');i.alt='';if(ready[id]){i.src=ready[id];return i}cache[id]=cache[id]||db.rpc('api',{p_code:code,p_action:'img',p_data:{id}}).then(r=>{if(r.error){delete cache[id];return''}return r.data});cache[id].then(src=>{const log=$('#log'),end=log.scrollHeight-log.scrollTop-log.clientHeight<60;i.onload=()=>{if(end)log.scrollTop=1e9};if(/^data:image\/jpeg;base64,/.test(src))i.src=ready[id]=src});return i};
let vsAvatarCache=null,vsAvatarLoaded=false,vsAvatarPromise=null;
let vsDeliveryDay='',vsDeliveryBusy=false,vsDeliveryLastTry=0;
const maybeDeliverVsBroadcast=()=>{const chat=$('#chat');if(!chat||chat.hidden||document.getElementById('dm'))return;const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());if(vsDeliveryDay===day||vsDeliveryBusy||Date.now()-vsDeliveryLastTry<30000)return;vsDeliveryBusy=true;vsDeliveryLastTry=Date.now();db.rpc('vs_deliver_pending',{p_code:code}).then(({data,error})=>{if(error)throw error;if(data?.status==='delivered'||data?.status==='already_sent')vsDeliveryDay=day}).catch(err=>{console.warn('VS private delivery:',err?.message||err)}).finally(()=>{vsDeliveryBusy=false})};
let cachedHomeState=null;
function saveHomeSnapshot(d){
  if(!seen||seen===cachedHomeState)return;
  try{
    if(localStorage.getItem('code')!==code)return;
    localStorage.setItem('homeCache',JSON.stringify({c:code,d:{...d,vs_avatar:null}}));
    cachedHomeState=seen;
  }catch{}
}
let appRequest=0,appApplied=0;
const api=async(action='load',data={})=>{
  const request=++appRequest;
  // Fetch the optional VS avatar alongside the main payload instead of adding a serial network round-trip.
  if(!vsAvatarLoaded&&!vsAvatarPromise)vsAvatarPromise=db.rpc('vs_bot_avatar',{p_code:code});
  const{data:d,error}=await db.rpc('api',{p_code:code,p_action:action,p_data:data});
  if(!error&&action!=='img')window.Polls?.sync(db,code);
  if(error){
    if(action==='load')window.dispatchEvent(new Event('syndicate:app-ready'));
    if(error.message==='invite'){localStorage.removeItem('homeCache');clearInterval(timer);localStorage.removeItem('code');sessionStorage.removeItem('code');lock()}
    else if(error.message!=='taken'){netError=true;say(t('Не получилось')+': '+error.message)}
    throw error;
  }
  if(!vsAvatarLoaded&&vsAvatarPromise)Promise.resolve(vsAvatarPromise).then(v=>{if(!v.error){vsAvatarCache=v.data;vsAvatarLoaded=true}vsAvatarPromise=null},()=>{vsAvatarPromise=null});
  // A load started before a newer snapshot can arrive late after network recovery.
  if(action==='load'&&request<appApplied){
    window.dispatchEvent(new Event('syndicate:app-ready'));return d;
  }
  d.vs_avatar=vsAvatarCache;
  if(netError){netError=false;say()}try{render(d);if(action!=='img')appApplied=Math.max(appApplied,request)}finally{if(action==='load')window.dispatchEvent(new Event('syndicate:app-ready'))}if(action==='load'&&data0===d)saveHomeSnapshot(d);
  maybeDeliverVsBroadcast();return d;
};
const btn=(text,fn,sure)=>{const b=el('button',text);b.onclick=()=>{if(sure&&!b.dataset.s){b.dataset.s=1;b.textContent=t('Точно?');return}fn()};return b};
const vsDays=[['Понедельник',1],['Вторник',2],['Среда',3],['Четверг',4],['Пятница',5],['Суббота',6]];
let vsScheduleCache=[];

function memberRank(d,nick,person){
  const ranks=d.ranks||{};
  let value=Object.prototype.hasOwnProperty.call(ranks,nick)?ranks[nick]:undefined;
  if(value===undefined){
    const key=Object.keys(ranks).find(k=>String(k).trim().toLocaleLowerCase()===String(nick).trim().toLocaleLowerCase());
    if(key!==undefined)value=ranks[key];
  }
  if(value===undefined||value===null||value==='')value=person?.rank??person?.role;
  if((value===undefined||value===null||value==='')&&d.owner===true&&nick===d.nick)value=5;
  if(typeof value==='object'&&value!==null)value=value.rank??value.value??value.role;
  const match=String(value??'').match(/[1-5]/);
  return match?Number(match[0]):null;
}
let rosterArm=null;
/* уведомление о повышении: сравниваем с рангом, который этот телефон видел в прошлый раз */
function rankNotice(d){
  if(!d.nick)return;const rank=memberRank(d,d.nick,(d.people||[]).find(p=>p.nick===d.nick));if(!rank)return;
  const key='myRank:'+d.nick;let old=0;
  try{old=+localStorage.getItem(key);localStorage.setItem(key,rank)}catch(_){return}
  if(!old||rank<=old)return;
  document.getElementById('rankNotice')?.remove();
  const box=el('div');box.id='rankNotice';box.setAttribute('role','alertdialog');const card=el('div');
  const ok=el('button','Отлично');ok.type='button';ok.onclick=()=>box.remove();
  card.append(el('b','🎉 Вас повысили!'),el('p',rank===5?'Теперь вы глава союза.':'Ваш новый ранг: Р'+rank),ok);box.append(card);document.body.append(box);
}
function rankCell(d,row,person,rank){
const cell=el('div');cell.className='roster-cell';cell.append(row);
if(d.owner!==true||person.nick===d.nick||person.nick==='VS')return cell;
const bar=el('div');bar.className='rank-actions';
for(const to of [4,3,2,1]){
if(to===rank)continue;
const sign=to>rank?'▲':'▼',word=(to>rank?'Повысить':'Понизить')+' до Р'+to;
const armed=rosterArm&&rosterArm.nick===person.nick&&rosterArm.to===to&&Date.now()<rosterArm.until;
const b=el('button',armed?'✓ В Р'+to+'?':sign+' '+word);b.type='button';b.className=(to>rank?'up':'down')+(armed?' armed':'');
b.onclick=()=>{
if(!(rosterArm&&rosterArm.nick===person.nick&&rosterArm.to===to&&Date.now()<rosterArm.until)){
rosterArm={nick:person.nick,to,until:Date.now()+4000};
bar.querySelectorAll('button').forEach(x=>{x.classList.remove('armed');x.textContent=x.dataset.label});
b.classList.add('armed');b.textContent='✓ В Р'+to+'?';
setTimeout(()=>{if(b.classList.contains('armed')&&(!rosterArm||Date.now()>=rosterArm.until)){b.classList.remove('armed');b.textContent=b.dataset.label}},4100);return;
}
rosterArm=null;bar.querySelectorAll('button').forEach(x=>x.disabled=true);
api('rank',{id:person.nick,rank:to}).then(()=>bar.onDone?.()).catch(()=>{bar.querySelectorAll('button').forEach(x=>x.disabled=false);b.classList.remove('armed');b.textContent='Не вышло, ещё раз'});
};
b.dataset.label=sign+' '+word;bar.append(b);
}
cell.append(bar);return cell;
}
function renderRoster(d){
  const root=$('#rosterList');if(!root)return;
  const search=$('#rosterSearch'),presence=$('#rosterPresence');
  if(search&&!search.dataset.bound){
    search.dataset.bound='1';search.addEventListener('input',()=>filterRoster());
    search.closest('.roster-tools')?.addEventListener('change',e=>filterRoster(e.target.id==='rosterRank'));
  }
  // Preserve expanded rank groups and search/filter state during five-second refreshes.
  const expanded=new Set([...root.querySelectorAll('.roster-rank[open]')].map(section=>section.dataset.rank));
  const people=Array.isArray(d.people)?d.people:[];
  const ranks=d.ranks||{},frames=d.frames||{};
  const ranked=people.map(p=>({...p,rank:memberRank(d,p.nick,p)??1}));
  if(!root.childElementCount){
    const firstRank=[4,3,2,1].find(rank=>ranked.some(person=>person.rank===rank));
    if(firstRank)expanded.add(String(firstRank));
  }
  const leaders=ranked.filter(p=>p.rank===5).sort((a,b)=>a.nick.localeCompare(b.nick,'ru'));
  const leaderBox=el('div');leaderBox.className='roster-leaders';
  for(const person of leaders){
    const card=el('button');card.type='button';card.className='roster-leader roster-entry';
    card.dataset.nick=person.nick;card.dataset.online=person.online?'1':'0';
    const avatar=el('div');avatar.className='ava roster-avatar'+(frames[person.nick]?' f-'+frames[person.nick]:'');
    if(person.nick==='VS')applyVsAvatar(avatar,d.vs_avatar||person.avatar);else avatar.append(person.avatar?photo(person.avatar):el('span',[...person.nick][0]?.toUpperCase()||'?'));
    const title=el('strong',person.nick),role=el('small','Глава союза');
    const status=el('small',person.online?'● В СЕТИ':'○ НЕ В СЕТИ');status.className='roster-leader-status '+(person.online?'roster-online':'roster-offline');
    card.append(avatar,title,role,status);card.onclick=()=>openMemberProfile(person.nick);leaderBox.append(card);
  }
  if(!leaders.length)leaderBox.append(el('p','Глава союза пока не отображается.'));
  const groups=el('div');groups.className='roster-groups';
  for(const rank of [4,3,2,1]){
    const members=ranked.filter(p=>p.rank===rank).sort((a,b)=>a.nick.localeCompare(b.nick,'ru'));
    const section=el('details');section.className='roster-rank';section.dataset.rank=String(rank);section.open=expanded.has(String(rank));
    const summary=el('summary');summary.append(el('span','Р'+rank),el('small',members.length+' '+(members.length===1?'участник':members.length>=2&&members.length<=4?'участника':'участников')+' · в сети '+members.filter(p=>p.online).length));
    const list=el('div');list.className='roster-list';
    for(const person of members){
      const row=el('button');row.type='button';row.className='roster-person roster-entry';
      row.dataset.nick=person.nick;row.dataset.online=person.online?'1':'0';
      const avatar=el('div');avatar.className='ava roster-avatar'+(frames[person.nick]?' f-'+frames[person.nick]:'');
      if(person.nick==='VS')applyVsAvatar(avatar,d.vs_avatar||person.avatar);else avatar.append(person.avatar?photo(person.avatar):el('span',[...person.nick][0]?.toUpperCase()||'?'));
      const info=el('span');info.className='roster-person-info';
      const nickname=el('strong',person.nick);if(person.nick===d.nick)nickname.classList.add('is-current-user');
      const meta=el('small');meta.className=person.online?'roster-online':'roster-offline';
      meta.append(el('i',person.online?'●':'○'),' ',person.online?'В сети':seenEl(person.nick,'В сети','Не в сети'));
      info.append(nickname,meta);
      const gid=el('small');gid.className='roster-id';gid.dataset.nick=person.nick;showId(gid,person.game_id);info.append(gid);
      row.append(avatar,info);row.onclick=()=>openMemberProfile(person.nick);
      const cell=rankCell(d,row,person,rank);
      if(person.nick!==d.nick){const w=el('button','✉️');w.type='button';w.className='roster-write';w.setAttribute('aria-label','Написать: '+person.nick);w.onclick=()=>openDm(person.nick);cell.append(w)}
      list.append(cell);
    }
    if(!members.length)list.append(el('small','Пока нет участников этого ранга.'));
    section.append(summary,list);groups.append(section);
  }
  root.replaceChildren(leaderBox,groups);
  if(d.owner===true){
    const inv=el('button');inv.innerHTML='<svg class="line-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';inv.append(el('span','Пригласить'));inv.type='button';inv.className='roster-invite';
    inv.onclick=()=>{document.querySelector('nav button[data-t="adm"]')?.click();window.scrollTo(0,0)};root.append(inv);
    if(presence&&!presence.querySelector('[value=away]')){const o=el('option','Не заходили 3+ дня');o.value='away';presence.append(o)}
  }else presence?.querySelector('[value=away]')?.remove();
  const online=ranked.filter(p=>p.online).length;
  $('#rosterTotal').textContent=String(ranked.length);
  $('#rosterOnline').textContent=String(online);
  filterRoster();
}
const gameIds=new Map();
function showId(x,id){if(id)gameIds.set(x.dataset.nick,String(id));const v=gameIds.get(x.dataset.nick);x.textContent=v?'ID: '+v:'';if(v===undefined)idWatcher.observe(x)}
/* ID подгружаем только для тех, кто виден на экране, по одному разу */
const idWatcher=new IntersectionObserver(list=>list.forEach(async({target:x,isIntersecting})=>{
  if(!isIntersecting)return;idWatcher.unobserve(x);const nick=x.dataset.nick;
  if(!gameIds.has(nick)){gameIds.set(nick,'');
    try{const{data,error}=await db.rpc('profile_api',{p_code:code,p_action:'load',p_target:nick});if(error)throw error;gameIds.set(nick,String(data.profile.game_id||''))}catch(_){gameIds.delete(nick);return}}
  document.querySelectorAll('.roster-id').forEach(y=>{const v=gameIds.get(y.dataset.nick);if(v)y.textContent='ID: '+v})}));
function filterRoster(openRank=false){
  const root=$('#rosterList');if(!root)return;
  const query=($('#rosterSearch')?.value||'').trim().toLocaleLowerCase('ru');
  const mode=$('#rosterPresence')?.value||'all',rank=$('#rosterRank')?.value||'all';
  let visible=0;
  root.querySelectorAll('.roster-entry').forEach(row=>{
    const matchesName=(row.dataset.nick||'').toLocaleLowerCase('ru').includes(query);
    const last=mode==='away'?Date.parse(seenMap[row.dataset.nick]||''):0;
    const matchesPresence=mode==='all'||(mode==='online'?row.dataset.online==='1':row.dataset.online!=='1'&&(mode!=='away'||Date.now()-last>=3*864e5));
    const rankMatches=rank==='all'||rank===(row.closest('.roster-rank')?.dataset.rank||'5');
    const show=matchesName&&matchesPresence&&rankMatches;row.hidden=!show;const cell=row.closest('.roster-cell');if(cell)cell.hidden=!show;if(show)visible++;
  });
  root.querySelectorAll('.roster-rank').forEach(section=>{
    const hasVisible=[...section.querySelectorAll('.roster-entry')].some(row=>!row.hidden);
    section.hidden=!hasVisible;
    if(hasVisible&&(query||mode!=='all'||(openRank&&rank!=='all')))section.open=true;
  });
  const leaders=root.querySelector('.roster-leaders');
  if(leaders)leaders.hidden=(rank!=='all'&&rank!=='5')||!([...leaders.querySelectorAll('.roster-entry')].some(row=>!row.hidden)||!leaders.querySelector('.roster-entry'));
  $('#rosterEmpty').hidden=visible>0;
}
function renderVs(d){
  vsScheduleCache=Array.isArray(d.vs_schedule)?d.vs_schedule:[];
  const feed=$('#vsList');feed.replaceChildren();
  if(d.vs_today){
    const card=el('article'),heading=el('h3',d.vs_today.title||'VS');
    const body=el('p',d.vs_today.body||'');body.style.whiteSpace='pre-wrap';
    card.append(heading,body,el('small','Расписание обновляется ежедневно в 00:00 по Москве.'));
    feed.append(card);
  }else{
    const card=el('article');
    card.append(el('h3','Расписание на сегодня'),el('p','На воскресенье расписание пока не добавлено.'));
    feed.append(card);
  }
  const admin=$('#vsAdmin');admin.hidden=!(d.admin||d.owner);
  let avatarButton=$('#vsAvatarChange');
  if(d.owner===true){
    if(!avatarButton){avatarButton=el('button','🖼️ Изменить аватар бота VS');avatarButton.type='button';avatarButton.id='vsAvatarChange';avatarButton.className='vs-publish';avatarButton.onclick=()=>$('#vsAvatarFile')?.click();admin.insertBefore(avatarButton,admin.firstChild.nextSibling)}
    avatarButton.hidden=false;
  }else if(avatarButton){avatarButton.hidden=true}
  if(!d.admin)return;
  const form=$('#vsEditor'),day=$('#vsEditDay'),chosen=form.dataset.loadedDay?Number(day.value):(Number(d.vs_today?.weekday)||1);
  if(!form.dataset.dirty||form.dataset.loadedDay!==String(chosen)){
    const row=vsScheduleCache.find(x=>Number(x.weekday)===chosen);
    day.value=String(chosen);
    $('#vsEditTitle').value=row?.title||'';
    $('#vsEditBody').value=row?.body||'';
    form.dataset.loadedDay=String(chosen);form.dataset.dirty='';
  }
}
function showFirstNickGate(){
  if(document.getElementById('firstNickGate'))return;
  const gate=el('div');gate.id='firstNickGate';
  const card=el('form');card.className='first-nick-card';
  card.append(el('h2','Добро пожаловать в Syndicate'),el('p','Придумайте ник. Он будет отображаться в профиле и чатах.'));
  const input=el('input');input.name='nick';input.placeholder='Ваш ник';input.required=true;input.minLength=2;input.maxLength=24;input.autocomplete='nickname';
  const submit=el('button','Сохранить ник');submit.className='main';card.append(input,submit);
  card.onsubmit=async e=>{e.preventDefault();submit.disabled=true;try{await api('profile',{nick:input.value.trim()});}catch(err){say(err?.message==='taken'?'Этот ник уже занят.':'Не удалось сохранить ник: '+(err?.message||''));}finally{submit.disabled=false}};
  gate.append(card);document.body.append(gate);input.focus();
}
const FRAME_TTL=5*60*1000;
/* просроченные карточки убираем и без новых данных с сервера, вместе с опустевшей датой */
let expiryTimer;
function expireFrames(){
  clearTimeout(expiryTimer);
  const log=$('#log');if(!log)return;
  let nextExpiry=Infinity,gone=false;
  const now=Date.now();
  for(const row of log.querySelectorAll('.msg[data-expires]')){
    const at=Number(row.dataset.expires);
    if(at<=now){row.remove();gone=true}
    else if(at<nextExpiry)nextExpiry=at;
  }
  if(gone)for(const day of log.querySelectorAll('.day')){
    const next=day.nextElementSibling;
    if(!next||next.classList.contains('day'))day.remove();
  }
  if(Number.isFinite(nextExpiry))expiryTimer=setTimeout(expireFrames,Math.min(nextExpiry-now,2147483647));
}
// Сохраняем узлы неизменённых сообщений. Повторная вставка в DOM прерывает плеер.
function syncChatRows(box,rows){
  const keep=new Set(rows);
  for(const node of Array.from(box.childNodes))if(!keep.has(node))node.remove();
  let next=box.firstChild;
  for(let i=0;i<rows.length;){
    const row=rows[i++];
    if(row===next){next=next.nextSibling;continue}
    if(row.parentNode===box){box.insertBefore(row,next);continue}
    const batch=document.createDocumentFragment();
    batch.append(row);
    while(i<rows.length&&rows[i].parentNode!==box)batch.append(rows[i++]);
    box.insertBefore(batch,next);
  }
}
function chatIndex(box){
  const messages=new Map(),days=new Map();
  for(const row of box.children){
    if(row.dataset.id)messages.set(row.dataset.id,row);
    else if(row.dataset.day)days.set(row.dataset.day,row);
  }
  return {messages,days};
}
function chatDay(index,date,lang){
  const key=lang+':'+date.toDateString();
  if(index.days.has(key))return index.days.get(key);
  const sep=el('div',date.toLocaleDateString(lang,{day:'numeric',month:'long'}));
  sep.className='day';sep.dataset.day=key;
  return sep;
}
function render(d){
  if(String(d.nick||'').startsWith('__pending__')){showFirstNickGate();return}
  document.getElementById('firstNickGate')?.remove();
  data0=d; // Refresh current member data before private messages are painted.
  // Данные не изменились: экран не перестраиваем, только лёгкие обновления
  const state=JSON.stringify({...d,code:0});
  if(lightTick&&seen&&state===seen){lightTick(d);return}
  $('#myAch').onclick=()=>openMemberProfile(data0.nick);
  const frames=d.frames||{},got=d.mine||[],isFrameTestOwner=String(d.game_id||'')==='25121335';
  
  const frameCatalog=[
    ['spark','Искра','Первое сообщение в общем чате','✨'],
    ['silver','Серебряный знак','50 сообщений в общем чате','⚔️'],
    ['gold','Золотая корона','100 сообщений в общем чате','👑'],
    ['royal','Королевская печать','250 сообщений в общем чате','♛'],
    ['legend','Легенда союза','500 сообщений в общем чате','🏅'],
    ['neon','Неоновый импульс','10 отправленных изображений','📸'],
    ['prism','Призма','25 отправленных изображений','💎'],
    ['aurora','Северное сияние','50 отправленных изображений','🌌'],
    ['zombie','Зомби-режим','7 сообщений с 🧟','🧟'],
    ['undead','Повелитель нежити','25 сообщений с 🧟','☠️'],
    ['moon','Ночной дозор','Сообщение в чате с 02:00 до 04:59 МСК','🌙'],
    ['frost','Ледяной боец','Участие в 5 событиях','❄️'],
    ['storm','Гроза событий','Участие в 10 событиях','⚡'],
    ['titan','Титан союза','Участие в 20 событиях','🛡️']
  ];
  if(isFrameTestOwner)frameCatalog.push(['test','Божественная','Только для владельца','👑']);
  if(got.includes('tester')||isFrameTestOwner)frameCatalog.push(['tester','Лучшему тестировщику','Лучшему тестировщику','🐞']);
  if(window.FrameReveal)FrameReveal.sync(String(d.game_id||d.nick||''),got,frameCatalog,{use:id=>api('frame',{frame:id}),t});else if(earnedFrames!==null){const fresh=got.filter(id=>!earnedFrames.includes(id));if(fresh.length){const meta=frameCatalog.find(x=>x[0]===fresh[0]);if(meta){showFrameUnlockToast(meta[1],meta[2],meta[3],fresh.length-1);beep(660,880,1100,1320)}}}earnedFrames=[...got];
  const frameTestControls=[];
  if(isFrameTestOwner){const pick=el('select'),show=el('button','🧪 Посмотреть получение рамки');pick.setAttribute('aria-label','Рамка для тестового показа');for(const[id,name]of frameCatalog){const o=el('option',name);o.value=id;pick.append(o)}pick.value=window.frameTestPick||'legend';pick.onchange=()=>{window.frameTestPick=pick.value};pick.style.marginBottom=show.style.marginBottom='10px';show.type='button';show.className='frames-open';show.onclick=()=>{const m=frameCatalog.find(x=>x[0]===pick.value);window.FrameReveal?.preview(m[0],m[1],'Тестовый запуск. Прогресс и рамка не меняются.')};frameTestControls.push(pick,show)}
  const frameItems=frameCatalog.map(([id,name,goal,icon])=>{
    const open=isFrameTestOwner||got.includes(id),selected=frames[d.nick]===id,item=el('div');item.className='frame-item '+(open?'unlocked':'locked');
    const b=el('button',open?'':'🔒');b.type='button';b.disabled=!open;b.className='fr'+(open?' f-'+id:' locked-frame')+(selected?' sel':'');b.title=open?(selected?'Нажми, чтобы снять рамку':'Нажми, чтобы установить рамку'):'Пока закрыта';
    b.onclick=()=>api('frame',{frame:selected?null:id});
    const info=el('div');info.className='frame-info';info.append(el('strong',name),el('small',(isFrameTestOwner||open)?goal:'Секретное достижение'),el('small',open?(selected?'✓ Установлена':'✓ Открыта'):'🔒 Секретная'));
    item.append(b,info);
    if(selected)item.classList.add('equipped');item.onclick=e=>{if(open&&!e.target.closest('button'))b.click()};return item;
  });
  const profileTrophies=frameCatalog.filter(([id])=>got.includes(id)&&id!=='test').slice(-3).reverse().map(([id,name,,icon])=>({id,name,icon}));
  if(JSON.stringify(window.syndicateProfileTrophies)!==JSON.stringify(profileTrophies)){
    window.syndicateProfileTrophies=profileTrophies;
    window.dispatchEvent(new Event('syndicate:profile-trophies'));
  }
  const total=frameCatalog.filter(x=>x[0]!=='test').length,have=frameCatalog.filter(x=>x[0]!=='test'&&got.includes(x[0])).length,progress=el('div'),bar=el('progress');progress.className='frames-progress';bar.max=total;bar.value=have;progress.append(el('span','Открыто '+have+' из '+total),bar);
  // Витрина сверху: как рамка выглядит на вас прямо сейчас
  const worn=frameCatalog.find(x=>x[0]===frames[d.nick]),me=(d.people||[]).find(p=>p.nick===d.nick),hero=el('div'),heroAva=el('div'),heroText=el('div');
  hero.className='frames-hero';heroAva.className='ava'+(worn?' f-'+worn[0]:'');heroAva.append(me?.avatar?photo(me.avatar):el('span',[...String(d.nick||'?')][0].toUpperCase()));
  heroText.className='frames-hero-text';heroText.append(el('small','Сейчас на вас'),el('strong',worn?worn[1]:'Без рамки'));
  if(worn){const off=el('button','Снять');off.type='button';off.onclick=()=>api('frame',{frame:null});heroText.append(off)}
  hero.append(heroAva,heroText,progress);
  // Прогресс до следующей рамки: счётчики приходят из frame_progress
  const tracks={'Чат':['msg',[['spark',1],['silver',50],['gold',100],['royal',250],['legend',500]],'Напишите в чат, чтобы получить рамку'],'Фото':['photo',[['neon',10],['prism',25],['aurora',50]],'Отправьте фото, чтобы получить рамку'],'События':['events',[['frost',5],['storm',10],['titan',20]],'Напишите в чат, чтобы получить рамку']},nextBoxes=[];
  const paintNext=()=>{if(!frameStats)return;for(const[box,[key,steps,hint]]of nextBoxes){const goal=steps.find(([id])=>!got.includes(id));if(!goal){box.hidden=true;continue}const value=Number(frameStats[key])||0,line=el('div'),meter=el('progress');meter.max=goal[1];meter.value=Math.min(value,goal[1]);line.append(el('span','Следующая цель'),el('strong',frameCatalog.find(x=>x[0]===goal[0])[1]),el('b',Math.min(value,goal[1])+' / '+goal[1]));box.replaceChildren(line,meter,...(value>=goal[1]?[el('small',hint)]:[]));box.hidden=false}};
  // Разделы по путям получения
  const groups=[['Чат',['spark','silver','gold','royal','legend']],['Фото',['neon','prism','aurora']],['События',['frost','storm','titan']],['Тайные',['zombie','undead','moon']],['Особые',['test','tester']]];
  const byId=new Map(frameCatalog.map((x,i)=>[x[0],frameItems[i]]));
  const sections=groups.flatMap(([title,ids])=>{const list=ids.filter(id=>byId.has(id));if(!list.length)return[];const head=el('h4');head.className='frames-group';head.append(el('span',title),el('b',list.filter(id=>byId.get(id).classList.contains('unlocked')).length+' / '+list.length));let next=[];if(tracks[title]){const box=el('div');box.className='frames-next';box.hidden=true;nextBoxes.push([box,tracks[title]]);next=[box]}return[head,...next,...list.map(id=>byId.get(id))]});
$('#frames').replaceChildren(hero,...sections,...frameTestControls);
  // Главный экран профиля: цифры, подписи и ближайшая рамка
  const paintHome=()=>{
    const num=v=>v==null?'—':String(v),tile=(v,label)=>{const x=el('div');x.append(el('b',v),el('span',label));return x};
    $('#pmStats').replaceChildren(tile(String(Math.max(0,Number(memberStats?.streak)||0)),'Серия дней'),tile(num(frameStats?.msg),'Сообщения'),tile(String(have),'Рамки'));
    $('#pmFrames').textContent=have+' / '+total;
    if(memberStats){const st={...memberStats,likes:me?.likes};$('#pmAch').textContent=ACHIEVEMENTS.reduce((n,[key,,,,steps])=>n+steps.filter(x=>(Number(st[key])||0)>=x).length,0)+' / '+ACHIEVEMENTS.length*3}
    const best=frameStats&&Object.values(tracks).map(([key,steps])=>{const goal=steps.find(([id])=>!got.includes(id));return goal&&{id:goal[0],max:goal[1],value:Math.min(Number(frameStats[key])||0,goal[1])}}).filter(Boolean).sort((a,b)=>b.value/b.max-a.value/a.max)[0];
    const card=$('#pmNext');card.hidden=!best;
    if(best){const line=el('span'),meter=el('progress');meter.max=best.max;meter.value=best.value;line.append(el('small','Следующая цель'),el('strong',frameCatalog.find(x=>x[0]===best.id)[1]),el('b',best.value+' / '+best.max));card.replaceChildren(line,meter);card.onclick=()=>$('#openFrames').click()}
  };
  paintNext();paintHome();
  const loadStats=()=>{
  if(Date.now()-memberStatsAt>60000){memberStatsAt=Date.now();db.rpc('member_stats',{p_code:code,p_nick:d.nick}).then(r=>{if(r.error){memberStatsAt=0;console.warn('member_stats:',r.error);return}memberStats=r.data||{};paintHome()}).catch(err=>{memberStatsAt=0;console.warn('member_stats:',err)})}
  if(Date.now()-frameStatsAt>15000){frameStatsAt=Date.now();db.rpc('frame_progress',{p_code:code}).then(r=>{if(r.error){console.warn('frame_progress:',r.error);return}frameStats=r.data;paintNext();paintHome()})}
  };
  loadStats();
  const countUnread=d=>{const max=Math.max(0,...d.chat.map(m=>m.id));
  if(!$('#chat').hidden&&!document.hidden){localStorage.setItem('seenChat',max);chatN=0}
  else chatN=d.chat.filter(m=>m.id>+(localStorage.getItem('seenChat')||0)&&m.nick!==d.nick&&(mentionsMe(m,d.nick)||m.nick==='🏆 СИСТЕМА')).length;
  paintDm()};
  lightTick=d=>{loadStats();countUnread(d)};
  latestNews=Math.max(0,...d.news.map(n=>n.id));dot();
  const all=d.people||[];
  const leaderNick=Object.keys(d.ranks||{}).find(n=>d.ranks[n]===5)||'—',leader=all.find(p=>p.nick===leaderNick);
  $('#hMe').textContent=leaderNick;
  const homeRank=$('.alliance-rank'),rank=memberRank(d,d.nick,all.find(p=>p.nick===d.nick));
  homeRank.hidden=!rank;
  homeRank.textContent=rank?'Ваш ранг · Р'+rank:'';
  $('#hLeaderAvatar').className='ava'+(frames[leaderNick]?' f-'+frames[leaderNick]:'');$('#hLeaderAvatar').replaceChildren(leader?.avatar?photo(leader.avatar):el('span','👑'));$('#hLeaderAvatar').style.cursor=leader?'pointer':'default';$('#hLeaderAvatar').onclick=()=>{if(leader)openMemberProfile(leader.nick)};
  $('#hMembers').replaceChildren(el('b',String(all.length)),el('span',t('Участники')));
  $('#hOnline').replaceChildren(el('b',String(all.filter(p=>p.online).length)),el('span',t('В сети')));
  renderRoster(d);
  rankNotice(d);
  $('#hNews').replaceChildren(...(d.news[0]?[el('h3',d.news[0].title),el('p',d.news[0].body.slice(0,140))]:[el('p',t('Новостей пока нет.'))]));
  $('.tiles').replaceChildren(...[['dm','Личные'],['faq','FAQ']].map(([id,name])=>{
    const button=el('button'),icon=el('i');
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
    svg.setAttribute('viewBox','0 0 24 24');
    path.setAttribute('d',id==='dm'?'M3 5H21V19H3ZM3 6L12 13 21 6':'M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2M9 9A3 3 0 1 1 13 12Q12 12 12 14M12 17V17.2');
    svg.append(path);icon.append(svg);icon.setAttribute('aria-hidden','true');
    button.append(icon,el('span',t(name)));button.dataset.tile=id;button.type='button';
    button.onclick=()=>{
      if(id==='dm'){dmList();return}
      document.querySelectorAll('main>section').forEach(section=>section.hidden=true);
      $('#faq').hidden=false;setPageTitle('FAQ');document.body.classList.remove('chat');
      document.querySelectorAll('nav button').forEach(tab=>{tab.classList.remove('on');tab.removeAttribute('aria-current')});
    };
    return button;
  }));
  dot();
  const mine=(d.people||[]).find(p=>p.nick===d.nick),nickInput=$('#pf [name=nick]');
  if(nickInput.dataset.saved!==d.nick){nickInput.value=nickInput.dataset.saved=d.nick}
  $('#profileNick').textContent=d.nick||'';
  const profileRank=$('#profileRank');
  profileRank.hidden=!rank;
  profileRank.textContent=rank?'Ранг · Р'+rank:'';
  if(d.game_id)localStorage.setItem('lastAccount',JSON.stringify({gameId:String(d.game_id),nick:String(d.nick||'')}));
  $('#gameIdDisplay').textContent=d.game_id?'ID: '+d.game_id:'';const nickAvailable=Date.parse(d.nick_change_available_at||'')||0,nickWait=nickAvailable-Date.now();nickInput.readOnly=nickWait>0;nickInput.title=nickWait>0?'Смена имени будет доступна '+new Date(nickAvailable).toLocaleString('ru-RU'):'';$('#editNick').disabled=nickWait>0;$('#editNick').title=nickWait>0?'Смена имени будет доступна '+new Date(nickAvailable).toLocaleString('ru-RU'):'Изменить ник';$('#nickCooldown').textContent=nickWait>0?'Имя можно будет изменить '+new Date(nickAvailable).toLocaleString('ru-RU')+'.':'Имя можно менять один раз в 24 часа.';
  $('#ava').className=frames[d.nick]?'f-'+frames[d.nick]:'';$('#ava').replaceChildren(mine&&mine.avatar?photo(mine.avatar):el('i',[...d.nick][0].toUpperCase()));$('#ava').style.cursor='pointer';$('#ava').onclick=()=>openMemberProfile(d.nick);
  $('#if').hidden=$('#me').hidden=!d.owner;if(!d.owner)$('#link').hidden=true;
  const url=c=>location.origin+location.pathname+'#'+c;
  const copy=c=>{navigator.clipboard?.writeText(url(c)).then(()=>say(t('Ссылка скопирована.')),()=>prompt('',url(c)))};
  $('#me').textContent=t('Мой личный вход');$('#me').onclick=()=>{if(confirm('Эта ссылка открывает ваш аккаунт без пароля. Никому её не передавайте. Скопировать?'))copy(code)};
  if(d.join){const box=$('#common');box.replaceChildren(el('h3',t('Общая ссылка-приглашение')),el('p',url('join-'+d.join)),btn(t('Копировать'),()=>copy('join-'+d.join)));if(d.owner)box.append(' ',btn(t('Сменить ссылку'),()=>api('newjoin'),true))}
  $('#common').hidden=!d.join;$('#hqInvite').hidden=!d.join&&!d.owner;
  const people=d.people||[];
  
  notify(d);
  countUnread(d);
  const pinned=d.pinned||d.chat.find(m=>m.pinned);const pinBox=$('#pinnedNotice');if(pinBox){const expanded=pinBox.dataset.pinId===String(pinned?.id)&&pinBox.dataset.expanded==='1';pinBox.hidden=!pinned;pinBox.replaceChildren();if(pinned){pinBox.dataset.pinId=String(pinned.id);pinBox.dataset.expanded=expanded?'1':'0';const weekday=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',weekday:'long'}).format(new Date());const dayName=weekday.charAt(0).toUpperCase()+weekday.slice(1);const head=el('button','Сегодня · VS · '+dayName);head.type='button';head.className='pin-head';const arrow=el('span',expanded?'Свернуть':'Развернуть');arrow.className='pin-arrow';head.append(arrow);head.onclick=()=>{pinBox.dataset.expanded=pinBox.dataset.expanded==='1'?'0':'1';const body=pinBox.querySelector('.pin-body');if(body)body.hidden=pinBox.dataset.expanded!=='1';arrow.textContent=pinBox.dataset.expanded==='1'?'Свернуть':'Развернуть'};const body=el('div');body.className='pin-body';body.hidden=!expanded;body.append(el('div',pinned.body||''),el('small',pinned.nick+' · '+when(pinned.created_at)));if(d.admin){const actions=el('div');actions.className='pin-actions';const unpin=el('button','Открепить');unpin.type='button';unpin.className='pin-unpin';unpin.onclick=()=>{if(confirm('Открепить сообщение?'))api('pin',{id:pinned.id})};actions.append(unpin);body.append(actions)}pinBox.append(head,body)}}
  if(state===seen)return;seen=state;
  const admin=!!(d.admin||d.owner);
  const hqAccess=d.owner===true||memberRank(d,d.nick,(d.people||[]).find(p=>p.nick===d.nick))>=4;
  document.querySelector('[data-t=adm]').hidden=$('#tools').hidden=!hqAccess;
  $('#nf').dataset.allowed=admin?'1':'0';$('#nf').hidden=!admin||!$('#newsTab').classList.contains('on');
  const del=(kind,id)=>btn(t('Удалить'),()=>api('del_'+kind,{id}),true);
  $('#newsList').replaceChildren(...[...d.news].sort((x,y)=>!!y.important-!!x.important).map(n=>{
    const a=el('article');
    a.append(el('h3',n.title),(p=>(p.append(...rich(n.body)),p))(el('p')),...(n.img?[photo(n.img)]:[]),el('small',when(n.created_at)));
    const reactions=el('div');reactions.className='news-reactions';
    for(const emoji of ['👍','❤️','😂','🔥','😮','😢']){
      const r=(n.reactions||[]).find(x=>x.emoji===emoji),b=el('button',emoji+(r?' '+r.n:''));
      b.type='button';if(r&&r.my)b.className='my';
      b.onclick=()=>api('news_react',{id:n.id,emoji}).catch(()=>{});
      reactions.append(b);
    }
    if(n.poll)a.insertBefore(window.Polls?.slot(n.id)||el('div'),a.querySelector('small'));
    a.append(reactions);
    const comments=el('div');comments.className='news-comments';
    comments.append(el('strong',t('Комментарии')));
    for(const c of (n.comments||[])){
      const line=el('div');line.className='news-comment';
      const who=el('b',c.nick+' ');
      line.append(who,el('span',c.body),el('small',' · '+when(c.created_at)));
      if(d.admin||d.owner){let timer=null,x0=0,y0=0,asking=false;
        const stop=()=>{clearTimeout(timer);timer=null};
        const ask=async()=>{stop();if(asking)return;asking=true;
          if(confirm('Удалить этот комментарий?')){const{error}=await db.rpc('delete_news_comment',{p_code:code,p_id:c.id});
            if(error)say('Не удалось удалить комментарий: '+error.message);else line.remove()}
          setTimeout(()=>{asking=false},700)};
        line.classList.add('can-del');
        const del=el('button','Удалить');del.type='button';del.className='news-comment-del';del.onclick=e=>{e.stopPropagation();ask()};line.append(del);
        line.addEventListener('touchstart',e=>{stop();if(e.target.closest('button'))return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;timer=setTimeout(ask,500)},{passive:true});
        line.addEventListener('touchmove',e=>{if(Math.abs(e.touches[0].clientX-x0)>10||Math.abs(e.touches[0].clientY-y0)>10)stop()},{passive:true});
        line.addEventListener('touchend',stop);line.addEventListener('touchcancel',stop);
        line.oncontextmenu=e=>{e.preventDefault();ask()}}
      line.dataset.cid=c.id;
      comments.append(line);
    }
    {const lines=[...comments.querySelectorAll('.news-comment')];if(lines.length>4){const open=window.openComments||(window.openComments=new Set()),key=String(n.id);
      const toggle=el('button');toggle.type='button';toggle.className='news-more';
      const paint=()=>{const all=open.has(key);lines.slice(0,-1).forEach(x=>{x.hidden=!all});toggle.textContent=all?'Свернуть':'Показать ещё '+(lines.length-1)};
      toggle.onclick=()=>{open.has(key)?open.delete(key):open.add(key);paint()};lines[0].before(toggle);paint()}}
    const form=el('form');form.className='news-comment-form';
    const input=el('input');input.placeholder=t('Написать комментарий…');input.maxLength=1000;input.required=true;
    const send=el('button',t('Отправить'));send.type='submit';send.className='main';
    form.append(input,send);
    form.onsubmit=e=>{e.preventDefault();const body=input.value.trim();if(!body)return;send.disabled=true;api('news_comment',{id:n.id,body}).then(()=>{input.value=''}).catch(()=>{}).finally(()=>{send.disabled=false})};
    comments.append(form);a.append(comments);
    if(admin){const edit=el('button','✎');edit.type='button';edit.className='news-edit-icon';edit.title='Редактировать новость';edit.setAttribute('aria-label','Редактировать новость');edit.onclick=()=>{const f=$('#nf');f.dataset.editId=String(n.id);f.elements.title.value=n.title;f.elements.body.value=n.body;f.querySelector('.main').textContent='Сохранить изменения';$('#newsCancelEdit').hidden=false;f.scrollIntoView({behavior:'smooth',block:'center'});f.elements.title.focus();say('Редактирование новости №'+n.id)};const trash=btn('🗑',()=>api('del_news',{id:n.id}),true);trash.type='button';trash.className='news-delete-icon';trash.title='Удалить новость';trash.setAttribute('aria-label','Удалить новость');a.append(edit,trash);}
    window.News?.decorate(a,n,d,{photo,when,t,important:(id,on)=>db.rpc('news_important',{p_code:code,p_id:id,p_on:on}).then(r=>{if(r.error){say('Не удалось изменить отметку');return false}seen='';api().catch(()=>{});return true})});
    return a
  }));
  if(!d.news.length)$('#newsList').textContent=t('Новостей пока нет.');
  window.News?.markRead(d.news);
  renderVs(d);
  const showChatMessageMenu=(m,body,canEdit,canDelete)=>{holdBuzz();
    document.querySelector('.chat-message-menu')?.remove();
    const overlay=el('div');overlay.className='chat-message-menu';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
    const card=el('div');card.className='chat-message-menu-card';
    const title=el('strong','Действия с сообщением');card.append(title);
    const close=()=>overlay.remove();
    const copy=el('button','⧉  Копировать сообщение');copy.type='button';
    copy.onclick=async()=>{
      const value=String(body||'');if(!value)return;
      try{
        if(!navigator.clipboard?.writeText)throw new Error('clipboard');
        await navigator.clipboard.writeText(value);close();say('Сообщение скопировано');
      }catch(_){
        const area=el('textarea');area.value=value;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();
        const ok=document.execCommand('copy');area.remove();
        if(ok){close();say('Сообщение скопировано')}else say('Не удалось скопировать сообщение');
      }
    };
    card.append(copy);
    const forward=el('button','↗  Переслать сообщение');forward.type='button';forward.className='chat-message-menu-action';
    forward.onclick=()=>{close();openForwardSheet(m.img?{photo:m.img,caption:body==='📷'?'':body}:(m.body||body),m.nick)};card.append(forward);
    if(window.SyndicateSaved?.available()&&m.id!=null){
      const saved=window.SyndicateSaved.has(m.id),mark=el('button');mark.type='button';mark.className='chat-message-menu-action saved-menu-action';
      mark.append(saved?'Убрать из закладок':'В закладки');
      mark.onclick=()=>{if(window.SyndicateSaved.toggle(m.id))close()};
      card.append(mark);
    }
    if(admin){
      const pin=el('button',(m.pinned?'📌  Открепить сообщение':'📌  Закрепить сообщение'));pin.type='button';pin.className='chat-message-menu-action';
      pin.onclick=async()=>{pin.disabled=true;close();try{await api('pin',{id:Number(m.id)});say(m.pinned?'Сообщение откреплено':'Сообщение закреплено')}catch(err){say('Не удалось изменить закрепление: '+(err?.message||err))}};
      card.append(pin);
    }
    const cancel=el('button','Отмена');cancel.type='button';cancel.onclick=close;
    if(canEdit){
      const edit=el('button','✎  Редактировать');edit.type='button';edit.className='chat-message-menu-action';
      edit.onclick=()=>{
        close();const f=$('#cf'),input=f?.elements.body,button=f?.querySelector('.main');if(!f||!input||!button)return;
        if(button.disabled)return;if(!f.dataset.editId)chatBeforeEdit=input.value;clearChatEdit();setReply(null);f.dataset.editId=String(m.id);f.dataset.editQuote=((m.body||'').match(/^↩ .*\n/)||[''])[0];input.value=body;input.placeholder='Редактирование сообщения…';button.textContent='✓';
        const notice=el('div'),label=el('small','✎ Редактирование сообщения'),cancel=el('button','Отмена');notice.id='chatEditNotice';notice.className='chat-edit-indicator';cancel.type='button';cancel.onclick=()=>{if(button.disabled)return;clearChatEdit();input.value=chatBeforeEdit;chatBeforeEdit='';input.focus()};notice.append(label,cancel);f.insertBefore(notice,f.querySelector('.row'));input.focus();input.setSelectionRange(input.value.length,input.value.length);
      };
      card.append(edit);
    }
    if(canDelete){
      const remove=el('button','⌫  Удалить сообщение');remove.type='button';remove.className='chat-message-menu-delete';
      remove.onclick=async()=>{if(!confirm('Удалить это сообщение?'))return;remove.disabled=true;try{await api('delete_chat',{id:m.id});close()}catch(err){remove.disabled=false;say('Не удалось удалить сообщение: '+(err?.message||err))}};
      card.append(remove);
    }
    card.append(cancel);overlay.append(card);
    compactMenu(card,overlay,()=>{const replyText=m.img&&body==='📷'?'📷':body;setReply({nick:m.nick,text:replyText});const input=$('#cf [name=body]');if(input){input.focus();input.setSelectionRange(input.value.length,input.value.length)}});
    const mark=card.querySelector('.saved-menu-action');if(mark&&window.SyndicateIcon)mark.prepend(window.SyndicateIcon(window.SyndicateSaved.has(m.id)?'BookmarkCheck':'Bookmark',19));
    overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
    document.addEventListener('keydown',function onKey(e){if(e.key==='Escape'){close();document.removeEventListener('keydown',onKey)}},{once:true});
    document.body.append(overlay);
  };
  const log=$('#log'),bottom=log.scrollHeight-log.scrollTop-log.clientHeight<60;
  const index=chatIndex(log),byNick=new Map(people.map(person=>[person.nick,person]));
  const reactionsById=new Map();
  for(const reaction of d.reacts||[]){
    if(!reactionsById.has(reaction.id))reactionsById.set(reaction.id,[]);
    reactionsById.get(reaction.id).push(reaction);
  }
  let day='';
  const renderedChat=d.chat.flatMap(m=>{
    const out=[],date=new Date(m.created_at),key=date.toDateString(),mine=m.nick===d.nick,system=m.nick==='🏆 СИСТЕМА';
    // объявление о новой рамке висит в ленте 5 минут
    const expires=system&&/открыл\S* рамку «/.test(m.body)?+date+FRAME_TTL:0;
    if(expires&&Date.now()>=expires)return out;
    if(key!==day){day=key;out.push(chatDay(index,date,lang))}
    const person=byNick.get(m.nick),chatRank=memberRank(d,m.nick,person);
    const reactions=reactionsById.get(m.id)||[];
    const kept=index.messages.get(String(m.id));
    // Системные карточки и опросы зависят от дополнительных данных.
    const signature=system||m.poll?null:JSON.stringify([m,d.nick,admin,d.owner,lang,chatRank,
      frames[m.nick],person?.avatar,m.nick==='VS'?d.vs_avatar:null]);
    const mentionVersion=m.body.includes('@')?mentionIndex().version:null;
    if(signature&&kept?._chatSignature===signature&&kept._mentions===mentionVersion){
      kept._syncReactions(reactions);
      out.push(kept);
      return out;
    }
    const rankEvent=system&&/^(?:📈 ПОВЫШЕНИЕ|📉 ПОНИЖЕНИЕ)/.test(m.body);const a=el('article');a.className=rankEvent?'rank-announcement':system?'frame-announcement':mine?'me':'';
    const row=el('div'),col=el('div'),ava=el('div'),who=el('button',rankEvent?'🏆 SYNDICATE':system?'🏆 Награды':m.nick);
    row.className=system?'msg system':mine?'msg me':'msg';row.dataset.id=String(m.id);col.className='col';ava.className='ava';who.type='button';who.className='who';who.disabled=system;
    if(expires)row.dataset.expires=expires;
    if(!system&&frames[m.nick])ava.classList.add('f-'+frames[m.nick]);
    if(system){ava.textContent='🏆'}else if(m.nick==='VS'){
      ava.classList.add('vs-avatar');ava.title=d.owner?'Изменить аватар VS':'VS';
      if(d.vs_avatar){const botPhoto=el('img');botPhoto.alt='';botPhoto.src=d.vs_avatar;ava.append(botPhoto)}
      else{const mark=el('span','VS');mark.className='vs-mark';ava.replaceChildren(mark)}
    }else ava.append(person&&person.avatar?photo(person.avatar):[...m.nick][0].toUpperCase());
    ava.style.background=m.nick==='VS'?'linear-gradient(145deg,#321018 0%,#8d1d2c 48%,#180b12 100%)':'hsl('+[...m.nick].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,0)+' 55% 40%)';
    /* Ранг показываем компактной золотой обводкой, без общей прямоугольной подложки. */
    row._chatSignature=signature;row._mentions=mentionVersion;
    if(!system&&chatRank){const rankBadge=el('em','Р'+chatRank);rankBadge.className='chat-rank-outline';rankBadge.setAttribute('aria-label','Ранг Р'+chatRank);who.replaceChildren(rankBadge,document.createTextNode(m.nick));}
    if(!system){ava.style.cursor='pointer';ava.title='Открыть профиль';ava.onclick=()=>openMemberProfile(m.nick);if(m.nick==='VS'&&d.owner===true){ava.title='Изменить аватар VS';ava.onclick=()=>$('#vsAvatarFile')?.click()}who.style.cursor='pointer';who.title='Упомянуть в чате';who.onclick=e=>{e.stopPropagation();const input=$('#cf [name=body]');if(!input)return;const token='@'+m.nick+' ';const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;input.value=input.value.slice(0,start)+token+input.value.slice(end);input.focus();input.setSelectionRange(start+token.length,start+token.length)}};
    let body=m.body;const q=body.match(/^↩ (.*)\n/);
    if(q){body=body.slice(q[0].length);const e=el('small',q[1]);e.className='quote';a.append(e)}
    if(m.img)a.append(photo(m.img));
    const only=m.img&&body==='📷';
    if(rankEvent&&!m.img){
      const match=body.match(/^(📈 ПОВЫШЕНИЕ|📉 ПОНИЖЕНИЕ)\s*\nИгрок «(.+?)»\s*\n(.+?)\s*→\s*(.+)$/s);
      if(match){
        const promoted=match[1].startsWith('📈'),content=el('div'),head=el('div'),symbol=el('span',promoted?'↗':'↘'),copy=el('div'),eyebrow=el('small','ИЗМЕНЕНИЕ СТАТУСА'),title=el('strong',promoted?'ПОВЫШЕНИЕ':'ПОНИЖЕНИЕ'),player=el('div',match[2]),transition=el('div'),from=el('span',match[3]),arrow=el('span','→'),to=el('span',match[4]);
        content.className='rank-event-content '+(promoted?'is-promotion':'is-demotion');
        head.className='rank-event-head';symbol.className='rank-event-symbol';copy.className='rank-event-heading';eyebrow.className='rank-event-eyebrow';title.className='rank-event-title';
        player.className='rank-event-player';transition.className='rank-event-transition';from.className='rank-event-rank rank-event-from';arrow.className='rank-event-arrow';to.className='rank-event-rank rank-event-to';
        copy.append(eyebrow,title);head.append(symbol,copy);transition.append(from,arrow,to);content.append(head,player,transition);a.append(content);const hero=(d.people||[]).find(p=>p.nick===match[2]);window.RankCard?.(content,{id:m.id,promoted,face:hero&&hero.avatar?photo(hero.avatar):el('span',[...match[2]][0].toUpperCase())});
      }else{const text=el('span');text.append(...rich(body));a.append(text)}
    }else if(!only){const text=el('span');text.append(...rich(body));if(!m.img&&/^(\p{Extended_Pictographic}|\uFE0F|\u200D){1,6}$/u.test(body))text.className='big';a.append(text)}
    let x0=0,y0=0,swiping=false,dragX=0,holdTimer=null,longPressed=false,suppressChatTap=false;
    const canEdit=mine&&!m.img&&!m.poll&&!/^https?:\/\//i.test(body);
    const canDelete=admin;
    const clearHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=null}};
    const resetSwipe=()=>{clearHold();row.style.transition='transform 170ms ease-out';row.style.transform='translateX(0)';swiping=false;dragX=0};
    row.ontouchstart=e=>{
      if((system&&!canDelete)||!e.touches.length)return;
      x0=e.touches[0].clientX;y0=e.touches[0].clientY;swiping=false;longPressed=false;dragX=0;row.style.transition='none';
      if(!a.contains(e.target)||e.target.closest('.rp,.voice-wave,.music-track-progress'))return;
      holdTimer=setTimeout(()=>{holdTimer=null;longPressed=true;suppressChatTap=true;showChatMessageMenu(m,body,canEdit,canDelete);rxMenu(a);setTimeout(()=>{suppressChatTap=false},700)},500);
    };
    row.ontouchmove=e=>{
      if(system||!e.touches.length)return;
      const c=e.touches[0],dx=c.clientX-x0,dy=c.clientY-y0;
      if(Math.abs(dx)>18||Math.abs(dy)>18)clearHold();
      if(!swiping&&dx<-8&&Math.abs(dx)>Math.abs(dy)*1.15)swiping=true;
      if(swiping){if(e.cancelable)e.preventDefault();dragX=Math.max(-48,Math.min(0,dx*.85));row.style.transform='translateX('+dragX+'px)'}
    };
    row.ontouchend=e=>{
      clearHold();if(system)return;
      if(longPressed){resetSwipe();return}
      const c=e.changedTouches[0],dx=c.clientX-x0,dy=c.clientY-y0;
      if(swiping&&dx<-55&&Math.abs(dy)<55){setReply({nick:m.nick,text:only?'📷':body});const input=$('#cf [name=body]');if(input){input.focus();input.setSelectionRange(input.value.length,input.value.length)}}
      resetSwipe();
    };
    row.ontouchcancel=resetSwipe;
    a.addEventListener('click',e=>{if(suppressChatTap){e.preventDefault();e.stopPropagation();suppressChatTap=false}},true);
    a.oncontextmenu=e=>{e.preventDefault();clearHold();longPressed=true;suppressChatTap=true;showChatMessageMenu(m,body,canEdit,canDelete);rxMenu(a);setTimeout(()=>{suppressChatTap=false},700)};
    if(!mine&&foreign(body)){const box=el('span',tr[m.id+lang]||''),go=el('button','⇄');box.className='tr';box.hidden=!tr[m.id+lang];go.type='button';go.onclick=()=>{if(!box.hidden){box.hidden=true;return}translateMsg(m.id,body,box)};a.append(box,go)}
    const sentAt=el('time',date.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'}));
    if(m.edited_at){const edited=el('small','ред.');edited.className='edited-label';sentAt.append(edited)}
    const voiceBox=a.querySelector('.voice-player');
    if(voiceBox){sentAt.className='voice-sent-time';voiceBox.append(sentAt)}
    col.append(a);
    // Public-chat reactions: picker opens from the message; visible reaction chips share a footer with time.
    {
      const bar=el('div'),pick=el('div');

      bar.className='rc';pick.className='rc rp';pick.hidden=true;
      a.append(pick);
      a.onclick=e=>{
        if(suppressChatTap){suppressChatTap=false;return}
        if(reactionPickerDismissedOnPointerDown)return;
        // Attachments and their playback/seek controls keep their native click behavior.
        // Reactions open from unused bubble space and the video surface (not its control strip).
        const video=e.target.closest('video');
        if(e.target.closest('a,button,img:not(.sticker),audio,.voice-play,.voice-wave,.voice-speed'))return;
        // Keep the native control strip usable; taps on the video surface can open reactions.
        if(video&&e.clientY>=video.getBoundingClientRect().bottom-46)return;
        const shouldOpen=pick.hidden;
        document.querySelectorAll('.rp').forEach(x=>{x.hidden=true});
        if(shouldOpen){pick.hidden=false;rxPlace(pick)}
      };
      pick.addEventListener('click',e=>e.stopPropagation());
      const send=emoji=>{
        rxOptimisticToggle(bar,emoji,send);
        api('react',{id:m.id,emoji}).catch(error=>{
          say('Не удалось поставить реакцию: '+(error?.message||error));
          seen='';api('load').catch(()=>{});
        });
      };
      rxFill(pick,send);
      row._syncReactions=items=>{
        const key=JSON.stringify(items);
        if(bar._rxKey===key)return;
        bar._rxKey=key;
        bar.replaceChildren();
        for(const x of items){
          const button=el('button',x.emoji+' '+x.n);button.type='button';
          if(x.my)button.className='my';
          button.onclick=e=>{e.stopPropagation();send(x.emoji)};
          bar.append(button);
        }
        bar.hidden=system||!items.length;
        if(!system)rxSetup(a,bar,pick,send,items.map(x=>[x.emoji,x.who||[]]).filter(x=>x[1].length));
      };
      row._syncReactions(reactions);
      if(voiceBox){voiceBox.append(bar)}
      else{
        const footer=el('div');footer.className='msg-footer';
        footer.append(bar,sentAt);a.append(footer);
      }
    }
   if(m.nick==='VS')row.classList.add('vs-bot-message');
   row.append(ava,who,col);out.push(row);return out});
  // запоминаем видимые сообщения, чтобы после перерисовки остаться на том же месте
  // У нижнего края позиция восстанавливается без измерений строк.
  const anchors=[];
  if(!bottom){
    const logTop=log.getBoundingClientRect().top;
    for(const row of log.children){
      if(!row.matches('.msg[data-id]'))continue;
      const rect=row.getBoundingClientRect();
      if(rect.bottom<=logTop)continue;
      anchors.push([row.dataset.id,rect.top-logTop]);
      if(anchors.length===5)break;
    }
  }
  syncChatRows(log,renderedChat);
  expireFrames();
  const keepPlace=()=>{
    if(bottom){log.scrollTop=1e9;return}
    for(const[id,off]of anchors){const row=log.querySelector('.msg[data-id="'+id+'"]');if(row){log.scrollTop+=row.getBoundingClientRect().top-log.getBoundingClientRect().top-off;return}}
  };
  // второй раз: когда карточки «Новая рамка» уже развернулись и изменили высоту ленты
  keepPlace();requestAnimationFrame(keepPlace);
  const hqRank=m=>+(d.ranks||{})[m.nick]||1;
  const hqMembers=hqAccess?(d.members||[]):[];
  $('#hqCount').textContent=hqMembers.length;
  $('#members').replaceChildren(...[...hqMembers].sort((x,y)=>!!y.admin-!!x.admin||hqRank(y)-hqRank(x)||x.nick.localeCompare(y.nick,'ru')).map(m=>{
    const a=el('article',m.nick);a.dataset.nick=m.nick.toLowerCase();
    if(m.admin){const tag=el('span',t('АДМИН'));tag.className='tag';a.append(tag)}
    a.append(el('br'));
    if(d.owner){const sel=el('select');for(const n of [4,3,2,1]){const o=el('option','Р'+n);o.value=n;sel.append(o)}sel.value=(d.ranks||{})[m.nick]||1;sel.onchange=()=>api('rank',{id:m.nick,rank:+sel.value}).catch(()=>{});a.append(sel,' ')}
    if(d.owner)a.append(btn(t('Передать главу'),()=>api('transfer',{id:m.nick}),true));
    if(!m.admin)a.append(' ',btn(t('Исключить'),()=>{if(confirm('Исключить игрока «'+m.nick+'»? Его профиль, сообщения, личные переписки, реакции, лайки, фотографии и остальные данные будут удалены без возможности восстановления.'))api('kick',{id:m.nick})}));
    if(!m.admin)a.lastChild.classList.add('hq-kick');
     return a}));
  hqFilter();
}
const ACHIEVEMENTS=[['msgs','💬','Голос союза','Сообщения в общем чате',[10,100,1000]],['photos','📸','Репортёр','Фото в общем чате',[1,25,100]],['got','🔥','Любимчик','Реакции на твои сообщения',[5,50,300]],['gave','🎭','Душа компании','Поставленные реакции',[10,100,500]],['likes','❤️','Уважаемый','Лайки профиля',[5,50,200]],['events','⚔️','Боец','Участие в событиях',[1,10,20]],['votes','🗳️','Избиратель','Голоса в опросах',[1,10,30]],['streak','🔥','Огонёк','Дней подряд в приложении',[7,30,100]],['frames','🖼️','Коллекционер','Открытые рамки',[3,8,14]],['days','🏕️','Старожил','Дней с первого сообщения',[7,30,180]]];
function renderAchievements(box,stats){
  const head=el('div'),grid=el('div'),note=el('p');head.className='ach-head';grid.className='ach-grid';note.className='ach-note';
  let total=0;
  for(const [key,icon,title,what,steps] of ACHIEVEMENTS){
    const value=Number(stats[key])||0,tier=steps.filter(n=>value>=n).length,next=steps[tier];total+=tier;
    const item=el('button'),medal=el('span'),bar=el('i'),fill=el('b');item.type='button';item.className='ach t'+tier;medal.className='ach-medal';medal.append(el('span',icon));
    fill.style.width=(next?Math.min(100,value/next*100):100)+'%';bar.append(fill);
    item.append(medal,el('strong',title),bar,el('small',next?value+' / '+next:'Максимум'));
    item.onclick=()=>{note.textContent=icon+' '+what+': '+value+'. '+(next?'Следующая ступень: '+next+'.':'Все ступени получены!')};
    grid.append(item);
  }
  head.append(el('strong','🎖 Достижения'),el('span',total+' / '+ACHIEVEMENTS.length*3));
  box.replaceChildren(head,grid,note);
}
// Пуш о лайках: ждём конца серии и шлём одно уведомление
const likeQueue=new Map();
const sendLikePush=to=>{clearTimeout(likeQueue.get(to));if(likeQueue.delete(to))db.functions.invoke('like-push',{body:{code,to}}).catch(()=>{})};
const queueLikePush=to=>{clearTimeout(likeQueue.get(to));likeQueue.set(to,setTimeout(()=>sendLikePush(to),20000))};
document.addEventListener('visibilitychange',()=>{if(document.hidden)[...likeQueue.keys()].forEach(sendLikePush)});
const openMemberProfile=async nick=>{
  $('.member-profile')?.remove();
  const overlay=el('div');overlay.className='member-profile';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
  const closeOverlay=()=>{overlay.remove();document.querySelector('nav')?.removeEventListener('click',closeOverlay)};
  document.querySelector('nav')?.addEventListener('click',closeOverlay);
  const card=el('div');card.className='member-profile-card';
  const closeRow=el('div');closeRow.className='member-profile-close';
  const close=el('button','✕');close.type='button';close.setAttribute('aria-label','Закрыть профиль');close.onclick=closeOverlay;closeRow.append(close);
  const ownMark=el('div','ЛИЧНОЕ ДЕЛО · 1ST SYNDICATE');ownMark.className='own-profile-mark';ownMark.hidden=true;
  const avatar=el('div');avatar.className='member-profile-avatar';
  const name=el('div');name.className='member-profile-name';
  const meta=el('div');meta.className='member-profile-meta';
  const ownId=el('div');ownId.className='own-profile-id';ownId.hidden=true;
  const likes=el('button');likes.type='button';likes.className='member-profile-likes';
  const remaining=el('small');remaining.className='member-profile-remaining';
  const ownHint=el('p','Ваш личный профиль союза. Здесь собраны быстрые действия и ваш статус.');ownHint.className='own-profile-hint';ownHint.hidden=true;
  const actions=el('div');actions.className='member-profile-actions';
  const message=el('button','✉️ Написать');message.type='button';message.onclick=()=>{closeOverlay();if(nick!==data0.nick)openDm(nick)};
  const done=el('button','Закрыть');done.type='button';done.onclick=closeOverlay;
  const ownActions=el('div');ownActions.className='own-profile-actions';ownActions.hidden=true;
  const ownAction=(label,fn)=>{const b=el('button',label);b.type='button';b.onclick=fn;ownActions.append(b);return b};
  ownAction('✎ Изменить ник и профиль',()=>{closeOverlay();document.querySelector('nav [data-t=profile]')?.click();$('#editNick')?.click()});
  ownAction('🏆 Моя коллекция рамок',()=>{closeOverlay();document.querySelector('nav [data-t=profile]')?.click();$('#openFrames')?.click()});
  ownAction('⚙️ Настройки аккаунта',()=>{closeOverlay();document.querySelector('nav [data-t=profile]')?.click();$('#settingsOpen')?.click()});
  ownAction('▣ Скопировать мой ID',()=>{const id=String(data0?.game_id||'');if(!id){say('ID аккаунта пока недоступен');return}if(navigator.clipboard?.writeText)navigator.clipboard.writeText(id).then(()=>say('ID скопирован'),()=>prompt('Ваш ID',id));else prompt('Ваш ID',id)});
  actions.append(message,done);
  const achBox=el('div');achBox.className='ach-box';
  card.append(closeRow,ownMark,avatar,name,meta,ownId,likes,remaining,achBox,ownHint,ownActions,actions);overlay.append(card);
  overlay.addEventListener('click',e=>{if(e.target===overlay)closeOverlay()});
  document.body.append(overlay);
  const refresh=async()=>{
    likes.disabled=true;likes.textContent='Загрузка…';
    try{
      const{data,error}=await db.rpc('profile_api',{p_code:code,p_action:'load',p_target:nick});
      if(error)throw error;
      const p=data.profile,own=p.nick===data0.nick;
      if(own)card.classList.add('is-own-profile');
      else card.classList.remove('is-own-profile');
      ownMark.hidden=!own;ownId.hidden=!p.game_id;ownHint.hidden=!own;ownActions.hidden=!own;
      ownId.textContent=p.game_id?'ID: '+p.game_id:'';
      avatar.replaceChildren(p.avatar?photo(p.avatar):el('span',[...p.nick][0]?.toUpperCase()||'?'));
      if(p.frame)avatar.classList.add('f-'+p.frame);
      name.textContent=p.nick;
      meta.textContent=(p.rank===5?'👑 Глава союза':p.rank===4?'🛡️ Руководство':'Участник')+' · '+(p.online?'● В сети':'Не в сети');
      if(!p.online)meta.append(seenEl(p.nick));
      // Повысить и понизить: только для главы, в карточке участника
      const wasOpen=card.querySelector('.manage')?.open;card.querySelectorAll('.manage,.rank-actions').forEach(x=>x.remove());
      const rank=memberRank(data0,p.nick,p)??1,rankBar=rank<5&&rankCell(data0,el('span'),{nick:p.nick},rank).querySelector('.rank-actions');
      if(rankBar){rankBar.onDone=()=>openMemberProfile(p.nick);card.insertBefore(rankBar,actions)}
      if(data0.owner===true&&!own&&p.nick!=='VS'){
        const box=el('div');box.className='rank-actions owner-actions';
        const add=(text,cls,action,question)=>{const b=el('button',t(text));b.type='button';b.className=cls;
          b.onclick=()=>{if(!confirm(question))return;b.disabled=true;api(action,{id:p.nick}).then(()=>closeOverlay()).catch(e=>{b.disabled=false;say('Не получилось: '+(e?.message||e))})};box.append(b)};
        add('Передать главу','up','transfer','Передать главу игроку «'+p.nick+'»? Вы перестанете быть главой.');
        if(!(data0.members||[]).find(m=>m.nick===p.nick)?.admin)add('Исключить','down','kick','Исключить игрока «'+p.nick+'»? Его профиль, сообщения, переписки, реакции, лайки, фото и остальные данные будут удалены без возможности восстановления.');
        card.insertBefore(box,actions)}
      {const bars=card.querySelectorAll('.rank-actions');if(bars.length){const d=el('details');d.className='manage';d.open=!!wasOpen;const sum=el('summary');sum.innerHTML='<svg class="line-ic" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M10.3 3h3.4l.5 2.3 1.6.9 2.2-.7 1.7 2.9-1.7 1.6v2l1.7 1.6-1.7 2.9-2.2-.7-1.6.9-.5 2.3h-3.4l-.5-2.3-1.6-.9-2.2.7-1.7-2.9L6 12v-2L4.3 8.4 6 5.500l2.2.7 1.6-.9z"/></svg>';sum.append(el('span','Управление'));d.append(sum);card.insertBefore(d,actions);d.append(...bars)}}
      likes.textContent='❤️  '+p.likes+' лайков';
      likes.disabled=own||data.remaining<=0;
      likes.onclick=async()=>{
        likes.disabled=true;
        try{
          const{error}=await db.rpc('profile_api',{p_code:code,p_action:'like',p_target:nick});
          if(error)throw error;
          queueLikePush(p.nick);
          await refresh();
        }catch(e){say(e.message==='daily_limit'?'На сегодня все 10 лайков использованы.':t('Не получилось')+': '+e.message);await refresh()}
      };
      db.rpc('member_stats',{p_code:code,p_nick:p.nick}).then(r=>{if(r.error)achBox.textContent='Достижения не загрузились';else{renderAchievements(achBox,{...r.data,likes:p.likes});
        if(own)window.AchievementMoment?.sync(achBox,String(data0.game_id||data0.nick),ACHIEVEMENTS,{...r.data,likes:p.likes});
        const head=achBox.querySelector('.ach-head'),set=open=>{achBox.dataset.open=open?'1':'';head.setAttribute('aria-expanded',open)};
        head.setAttribute('role','button');head.tabIndex=0;set(achBox.dataset.open==='1');
        head.onclick=()=>set(achBox.dataset.open!=='1');head.onkeydown=e=>{if(e.key==='Enter')head.click()}}});
      remaining.textContent=own?'Ваш личный счётчик поддержки':'Осталось лайков сегодня: '+data.remaining+' из 10';
      if(own){message.hidden=true;likes.disabled=true;done.textContent='Готово'}
      else{message.hidden=false;done.textContent='Закрыть'}
    }catch(e){likes.textContent='Не удалось загрузить профиль';remaining.textContent=e.message}
  };
  await refresh();
};
const isStorageAttachment=value=>{try{const u=new URL(value);return (u.origin===URL_DB||u.origin===RELAY_DB)&&/^\/storage\/v1\/object\/(?:public|sign|authenticated)\/files\//i.test(u.pathname)}catch(e){return false}};
// Состав участников общий для всей пачки сообщений.

function mentionIndex(){
  if(mentionCache&&mentionCache.source===data0)return mentionCache;
  const names=[...new Set([...(data0?.people||[]).map(x=>x.nick),data0?.nick].filter(x=>typeof x==='string'&&x.trim()))].sort((a,b)=>b.length-a.length);
  const escapeRe=s=>Array.from(s).map(c=>'\\^$.*+?()[]{}|'.includes(c)?'\\'+c:c).join('');
  const mention=names.length?'@(?:'+names.map(escapeRe).join('|')+'|[\\p{L}\\p{N}_-]+)(?![\\p{L}\\p{N}_])':'@[\\p{L}\\p{N}_-]+';
  const matcher=new RegExp('(https?:\\/\\/[^\\s]+|'+mention+')','giu');
  const byName=new Map();
  for(const name of names){
    const key=name.toLocaleLowerCase();
    if(!byName.has(key))byName.set(key,name);
  }
  return mentionCache={source:data0,matcher,byName,version:JSON.stringify(names)};
}
const rich=text=>{
  const {matcher,byName}=mentionIndex();
  return String(text).split(matcher).map((p,n)=>{
    if(!(n%2))return p;
    if(p[0]==='@'){
      const tag=el('span',p),nick=byName.get(p.slice(1).toLocaleLowerCase());tag.className='mention';
      if(nick){tag.setAttribute('role','link');tag.tabIndex=0;tag.onclick=e=>{e.preventDefault();e.stopPropagation();openMemberProfile(nick)}}
      return tag;
    }
    if(isStorageAttachment(p))return attachment(p);
    const a=el('a',p);a.href=p;a.target='_blank';a.rel='noopener noreferrer';return a;
  });
};
const attachment=url=>{
  const[rawSrc,tail]=url.split('#');let src=rawSrc;try{const parsed=new URL(rawSrc);if(parsed.origin===URL_DB&&/\/storage\/v1\/object\/public\/files\//i.test(parsed.pathname)){parsed.host=new URL(RELAY_DB).host;src=parsed.href}}catch(e){}let name='файл';try{name=decodeURIComponent(new URL(src).pathname.split('/').pop()||name)}catch(e){}try{if(tail)name=decodeURIComponent(tail)}catch(e){}const ext=(name.split('.').pop()||'').split('?')[0].toLowerCase();
  const moving=/^sticker\.(webm|tgs)$/i.exec(name);
  if(moving){
    const kind=moving[1].toLowerCase();
    if(window.stickerEl)return window.stickerEl(src,kind);
    // app-5.js may still be loading while the first chat payload is rendered.
    // Keep a WebM sticker looking like a sticker instead of exposing video controls.
    if(kind==='webm'){
      const v=el('video');v.className='sticker';v.muted=true;v.loop=true;v.playsInline=true;
      v.autoplay=true;v.controls=false;v.preload='auto';v.src=src;
      v.style.cssText='max-width:100%;max-height:260px;display:block;object-fit:contain';
      v.play().catch(()=>{});return v;
    }
  }
  if(/^(jpe?g|png|gif|webp)$/.test(ext)){const i=el('img');i.src=src;i.alt=name;i.style.cssText='max-width:100%;max-height:260px;border-radius:8px;display:block';if(/^sticker\.png$/i.test(name)){i.style.cssText='';i.className='sticker';i.draggable=false}else i.onclick=()=>window.open(i.src);return i}
  const isVoice=/^голосовое сообщение\.(?:webm|m4a)$/i.test(name);
  if(/^(mp4|mov|webm)$/.test(ext)&&!isVoice){const v=el('video');v.controls=true;v.playsInline=true;v.preload='metadata';v.src=src;return v}
  if(isVoice){
    const box=el('div');box.className='voice-player';box.setAttribute('role','group');box.setAttribute('aria-label','Голосовое сообщение');
    const audio=el('audio');audio.preload='metadata';audio.playsInline=true;audio.src=src;audio.setAttribute('aria-hidden','true');
    const play=el('button');play.type='button';play.className='voice-play';play.setAttribute('aria-label','Воспроизвести голосовое сообщение');
    const wave=el('div');wave.className='voice-wave';wave.setAttribute('role','slider');wave.setAttribute('aria-label','Позиция воспроизведения');wave.setAttribute('aria-valuemin','0');wave.setAttribute('aria-valuemax','100');wave.setAttribute('aria-valuenow','0');wave.tabIndex=0;
    let seed=[...src].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);for(let i=0;i<38;i++){seed=(seed*1103515245+12345)>>>0;const bar=el('i');bar.style.height=(3+((seed>>>16)%20)*(0.55+0.45*Math.abs(Math.sin(i/5))))+'px';wave.append(bar)}
    const times=el('div');times.className='voice-times';const remaining=el('span','--:--');times.append(remaining);
    box.append(audio,play,wave,times);
    const fmt=n=>{if(!Number.isFinite(n)||n<0)return'0:00';const m=Math.floor(n/60),sec=Math.floor(n%60);return m+':'+String(sec).padStart(2,'0')};
    const update=()=>{const p=audio.duration?audio.currentTime/audio.duration:0;const all=[...wave.children];all.forEach((bar,i)=>bar.classList.toggle('played',i<Math.round(p*all.length)));remaining.textContent=Number.isFinite(audio.duration)?fmt(audio.currentTime>0&&audio.currentTime<audio.duration?audio.currentTime:audio.duration):'--:--';wave.setAttribute('aria-valuenow',String(Math.round(p*100)))};
    play.onclick=e=>{e.stopPropagation();if(audio.paused){audio.play().catch(()=>{});}else audio.pause()};
    audio.addEventListener('play',()=>{box.classList.add('playing');play.setAttribute('aria-label','Пауза')});
    audio.addEventListener('pause',()=>{box.classList.remove('playing');play.setAttribute('aria-label','Воспроизвести голосовое сообщение')});
    let fixing=false;audio.addEventListener('loadedmetadata',()=>{if(audio.duration===Infinity){fixing=true;audio.currentTime=1e101}else update()});
    audio.addEventListener('durationchange',()=>{if(fixing&&Number.isFinite(audio.duration)){fixing=false;audio.currentTime=0}update()});
    const speed=el('button','1×');speed.type='button';speed.className='voice-speed';speed.setAttribute('aria-label','Скорость');times.append(speed);
    speed.onclick=e=>{e.stopPropagation();const r=audio.playbackRate===1?1.5:audio.playbackRate===1.5?2:1;audio.playbackRate=audio.defaultPlaybackRate=r;speed.textContent=r+'×'};
    audio.addEventListener('play',()=>{document.querySelectorAll('.voice-player audio').forEach(o=>{if(o!==audio)o.pause()})});
    wave.addEventListener('pointerdown',e=>{e.stopPropagation();wave.setPointerCapture(e.pointerId);seek(e)});
    wave.addEventListener('pointermove',e=>{if(wave.hasPointerCapture(e.pointerId))seek(e)});
    wave.addEventListener('touchstart',e=>e.stopPropagation(),{passive:true});
    audio.addEventListener('timeupdate',update);audio.addEventListener('ended',()=>{audio.currentTime=0;update()});
    const seek=e=>{const rect=wave.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));if(Number.isFinite(audio.duration))audio.currentTime=ratio*audio.duration;update()};
    wave.addEventListener('click',e=>{e.stopPropagation();seek(e)});
    wave.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+(e.key==='ArrowRight'?5:-5)));update()}});
    box.addEventListener('click',e=>e.stopPropagation());
    return box;
  }
  if(/^(mp3|m4a|aac|wav|ogg|flac)$/.test(ext)){
    const box=el('div');box.className='music-track-player';box.setAttribute('role','group');box.setAttribute('aria-label','Музыкальный файл');
    const audio=el('audio');audio.preload='metadata';audio.playsInline=true;audio.src=src;audio.setAttribute('aria-hidden','true');
    const cover=el('div','♫');cover.className='music-track-cover';cover.setAttribute('aria-hidden','true');
    const info=el('div');info.className='music-track-info';
    const base=name.replace(/\.[^.]+$/,'');
    const parts=base.split(/\s+[—–-]\s+/,2);
    const title=el('div',parts.length>1?parts[1]:base);title.className='music-track-title';title.title=title.textContent;
    const artist=el('div',parts.length>1?parts[0]:'Аудиофайл');artist.className='music-track-artist';
    info.append(title,artist);
    const play=el('button');play.type='button';play.className='music-track-play';play.setAttribute('aria-label','Воспроизвести');
    const progress=el('div');progress.className='music-track-progress';progress.setAttribute('role','slider');progress.setAttribute('aria-label','Позиция воспроизведения');progress.setAttribute('aria-valuemin','0');progress.setAttribute('aria-valuemax','100');progress.setAttribute('aria-valuenow','0');progress.tabIndex=0;
    const fill=el('i');progress.append(fill);
    const times=el('div');times.className='music-track-times';const current=el('span','0:00'),total=el('span','--:--');times.append(current,total);
    box.append(audio,cover,info,play,progress,times);
    const fmt=n=>Number.isFinite(n)&&n>=0?Math.floor(n/60)+':'+String(Math.floor(n%60)).padStart(2,'0'):'--:--';
    const update=()=>{const ratio=audio.duration>0?audio.currentTime/audio.duration:0;fill.style.width=(Math.max(0,Math.min(1,ratio))*100)+'%';current.textContent=fmt(audio.currentTime);total.textContent=fmt(audio.duration);progress.setAttribute('aria-valuenow',String(Math.round(ratio*100)))};
    play.onclick=e=>{e.stopPropagation();if(audio.paused)audio.play().catch(()=>{});else audio.pause()};
    audio.addEventListener('play',()=>{box.classList.add('playing');play.setAttribute('aria-label','Пауза');document.querySelectorAll('.music-track-player audio').forEach(other=>{if(other!==audio)other.pause()})});
    audio.addEventListener('pause',()=>{box.classList.remove('playing');play.setAttribute('aria-label','Воспроизвести')});
    audio.addEventListener('loadedmetadata',update);audio.addEventListener('durationchange',update);audio.addEventListener('timeupdate',update);
    audio.addEventListener('ended',()=>{audio.currentTime=0;update()});
    const seek=e=>{const rect=progress.getBoundingClientRect(),ratio=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));if(Number.isFinite(audio.duration))audio.currentTime=ratio*audio.duration;update()};
    progress.addEventListener('click',e=>{e.stopPropagation();seek(e)});
    progress.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();if(Number.isFinite(audio.duration))audio.currentTime=Math.max(0,Math.min(audio.duration,audio.currentTime+(e.key==='ArrowRight'?5:-5)));update()}});
    // Let taps on the non-control parts of the music card bubble to the message reaction handler.
    // Play and seek controls already stop propagation in their own handlers.
    update();return box;
  }
  const a=el('a','📎 '+name);a.href=src;a.target='_blank';a.rel='noopener noreferrer';return a};
const upload=async file=>{
  if(file.size>52428800)throw new Error('файл больше 50 МБ');
  const ext=(file.name.includes('.')?file.name.split('.').pop():'bin').toLowerCase().replace(/[^a-z0-9]/g,'').slice(0,8)||'bin';
  const{data,error}=await db.functions.invoke('push',{body:{code,action:'upload',ext}});
  if(error||!data?.path){let m=error?.message||'сервер не дал ссылку для загрузки';try{m+=' ('+error.context.status+': '+(await error.context.text()).slice(0,120)+')'}catch(e){}throw new Error(m)}
  const store=db.storage.from('files'),up=await store.uploadToSignedUrl(data.path,data.token,file,{contentType:file.type||'application/octet-stream'});
  if(up.error)throw up.error;
  return store.getPublicUrl(data.path).data.publicUrl.replace(URL_DB,RELAY_DB)+'#'+encodeURIComponent([...file.name].slice(-30).join(''));
};
window.stickerCtx={db,code,upload,api};
/* ===== Броски в миниатюры общего чата: бросает только глава, видят все ===== */
(()=>{
const FLY=1350,LIFE=11500,fx=[];let cv,g,raf=0,aim=false,last=0,audio;
const K={poop:{e:'💩',c:['#a8692c','#6f4118','#3f2309'],cloud:'#9ccc4a',flies:1,words:['ШМЯК!','ПЛЮХ!','ЧВАК!','БАБАХ!']},
tomato:{e:'🍅',c:['#ff7a5c','#d92b1c','#7a0f08'],cloud:'#ff8a70',words:['ПЛЮХ!','ЧПОК!','СОК!']},
cake:{e:'🎂',c:['#ffffff','#ffb3d1','#d9648f'],cloud:'#ffe3ef',words:['НЯМ!','С ДНЁМ!','ШЛЁП!']},
snow:{e:'❄️',c:['#ffffff','#cfeaff','#6fa8d6'],cloud:'#e8f7ff',words:['БРРР!','ХРУСЬ!','ЗАМЁРЗ!']}};
let cur=K.poop,weapon='poop';
const rnd=(a,b)=>a+Math.random()*(b-a),ease=t=>t<1?1-Math.pow(1-t,3):1;
const leader=()=>(data0?.people||[]).find(p=>+(data0?.ranks||{})[p.nick]===5)?.nick||(data0?.owner?data0.nick:'');
const away=()=>!!document.getElementById('dm')||!!document.getElementById('chat')?.hidden;
const target=id=>away()?null:document.querySelector('#chat:not([hidden]) #log .msg[data-id="'+id+'"] .ava');
const tone=(type,from,to,len,vol,delay=0)=>{try{if(localStorage.getItem('sound')==='off')return;audio||=new(window.AudioContext||window.webkitAudioContext)();audio.resume();const t=audio.currentTime+delay,o=audio.createOscillator(),v=audio.createGain();o.type=type;o.frequency.setValueAtTime(from,t);o.frequency.exponentialRampToValueAtTime(to,t+len);v.gain.setValueAtTime(vol,t);v.gain.exponentialRampToValueAtTime(.001,t+len);o.connect(v).connect(audio.destination);o.start(t);o.stop(t+len)}catch(_){}};
const dot=(x,y,r,color)=>{g.fillStyle=color;g.beginPath();g.arc(x,y,Math.max(0,r),0,7);g.fill()};
const ball=(x,y,r,a,b,c)=>{const q=g.createRadialGradient(x-r*.35,y-r*.4,r*.08,x,y,r*1.1);q.addColorStop(0,a);q.addColorStop(.55,b);q.addColorStop(1,c);g.fillStyle=q;g.beginPath();g.ellipse(x,y,r,r,0,0,7);g.fill()};
const oval=(x,y,rx,ry,col,rot=0)=>{g.fillStyle=col;g.beginPath();g.ellipse(x,y,rx,ry,rot,0,7);g.fill()};
const shots=new Map();
const emoji=(x,y,size,rot,sx=1,sy=1,alpha=1)=>{let img=shots.get(cur);if(!img){img=document.createElement('canvas');img.width=img.height=384;const main=g;g=img.getContext('2d');g.translate(192,192);g.scale(3,3);paintShot();g=main;shots.set(cur,img)}
  g.save();g.globalAlpha=Math.max(0,Math.min(1,alpha));g.translate(x,y);g.rotate(rot);g.scale(sx*size/100,sy*size/100);g.drawImage(img,-64,-64,128,128);g.restore()};
const paintShot=()=>{g.save();const c=cur.c;
  const face=(ey,angry)=>{for(const s of [-1,1]){oval(s*13,ey,9,11,'#fff');dot(s*11,ey+2,5,'#111');dot(s*9,ey,1.8,'#fff');if(angry){g.strokeStyle='#111';g.lineWidth=4;g.beginPath();g.moveTo(s*24,ey-18);g.lineTo(s*5,ey-10);g.stroke()}}
    g.fillStyle='#3a0d06';g.beginPath();g.arc(0,ey+17,10,0,3.14);g.fill();g.fillStyle='#fff';g.fillRect(-7,ey+17,14,3)};
  if(cur===K.poop){for(const [py,rx,ry] of [[24,45,20],[0,34,18],[-20,22,15]]){const q=g.createRadialGradient(-rx*.3,py-ry*.6,2,0,py,rx*1.1);q.addColorStop(0,'#c58a45');q.addColorStop(.5,c[1]);q.addColorStop(1,c[2]);oval(0,py,rx,ry,q);oval(-rx*.45,py-ry*.4,rx*.18,ry*.18,'#ffffff55',-.4)}
    g.fillStyle=c[1];g.beginPath();g.moveTo(-14,-28);g.quadraticCurveTo(0,-36,12,-52);g.quadraticCurveTo(24,-34,13,-26);g.fill();face(2)}
  else if(cur===K.tomato){ball(0,4,44,'#ffb199',c[1],c[2]);g.fillStyle='#3f9a36';g.beginPath();for(let i=0;i<12;i++){const a=i*.5236,r=i%2?8:28;g.lineTo(Math.cos(a)*r,-36+Math.sin(a)*r*.5)}g.fill();g.fillRect(-3,-52,6,15);oval(-20,-14,9,6,'#ffffff88',-.6);face(2,1)}
  else if(cur===K.cake){const q=g.createLinearGradient(-44,0,44,0);q.addColorStop(0,'#fff0c9');q.addColorStop(1,'#c98a4b');g.fillStyle=q;g.beginPath();g.roundRect(-42,-8,84,48,10);g.fill();g.fillStyle='#ff8fbd';g.fillRect(-42,14,84,8);
    g.fillStyle='#fff';g.beginPath();g.roundRect(-46,-20,92,22,11);g.fill();for(let i=0;i<6;i++)oval(-37+i*15,2,7,i%2?13:8,'#fff');ball(0,-30,11,'#ff9a9a','#d9213a','#7a0a18');face(10)}
  else{ball(0,0,45,'#ffffff','#d5ecff','#7fb0d9');for(let i=0;i<14;i++)dot(Math.cos(i*2.4)*(12+i*2.3),Math.sin(i*2.4)*(12+i*2.3),3+i%3,'#ffffffaa');face(-4,1)}
  g.restore()};
const liquid=(x,y,R,down,seed,alpha)=>{g.save();g.globalAlpha=alpha;g.shadowColor='#0009';g.shadowBlur=14;g.shadowOffsetY=7;g.fillStyle=goo(x,y,R);g.beginPath();
  const circ=(px,py,r)=>{g.moveTo(px+r,py);g.arc(px,py,Math.max(0,r),6.2832,0,true)};circ(x,y,R*.8);
  for(let i=0;i<9;i++){const a=i*.698+seed,d=R*(.62+(Math.sin(seed*7+i*3)+1)*.2);circ(x+Math.cos(a)*d,y+Math.sin(a)*d,R*(.24+(i%3)*.08))}
  for(let i=-1;i<2;i++){const px=x+i*R*.55,len=down*(i?.55:1),w=R*(i?.16:.24);g.moveTo(px-w*1.6,y+R*.3);g.bezierCurveTo(px-w*.4,y+R*.9,px-w*.5,y+R*.6+len*.6,px-w*.7,y+R*.6+len);g.lineTo(px+w*.7,y+R*.6+len);g.bezierCurveTo(px+w*.5,y+R*.6+len*.6,px+w*.4,y+R*.9,px+w*1.6,y+R*.3);g.closePath();circ(px,y+R*.6+len,w)}
  g.fill();g.shadowColor='transparent';g.strokeStyle='#ffffff66';g.lineCap='round';g.lineWidth=R*.12;g.beginPath();g.arc(x,y,R*.6,3.5,4.6);g.stroke();dot(x+R*.25,y-R*.35,R*.09,'#ffffffaa');g.restore()};
const victim=(x,y,R,t,h)=>{const a=Math.min(1,Math.max(0,(LIFE-t)/900));if(h<200)return;g.save();g.globalAlpha=a*.55;g.beginPath();g.arc(x,y,R,0,6.283);g.clip();dot(x-R*.5,y+R*.4,R*.6,cur.c[1]);dot(x+R*.6,y-R*.5,R*.4,cur.c[1]);g.globalAlpha=a*.85;oval(x+R*.35,y-R*.1,R*.33,R*.27,'#4a2466');oval(x+R*.35,y-R*.1,R*.16,R*.1,'#1c0b29');g.restore();
  g.save();g.globalAlpha=a;g.translate(x-R*.35,y-R*.55);g.rotate(-.6);g.fillStyle='#f0c08a';g.beginPath();g.roundRect(-R*.45,-R*.14,R*.9,R*.28,R*.14);g.fill();g.fillStyle='#d99a63';g.fillRect(-R*.15,-R*.14,R*.3,R*.28);g.restore();
  g.save();g.globalAlpha=a;for(let i=0;i<4;i++){const n=h/260+i*1.571,px=x+Math.cos(n)*R*1.25,py=y-R*1.15+Math.sin(n)*R*.35;g.fillStyle='#ffe14a';g.beginPath();for(let j=0;j<10;j++){const v=j*.6283+h/200,r=j%2?2.5:6;g.lineTo(px+Math.cos(v)*r,py+Math.sin(v)*r)}g.fill()}g.restore()};
let slow=0,prevFrame=0;
const perf=now=>{const d=now-prevFrame;prevFrame=now;if(d>0&&d<250)slow=Math.max(0,Math.min(60,slow+(d>30?2:-1)))};
const low=()=>slow>24;
const fxMode=()=>localStorage.getItem('fxMode')||'full';
const calm=()=>fxMode()==='lite'||matchMedia('(prefers-reduced-motion: reduce)').matches;
const noise=(len,vol,freq,delay=0)=>{try{if(localStorage.getItem('sound')==='off')return;const t=audio.currentTime+delay,n=audio.sampleRate*len|0,b=audio.createBuffer(1,n,audio.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*(1-i/n)**2;const s=audio.createBufferSource(),q=audio.createBiquadFilter(),v=audio.createGain();s.buffer=b;q.type='lowpass';q.frequency.value=freq;v.gain.value=vol;s.connect(q).connect(v).connect(audio.destination);s.start(t)}catch(_){}};
const blobPath=(x,y,R,shape)=>{g.beginPath();shape.forEach((m,i)=>{const a=i/shape.length*6.283,d=R*m;i?g.quadraticCurveTo(x+Math.cos(a-.17)*d*1.2,y+Math.sin(a-.17)*d*1.2,x+Math.cos(a)*d,y+Math.sin(a)*d):g.moveTo(x+d,y)});g.fill()};
const goo=(x,y,R)=>{const c=g.createRadialGradient(x-R*.3,y-R*.3,1,x,y,R*1.6);c.addColorStop(0,cur.c[0]);c.addColorStop(.55,cur.c[1]);c.addColorStop(1,cur.c[2]);return c};
const extra=(f,x,y,R,h,fade,m)=>{const q=f.q,W=innerWidth,H=innerHeight,s=ease(h/350);g.save();g.lineCap='round';
  if(f.kind==='tomato'){
    q.forEach((p,i)=>{const t=h/16,px=x+p.vx*t*m,py=y+p.vy*t*m+.11*t*t;g.globalAlpha=fade*Math.max(0,1-h/2600);
      if(i<40){g.fillStyle='#ffe08a';g.beginPath();g.ellipse(px,py,4.5,2.5,p.a+h/90,0,7);g.fill()}
      else if(i<50){g.save();g.translate(px,py);g.rotate(p.a+h/200);dot(0,0,13,'#d92b1c');dot(0,0,9,'#ff7a5c');for(let j=0;j<5;j++)dot(Math.cos(j*1.26)*5,Math.sin(j*1.26)*5,1.6,'#ffe08a');g.restore()}});
    g.globalAlpha=fade*.8;for(let i=0;i<9;i++){const p=q[i],px=p.u*W,len=ease(h/3500)*(80+p.v*260);g.strokeStyle='#c4200f';g.lineWidth=5+p.v*9;g.beginPath();g.moveTo(px,0);g.lineTo(px,len);g.stroke();dot(px,len,4+p.v*6,'#c4200f')}
  }else if(f.kind==='cake'){
    q.forEach((p,i)=>{const py=(p.v*H+h*(.08+p.u*.12))%H,px=p.u*W+Math.sin(h/300+i)*22;g.save();g.translate(px,py);g.rotate(p.a+h/180);g.fillStyle=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a'][i%4];g.globalAlpha=fade*.95;g.fillRect(-6,-2,12,4);g.restore()});
  }else if(f.kind==='snow'){
    const v=g.createRadialGradient(W/2,H/2,H*.2,W/2,H/2,H*.7);v.addColorStop(0,'transparent');v.addColorStop(1,'rgba(170,220,255,.6)');g.globalAlpha=fade*s;g.fillStyle=v;g.fillRect(0,0,W,H);
    g.strokeStyle='#eefaff';g.globalAlpha=fade*.8;for(let i=0;i<13;i++){let px=x,py=y;const a=i*.483+q[i].u*.3;g.lineWidth=2.2;g.beginPath();g.moveTo(px,py);for(let j=1;j<7;j++){const r=j*(28+q[i].v*40)*ease(h/220),aa=a+(q[i*6+j-1].u-.5)*.25;g.lineTo(x+Math.cos(aa)*r,y+Math.sin(aa)*r)}g.stroke()}
    g.globalAlpha=fade*.62;g.fillStyle='#bfe8ff';g.beginPath();for(let i=0;i<9;i++){const a=i*.698,r=R*(i%2?1.65:1.3)*s;g.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r)}g.closePath();g.fill();g.lineWidth=2;g.stroke();
    g.fillStyle='#e8f7ff';g.globalAlpha=fade*.95;for(let i=-3;i<=3;i++){const len=ease((h-250)/1600)*(h>250)*(14+q[i+3].v*30),ix=x+i*R*.36;g.beginPath();g.moveTo(ix-5,y+R*1.1);g.lineTo(ix+5,y+R*1.1);g.lineTo(ix,y+R*1.1+len);g.fill()}
    q.forEach((p,i)=>dot(p.u*W+Math.sin(h/400+i)*18,(p.v*H+h*(.05+p.u*.06))%H,1.5+p.v*3,'#fff'));
  }
  g.restore()};
const big=(f,x,y,h,fade)=>{const q=f.q,W=innerWidth,H=innerHeight,up=ease((h-250)/900)*(h>250),out=Math.max(0,1-Math.max(0,h-3600)/1400);g.save();g.lineCap='round';
  if(f.kind==='poop'){
    if(h<1600)for(let i=0;i<34;i++){const p=q[i],t=Math.max(0,h-p.u*500)/16;if(!t)continue;emoji(x+(p.u-.5)*t*7,y-t*(9+p.v*8)+.14*t*t,16+p.v*22,p.a+t/9,1,1,fade)}
    if(h>900)for(let i=34;i<70;i++){const p=q[i],py=(h-900-p.u*1200)*(.35+p.v*.35);if(py>0&&py<H+40)emoji(p.u*W,py-30,18+p.v*20,Math.sin(h/200+i),1,1,fade*out)}
    for(let i=0;i<22;i++){const p=q[i+60],z=up*(1.1+p.u*.2),cap=i<15,cx=x+(cap?(p.u-.5)*190:(p.u-.5)*40)*z,cy=y-(cap?190+p.v*60:p.v*180)*z,r=(cap?26+p.v*30:20)*z;if(r<1)continue;const c=g.createRadialGradient(cx,cy,0,cx,cy,r);c.addColorStop(0,'rgba(170,210,70,.75)');c.addColorStop(1,'rgba(90,110,20,0)');g.globalAlpha=fade*out;g.fillStyle=c;g.fillRect(cx-r,cy-r,r*2,r*2)}
  }else if(f.kind==='tomato'){
    const lvl=H-ease((h-200)/1100)*(h>200)*H*.42*(1-ease((h-2800)/2000)*(h>2800));
    for(let k=0;k<2;k++){g.globalAlpha=fade*(k?.75:.45);g.fillStyle=k?'#d92b1c':'#7a0f08';g.beginPath();g.moveTo(0,H);for(let i=0;i<=24;i++){const px=i*W/24;g.lineTo(px,lvl-(1-k)*22+Math.sin(px/45+h/(k?170:-230))*16)}g.lineTo(W,H);g.fill()}
    for(let i=60;i<85;i++){const p=q[i],py=H-((h*(.05+p.v*.12)+p.u*900)%(H-lvl+1));g.globalAlpha=fade*.7;dot(p.u*W,py,2+p.v*6,'#ff9a80')}
    for(let i=0;i<5;i++){const p=q[i+50];emoji(p.u*W,lvl+Math.sin(h/200+i*2)*9,30+p.v*18,Math.sin(h/260+i)*.5,1,1,fade*(h>600))}
  }else if(f.kind==='cake'){
    for(let i=0;i<7;i++){const p=q[i+50],t=h-500-i*160;if(t<0)continue;const bx=W*(.08+i*.14)+Math.sin(h/350+i)*16,by=H+60-t*(.16+p.v*.09),c=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a','#c58bff'][i%5];g.globalAlpha=fade*out;g.strokeStyle='#fff9';g.lineWidth=1.5;g.beginPath();g.moveTo(bx,by+30);g.quadraticCurveTo(bx+Math.sin(h/200+i)*14,by+60,bx,by+95);g.stroke();g.fillStyle=c;g.beginPath();g.ellipse(bx,by,23,30,Math.sin(h/400+i)*.12,0,7);g.fill();dot(bx-8,by-10,6,'#ffffff77')}
    for(let n=0;n<6;n++){const t=h-300-n*420;if(t<0||t>900)continue;const p=q[n+70],fx=W*(.12+p.u*.76),fy=H*(.1+p.v*.3),z=ease(t/900),c=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a'][n%4];g.strokeStyle=c;g.lineWidth=3.5*(1-t/900);g.globalAlpha=1-t/900;for(let i=0;i<22;i++){const a=i*.2856,r=z*110;g.beginPath();g.moveTo(fx+Math.cos(a)*r*.65,fy+Math.sin(a)*r*.65+z*z*30);g.lineTo(fx+Math.cos(a)*r,fy+Math.sin(a)*r+z*z*40);g.stroke()}}
  }else{
    g.strokeStyle='#fff';for(let i=0;i<70;i++){const p=q[i],px=((p.u*W+h*(.5+p.v*.7))%(W+160))-80,py=(p.v*7919%1*H+h*.12)%H;g.globalAlpha=fade*out*(.25+p.u*.5);g.lineWidth=1+p.v*2.5;g.beginPath();g.moveTo(px,py);g.lineTo(px-26-p.v*40,py-7-p.v*9);g.stroke()}
    const branch=(px,py,a,len,d)=>{const ex=px+Math.cos(a)*len,ey=py+Math.sin(a)*len;g.lineWidth=d;g.beginPath();g.moveTo(px,py);g.lineTo(ex,ey);g.stroke();if(d>1)for(const t of [.4,.72])for(const s of [-.8,.8])branch(px+(ex-px)*t,py+(ey-py)*t,a+s,len*.36,d-1)};
    const grow=ease((h-150)/1400)*(h>150);g.strokeStyle='#dff4ff';g.globalAlpha=fade*out*.85;
    for(const [cx,cy,a] of [[0,0,.8],[W,0,2.35],[0,H,-.8],[W,H,-2.35]])for(const da of [-.55,0,.55])branch(cx,cy,a+da,(da?100:170)*grow,3);
  }
  g.restore()};
const bonus=(f,x,y,R,h,fade,m)=>{const q=f.q,W=innerWidth,H=innerHeight;g.save();g.lineCap='round';
  if(h<700){const z=ease(h/350);g.globalAlpha=fade*(1-h/700);g.strokeStyle=cur.c[1];for(let i=0;i<14;i++){const a=i*.449+q[i].u*.3,len=R*(2+q[i].v*3)*z*m;g.lineWidth=3+q[i].u*8;g.beginPath();g.moveTo(x+Math.cos(a)*R,y+Math.sin(a)*R);g.lineTo(x+Math.cos(a)*len,y+Math.sin(a)*len);g.stroke();dot(x+Math.cos(a)*len*1.15,y+Math.sin(a)*len*1.15,3+q[i].v*6,cur.c[1])}}
  if(f.kind==='poop'){g.strokeStyle='#9ccc4a';g.lineWidth=4;for(let i=-1;i<2;i++){const rise=(h/900+i*.33+1)%1,px=x+i*R*.9,py=y-R-rise*110;g.globalAlpha=fade*(1-rise);g.beginPath();g.moveTo(px,py);g.bezierCurveTo(px-14,py-12,px+14,py-24,px,py-38);g.stroke()}}
  else if(f.kind==='tomato'){for(let i=20;i<27;i++){const p=q[i],t=h-150-(i-20)*110;if(t<0)continue;const px=p.u*W,py=p.v*H*.75,rr=(14+p.u*22)*ease(t/180);g.globalAlpha=fade*.85;dot(px,py,rr,'#c4200f');for(let j=0;j<6;j++)dot(px+Math.cos(j+p.a)*rr*1.3,py+Math.sin(j+p.a)*rr*1.3,rr*.25,'#d92b1c');g.strokeStyle='#c4200f';g.lineWidth=rr*.3;g.beginPath();g.moveTo(px,py);g.lineTo(px,py+rr+ease(t/2500)*70);g.stroke();dot(px-rr*.3,py-rr*.3,rr*.18,'#ffffff88')}}
  else if(f.kind==='cake'){const t=h/16;for(let i=0;i<60;i++){const p=q[i],px=x+p.vx*t*.9,py=y+(p.vy-7)*t+.16*t*t;if(py>H)continue;g.save();g.translate(px,py);g.rotate(p.a+h/120);g.globalAlpha=fade;g.fillStyle=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a','#c58bff'][i%5];g.fillRect(-5,-3,10,6);g.restore()}}
  else{g.strokeStyle='#fff';g.lineWidth=2;for(let i=0;i<14;i++){const p=q[i+30],px=p.u*W+Math.sin(h/500+i)*25,py=(p.v*H+h*.07)%H,len=6+p.u*9;g.save();g.translate(px,py);g.rotate(h/600+p.a);g.globalAlpha=fade*.9;for(let j=0;j<6;j++){g.rotate(1.047);g.beginPath();g.moveTo(0,0);g.lineTo(len,0);g.moveTo(len*.6,0);g.lineTo(len*.85,len*.25);g.moveTo(len*.6,0);g.lineTo(len*.85,-len*.25);g.stroke()}g.restore()}}
  g.restore()};
const storm=(f,x,y,h,fade)=>{if(calm())return;const q=f.q,W=innerWidth,H=innerHeight;g.save();
  /* залп из 18 снарядов, каждый оставляет кляксу на экране */
  for(let i=0;i<(f.combo%3===1?0:18);i++){const p=q[i+40],t=h-180-i*90;if(t<0)continue;const tx=(.08+p.u*.84)*W,ty=(.08+p.v*.78)*H,k=t/380,sz=45+p.u*45;
    if(k<1){const sx=i%2?-60:W+60,sy=H*(.4+p.v*.7);emoji(sx+(tx-sx)*k,sy+(ty-sy)*k-Math.sin(k*3.14)*180,sz*(1.8-k),k*12,1,1,1)}
    else{const d=t-380,z=ease(d/160),R=sz*.6*z,a=fade*Math.max(0,1-d/3500);if(a<=0)continue;g.globalAlpha=a*.9;for(let j=0;j<8;j++)dot(tx+Math.cos(j*.785+p.a)*R*1.15,ty+Math.sin(j*.785+p.a)*R*1.15+(j<3?d*.015:0),R*(.28+(j%3)*.12),cur.c[1]);dot(tx,ty,R,cur.c[1]);emoji(tx,ty,sz,p.a*.2,1.2,.8,a)}}
  /* гигантский снаряд падает в центр */
  const t=h-1900;
  if(f.mega&&t>0&&t<1100){const k=Math.min(1,t/350),big=Math.min(W,H),wob=t>350?Math.exp(-(t-350)/200)*Math.cos(t/45):0;
    emoji(W/2,-big+(H/2+big)*k*k,big*.85,(1-k)*3,1+wob*.45,1-wob*.35,Math.min(1,(1100-t)/300));
    if(t>350){const d=t-350;g.globalAlpha=Math.max(0,1-d/500);g.strokeStyle=cur.c[0];for(let j=0;j<3;j++){g.lineWidth=22-j*6;g.beginPath();g.arc(W/2,H/2,d*(1.4-j*.3),0,7);g.stroke()}
      for(let i=0;i<60;i++){const p=q[i],v=.3+p.u*.7;emoji(W/2+Math.cos(p.a)*d*v,H/2+Math.sin(p.a)*d*v+d*d*.0004,14+p.v*26,d/80+i,1,1,Math.max(0,1-d/750))}}}
  if(f.mega&&t>=350&&!f.boom){f.boom=true;noise(.9,1,600);tone('sine',120,28,.8,.6);navigator.vibrate?.([150,50,150]);
    document.querySelector('main')?.animate([0,1,-1,.8,-.7,.5,-.3,0].map(k=>({transform:'translate('+k*22+'px,'+(-k*16)+'px)'})),{duration:600})}
  g.restore()};
const finale=(f,h)=>{const t=h-3100;if(!f.mega||calm()||t<0||t>4200||fx.some(o=>o.mega&&o.t>f.t))return;
  const q=f.q,W=innerWidth,H=innerHeight,a=Math.max(0,Math.min(1,t/250,(4200-t)/500)),S=Math.min(W,H),k=ease(t/1600);
  if(!f.fin){f.fin=true;noise(1.6,1,500);tone('sawtooth',60,400,.7,.2);tone('sine',100,25,1.4,.7,.6);navigator.vibrate?.([200,60,200,60,400]);
    document.querySelector('main')?.animate(Array.from({length:14},(_,i)=>({transform:i<13?'translate('+rnd(-18,18)+'px,'+rnd(-18,18)+'px)':'none'})),{duration:1100})}
  g.save();g.globalAlpha=a*.82;g.fillStyle={poop:'#170d03',tomato:'#230303',cake:'#14062b',snow:'#031526'}[f.kind];g.fillRect(0,0,W,H);g.globalAlpha=a;
  /* вращающиеся лучи */
  g.save();g.translate(W/2,H*.45);g.rotate(t/1400);g.fillStyle=cur.c[1];g.globalAlpha=a*.22;for(let i=0;i<14;i++){g.rotate(.4488);g.beginPath();g.moveTo(0,0);g.lineTo(H,-H*.09);g.lineTo(H,H*.09);g.fill()}g.restore();
  if(f.kind==='poop'){ /* ядерный гриб */
    const top=H-k*H*.62;
    for(let i=0;i<40;i++){const p=q[i];emoji(W/2+(p.u-.5)*S*.22+Math.sin(t/150+i)*6,H-((p.v*H+t*.35)%(H-top+1)),28+p.u*30,p.a+t/300,1,1,a)}
    const glow=g.createRadialGradient(W/2,top,0,W/2,top,S*.6*k+1);glow.addColorStop(0,'#fff7b0');glow.addColorStop(.4,'#d9861acc');glow.addColorStop(1,'transparent');g.globalAlpha=a;g.fillStyle=glow;g.fillRect(0,0,W,H);
    for(let i=0;i<70;i++){const p=q[i],ang=p.a+t/900,d=Math.sqrt(p.u)*S*.48*k;emoji(W/2+Math.cos(ang)*d,top+Math.sin(ang)*d*.5,24+p.v*44,Math.sin(t/200+i),1,1,a)}
    emoji(W/2,top,S*.5*k,Math.sin(t/120)*.1,1,1,a)}
  else if(f.kind==='tomato'){ /* цунами на весь экран */
    const lvl=H*(1.12-1.3*ease(t/1500))+(t>2800?ease((t-2800)/1400)*H*1.3:0);
    for(let n=0;n<3;n++){g.globalAlpha=a*(.6+n*.18);g.fillStyle=['#5e0a05','#a81d10','#e0311f'][n];g.beginPath();g.moveTo(0,H);for(let i=0;i<=30;i++){const px=i*W/30;g.lineTo(px,lvl+n*34+Math.sin(px/(60-n*9)+t/(130+n*40)*(n%2?-1:1))*(34-n*6))}g.lineTo(W,H);g.fill()}
    for(let i=0;i<26;i++){const p=q[i];emoji(p.u*W,lvl+p.v*H*.55+Math.sin(t/220+i)*30,35+p.u*55,Math.sin(t/300+i),1,1,a*(t>500))}}
  else if(f.kind==='cake'){ /* гигантский торт и салют */
    for(let n=0;n<12;n++){const d=t-200-n*260;if(d<0||d>900)continue;const p=q[n],fx0=W*(.1+p.u*.8),fy=H*(.08+p.v*.4),z=ease(d/900),col=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a','#c58bff'][n%5];g.globalAlpha=a*(1-d/900);for(let i=0;i<36;i++){const an=i*.1745,rr=z*S*(i%2?.34:.22);dot(fx0+Math.cos(an)*rr,fy+Math.sin(an)*rr+z*z*60,4,col)}}
    niceCake(W/2,H*.82+(1-k)*H*.6,S*.82,t,a)}
  else{ /* экран замерзает и разлетается */
    const br=t-2300;
    for(let i=0;i<48;i++){const col=i%6,row=i/6|0,cw=W/6,ch=H/8,p=q[i],fall=Math.max(0,br);if(br<0&&(i*7)%48>t/25)continue;
      g.save();g.translate(col*cw+cw/2+(p.u-.5)*fall*.5,row*ch+ch/2+fall*(p.v*.3-.2)+fall*fall*.0007);g.rotate((p.u-.5)*fall/250);g.globalAlpha=a*(.45+p.v*.3);g.fillStyle=i%2?'#bfe8ff':'#8fd0f5';g.strokeStyle='#fff';g.lineWidth=2;g.beginPath();g.moveTo(-cw*.6,-ch*.5);g.lineTo(cw*.55,-ch*.6);g.lineTo(cw*.6,ch*.55);g.lineTo(-cw*.45,ch*.6);g.closePath();g.fill();g.stroke();g.beginPath();g.moveTo(-cw*.5,-ch*.4);g.lineTo(p.u*20-10,p.v*20-10);g.lineTo(cw*.5,ch*.3);g.stroke();g.restore()}
    if(br>0&&!f.crack){f.crack=true;noise(.8,1,6000);[2400,3100,1900].forEach((n,i)=>tone('square',n,n*.4,.25,.12,i*.05))}}
  /* вихрь снарядов и залпы салюта */
  g.save();g.globalAlpha=a;for(let i=0;i<(low()?24:64);i++){const u=(i/64+t/2600)%1,an=i*2.4+t/380*(1+u),rr=(1-u)*Math.max(W,H)*.75;emoji(W/2+Math.cos(an)*rr,H*.5+Math.sin(an)*rr,14+(1-u)*34,an,1,1,a*Math.min(1,u*5))}
  g.globalCompositeOperation='lighter';for(let n=0;n<14;n++){const d=t-500-n*230;if(d<0||d>800)continue;const p=q[n+20],cx=W*(.08+p.u*.84),cy=H*(.1+p.v*.75),z=ease(d/800),col=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a','#c58bff'][n%5];g.strokeStyle=col;g.lineCap='round';g.lineWidth=5*(1-d/800)+1;g.globalAlpha=a*(1-d/800);for(let i=0;i<24;i++){const an=i*.2618+n,r=z*Math.min(W,H)*.3;g.beginPath();g.moveTo(cx+Math.cos(an)*r*.6,cy+Math.sin(an)*r*.6+z*z*40);g.lineTo(cx+Math.cos(an)*r,cy+Math.sin(an)*r+z*z*55);g.stroke()}}
  g.restore();
  for(const [when,k] of [[1100,1],[2200,2],[3100,3]])if(t>=when&&(f.beat||0)<k){f.beat=k;noise(.5,.9,500);tone('sine',110,30,.5,.6);navigator.vibrate?.(80);document.querySelector('main')?.animate([0,1,-1,.7,-.5,0].map(v=>({transform:'translate('+v*16+'px,'+(-v*12)+'px)'})),{duration:300})}
  /* огромный заголовок */
  const words={poop:['ГОВНО','КАЛИПСИС'],tomato:['ТОМАТНОЕ','ЦУНАМИ'],cake:['ТОРТО','АРМАГЕДДОН'],snow:['ЛЕДНИКОВЫЙ','ПЕРИОД']}[f.kind];
  const z=t<500?3-2*ease(t/500):1+Math.sin(t/110)*.04;g.globalAlpha=a;g.translate(W/2,H*.17);g.rotate(Math.sin(t/300)*.05);g.scale(z,z);g.textAlign='center';g.lineJoin='round';g.lineWidth=10;g.strokeStyle='#000';g.fillStyle='#ffd24a';g.shadowColor=cur.c[1];g.shadowBlur=30;
  g.font='900 '+Math.min(54,W/8)+'px system-ui';words.forEach((w,i)=>{g.strokeText(w,0,i*Math.min(58,W/7.5),W*.92);g.fillText(w,0,i*Math.min(58,W/7.5),W*.92)});
  g.restore();if(t<180){g.save();g.globalAlpha=1-t/180;g.fillStyle='#fff';g.fillRect(0,0,W,H);g.restore()}};
const niceCake=(cx,base,w,t,al)=>{g.save();g.globalAlpha=al;g.translate(cx,base);const u=w/100;g.scale(u,u);
  g.shadowColor='#0008';g.shadowBlur=12;oval(0,2,62,9,'#dfe6f2');g.shadowColor='transparent';oval(0,0,56,6,'#fff');
  [[100,28,0],[76,25,-28],[52,22,-53]].forEach(([tw,th,y],n)=>{const top=y-th,q=g.createLinearGradient(-tw/2,0,tw/2,0);q.addColorStop(0,'#c2467c');q.addColorStop(.35,'#ff9cc4');q.addColorStop(1,'#a8356a');
    g.fillStyle=q;g.beginPath();g.roundRect(-tw/2,top,tw,th,5);g.fill();g.fillStyle='#ffe7b8';g.fillRect(-tw/2,top+th*.62,tw,3.5);
    g.fillStyle='#fffaf2';g.beginPath();g.roundRect(-tw/2-1,top-3,tw+2,9,4.5);g.fill();const c=Math.round(tw/11);for(let i=0;i<c;i++){g.beginPath();g.roundRect(-tw/2+i*tw/c+1,top,tw/c-2,9+(i*7%3)*4,4);g.fill()}
    for(let i=0;i<c;i++){g.fillStyle=['#4de1ff','#ffd45e','#8dff7a','#c58bff'][(i+n)%4];g.fillRect(-tw/2+4+i*tw/c,top+th*.8,4,2)}});
  for(const i of [-1,0,1]){const x=i*15;g.fillStyle='#fff';g.fillRect(x-2.5,-93,5,18);g.fillStyle='#3fb8ff';for(let j=0;j<3;j++)g.fillRect(x-2.5,-90+j*6,5,3);
    const fl=Math.sin(t/70+i*2),gl=g.createRadialGradient(x,-99,0,x,-99,13);gl.addColorStop(0,'#ffd45ecc');gl.addColorStop(1,'transparent');g.fillStyle=gl;g.fillRect(x-13,-112,26,26);oval(x+fl*.6,-99,3.2,6.5+fl,'#ffb02e');oval(x,-97,1.6,3,'#fff')}
  for(const x of [-22,22])ball(x,-78,5.5,'#ff9a9a','#e0243c','#7a0a18');
  g.restore()};
const impact=(f,x,y)=>{f.hit=true;f.q=Array.from({length:90},()=>({u:Math.random(),v:Math.random(),a:rnd(0,7),vx:rnd(-7,7),vy:rnd(-11,3)}));
  if(f.kind==='snow')[2100,2700,3300].forEach((n,i)=>tone('sine',n,n*.7,.5,.12,i*.09));
  if(f.kind==='cake')[523,523,587,523,698,659].forEach((n,i)=>tone('triangle',n,n,.22,.18,.25+i*.22));
  if(f.kind==='tomato')noise(.6,.8,1600,.08);
  const m=f.mega?2:1;
  for(let i=0;i<(low()?60:150)*m;i++){const a=rnd(0,7),s=rnd(2,14*m);f.drops.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-5,r:rnd(1.5,6*m),life:rnd(.7,1.8)})}
  for(let i=0;i<16*m;i++){const a=rnd(-3,-.1),s=rnd(4,11);f.chunks.push({x,y,vx:Math.cos(a)*s,vy:Math.sin(a)*s-4,rot:rnd(0,7),size:rnd(14,26),bounce:2})}
  for(let i=0;i<3+2*m;i++)f.lens.push({x:rnd(.08,.92)*innerWidth,y:rnd(.12,.7)*innerHeight,R:rnd(14,30)*m,shape:f.blob.map(()=>rnd(.6,1.5)),run:rnd(40,160)});
  noise(.45,.9,900);noise(.25,.6,2500,.03);tone('sawtooth',200,35,.35,.35);tone('sine',700,90,.16,.25,.08);
  if(f.mega){tone('sine',90,25,1.1,.6);noise(1.2,.7,350,.05)}
  navigator.vibrate?.(f.mega?[120,40,90,40,200]:[60,30,40]);
  if(calm())return;
  const s=7*m;document.getElementById('log')?.animate([0,1,-1,.8,-.6,.3,0].map(k=>({transform:'translate('+k*s+'px,'+(-k*s*.6)+'px) rotate('+k*.6*m+'deg)'})),{duration:420*m});
  target(f.id)?.animate([{transform:'scale(1)'},{transform:'scale(1.5,.55)',filter:{poop:'sepia(1) saturate(3) brightness(.6)',tomato:'sepia(1) saturate(6) hue-rotate(-35deg)',cake:'saturate(1.6) brightness(1.3)',snow:'sepia(1) hue-rotate(170deg) saturate(2) brightness(1.2)'}[f.kind]},{transform:'scale(.7,1.35)'},{transform:'scale(1.15,.9) rotate(9deg)'},{transform:'rotate(-7deg)'},{transform:'scale(1)',filter:'none'}],{duration:900})};
const cine=(f,x,y,R,h,fade)=>{if(calm()||low())return;const W=innerWidth,H=innerHeight,col=cur.c[1],m=1+Math.min(f.combo-1,6)*.18;g.save();g.lineCap='round';
  const v=g.createRadialGradient(W/2,H/2,Math.min(W,H)*.25,W/2,H/2,Math.max(W,H)*.7);v.addColorStop(0,'transparent');v.addColorStop(1,cur.c[2]);g.globalAlpha=fade*Math.min(1,h/150)*(.55+.35*Math.exp(-h/600));g.fillStyle=v;g.fillRect(0,0,W,H);
  if(h<520){const k=h/520;g.globalAlpha=(1-k)*.9;g.fillStyle='#fff';for(let i=0;i<46;i++){const a=i*.1366+f.blob[i%18],r=Math.max(W,H)*(.22+((i*37)%19)/60+k*.35),w=.006+(i%4)*.004;g.beginPath();g.moveTo(x+Math.cos(a)*r,y+Math.sin(a)*r);g.lineTo(x+Math.cos(a-w)*H*1.4,y+Math.sin(a-w)*H*1.4);g.lineTo(x+Math.cos(a+w)*H*1.4,y+Math.sin(a+w)*H*1.4);g.fill()}}
  g.globalCompositeOperation='lighter';
  if(h<800){const k=h/800,gl=g.createRadialGradient(x,y,0,x,y,R*9*m*ease(k*3)+1);gl.addColorStop(0,'#fff');gl.addColorStop(.25,cur.c[0]);gl.addColorStop(1,'transparent');g.globalAlpha=1-k;g.fillStyle=gl;g.fillRect(0,0,W,H)}
  ['#ff2d55','#ffe14a','#35d0ff'].forEach((ring,i)=>{const k=(h-i*45)/700;if(k<0||k>1)return;g.globalAlpha=(1-k)*.75;g.strokeStyle=ring;g.lineWidth=18*(1-k)*m+1;g.beginPath();g.arc(x,y,R+ease(k)*Math.max(W,H)*.8,0,7);g.stroke()});
  for(const [at,n] of [[0,54],[480,36],[960,36]]){const d=h-at;if(d<0||d>1300)continue;for(let i=0;i<n;i++){const p=f.q[(i+at/16|0)%90],a=p.a+i,sp=(.25+p.u*.75)*Math.min(W,H)*.75*m,rr=(1-Math.exp(-d/300))*sp,px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr+d*d*.00022;g.globalAlpha=fade*(1-d/1300);g.strokeStyle=i%3?cur.c[0]:col;g.lineWidth=1.5+p.v*4;g.beginPath();g.moveTo(px,py);g.lineTo(px-Math.cos(a)*26*Math.exp(-d/350),py-Math.sin(a)*26*Math.exp(-d/350));g.stroke()}}
  g.restore()};
const draw=(f,now)=>{cur=K[f.kind];const node=target(f.id),e=now-f.t,t=e<1050?e:e<1750?1050+(e-1050)*3/7:e-400;if(!node)return t<LIFE;
  const r=node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,R=r.width/2,m=f.mega?2:1;
  if(t<280){const w=t/280,sx=innerWidth*f.from,sy=innerHeight-90+Math.sin(w*3.14)*46;
    g.save();g.strokeStyle='#ffd24a';g.lineWidth=4;for(let i=0;i<3;i++){const z=(w*2+i/3)%1;g.globalAlpha=1-z;g.beginPath();g.arc(sx,sy,120*(1-z)+30,0,7);g.stroke()}g.restore();
    emoji(sx+rnd(-6,6)*w,sy+rnd(-6,6)*w,70+w*90,Math.sin(t/28)*.25,1+w*.2,1-w*.15);return true}
  if(t<FLY){const k=(t-280)/(FLY-280),q=k<.35?k*1.5:k<.75?.525+(k-.35)*.45:.705+(k-.75)*1.18;
    const sx=innerWidth*f.from,sy=innerHeight+80,cx=sx<x?sx-60:sx+60,cy=Math.max(20,y-260);
    const at=q=>({x:(1-q)**2*sx+2*(1-q)*q*cx+q*q*x,y:(1-q)**2*sy+2*(1-q)*q*cy+q*q*y});
    g.fillStyle='rgba(0,0,0,'+.35*Math.sin(k*3.14)*m/1.4+')';g.fillRect(0,0,innerWidth,innerHeight);
    g.save();g.translate(x,y);g.rotate(k*5);g.strokeStyle=f.mega?'#ff4a3a':'#ffd24a';g.lineWidth=3;const a=R*(3.4-2*k);g.beginPath();g.arc(0,0,a,0,7);for(let i=0;i<4;i++){g.rotate(1.571);g.moveTo(a-9,0);g.lineTo(a+12,0)}g.stroke();g.restore();
    const size=(140-95*k)*(f.mega?1.6:1);
    for(let i=14;i>0;i--){const w=q-i*.018;if(w<0)continue;const p=at(w);g.globalAlpha=.6-i*.04;
      dot(p.x+rnd(-7,7),p.y+rnd(-7,7),size*(.3-i*.015),f.mega?(i<5?'#ffdd55':i<9?'#ff6a1a':'#54301a'):(i%2?cur.cloud:cur.c[1]))}
    g.globalAlpha=1;
    for(let i=0;i<22;i++){const w=q-i*.012;if(w<0)break;const p=at(w),px=p.x+rnd(-size,size)*.4,py=p.y+rnd(-size,size)*.4;g.globalAlpha=1-i/22;
      if(f.kind==='snow'){g.save();g.translate(px,py);g.rotate(t/90+i);g.strokeStyle='#fff';g.lineWidth=2;for(let j=0;j<3;j++){g.rotate(1.047);g.beginPath();g.moveTo(-7,0);g.lineTo(7,0);g.stroke()}g.restore()}
      else if(f.kind==='cake'){g.fillStyle=['#ff4d8d','#4de1ff','#ffd45e','#8dff7a'][i%4];g.fillRect(px,py,10,4)}
      else dot(px,py,rnd(2,7),cur.c[i%2])}
    g.globalAlpha=1;const p=at(q);g.save();g.shadowColor=f.mega?'#ff7a1a':'#000a';g.shadowBlur=30;emoji(p.x,p.y,size,q*17,1.12,.9);g.restore();return true}
  if(!f.hit)impact(f,x,y);
  const raw=t-FLY,h=raw<120?raw*.12:Math.max(14.4+(raw-120),0),fade=Math.min(1,Math.max(0,(7600-t)/900)),grow=ease(h/200);
  if(h<120){g.fillStyle='rgba(255,230,170,'+.65*(1-h/120)+')';g.fillRect(0,0,innerWidth,innerHeight)}
  for(let i=0;i<3;i++){const z=(h-i*110)/600;if(z<0||z>1)continue;g.strokeStyle='rgba(230,170,70,'+(1-z)+')';g.lineWidth=10*m*(1-z);g.beginPath();g.arc(x,y,R+ease(z)*120*m,0,7);g.stroke()}
  if(h<320){g.save();g.translate(x,y);g.strokeStyle='rgba(255,220,120,'+(1-h/320)+')';g.lineWidth=3;for(let i=0;i<16;i++){g.rotate(.3927);g.beginPath();g.moveTo(R*2+h*.2,0);g.lineTo(R*3.2+h*.5*m,0);g.stroke()}g.restore()}
  g.save();g.globalAlpha=fade;if(f.kind!=='cake'){g.fillStyle=goo(x,y,R*m);blobPath(x,y,R*grow*(f.mega?1.35:1),f.blob);
  for(const d of f.drips){const len=d.len*m*ease(Math.max(0,h-d.wait)/2800),dx=x+d.x*R;g.strokeStyle=cur.c[1];g.lineCap='round';g.lineWidth=d.w;g.beginPath();g.moveTo(dx,y+R*.4);g.lineTo(dx,y+R*.4+len);g.stroke();dot(dx,y+R*.4+len,d.w*.85,cur.c[1])}}
  for(const l of f.kind==='snow'||f.kind==='cake'?[]:f.lens)liquid(l.x,l.y+ease((h-300)/4000)*(h>300)*l.run*.25,l.R*ease(h/140),ease((h-300)/4000)*(h>300)*l.run,l.x,fade*.95);
  for(const p of f.drops){if(p.life<=0)continue;p.x+=p.vx;p.y+=p.vy;p.vy+=.42;p.vx*=.98;p.life-=.016;g.globalAlpha=Math.max(0,Math.min(1,p.life*2))*fade;dot(p.x,p.y,p.r,cur.c[1])}
  for(const c of f.chunks){c.x+=c.vx;c.y+=c.vy;c.vy+=.5;c.rot+=c.vx*.04;if(c.y>innerHeight-20&&c.bounce){c.y=innerHeight-20;c.vy*=-.55;c.bounce--}emoji(c.x,c.y,c.size,c.rot,1,1,fade)}
  for(let i=0;i<(f.kind==='cake'?0:9);i++){const z=((h/1600)+i/9)%1;g.globalAlpha=fade*.22*(1-z)*(h>300);dot(x+Math.sin(z*5+i*2)*R*1.3,y-z*R*5,R*(.35+z*.8),cur.cloud)}
  const wob=Math.exp(-h/300)*Math.cos(h/55);if(f.kind==='cake')niceCake(x,y+R*1.1,R*2.8*(1+wob*.3),h,fade);else emoji(x,y,R*1.6*(f.mega?1.3:1),Math.sin(h/600)*.12,1+wob*.6,1-wob*.5,fade);
  g.globalAlpha=fade;for(let i=0;i<(cur.flies?3+2*m:0);i++){const a=h/(170+i*35)+i*2.1,px=x+Math.cos(a)*R*(1.5+i*.2),py=y+Math.sin(a*1.7)*R*1.2,w=2+Math.abs(Math.sin(h/22+i))*3;dot(px-3,py-3,w,'#dfe8ffaa');dot(px+3,py-3,w,'#dfe8ffaa');dot(px,py,3,'#111')}
  cine(f,x,y,R,h,fade);g.globalAlpha=fade;big(f,x,y,h,fade);extra(f,x,y,R,h,fade,m);bonus(f,x,y,R,h,fade,m);storm(f,x,y,h,fade);g.globalAlpha=fade;
  if(h<420){const z=ease(h/420);emoji(x+(innerWidth/2-x)*z,y+(innerHeight/2-y)*z,R*2+z*innerWidth*1.1*(f.mega?1.3:1),z*.7,1,1,.75*(1-z))}
  g.globalAlpha=fade;
  if(f.kind!=='cake')victim(x,y,R,t,h);g.globalAlpha=fade;
  if(h<1400){g.globalAlpha=Math.min(1,(1400-h)/300);g.translate(Math.min(innerWidth-110,x+R+80),Math.max(60,y-R-24));g.rotate(-.18);const z=h<180?.2+h/180*1.4:1.6-Math.min(.6,(h-180)/300);g.scale(z,z);g.font='900 '+(f.mega?34:30)+'px system-ui';g.textAlign='center';g.lineJoin='round';g.lineWidth=8;g.strokeStyle='#3a1f08';g.shadowColor='#000b';g.shadowBlur=14;g.fillStyle=f.mega?'#ff6a3a':'#ffd24a';g.fillText(f.word,0,0);
  }
  g.restore();finale(f,h);return t<LIFE};
const frame=()=>{const now=performance.now();perf(now);g.clearRect(0,0,innerWidth,innerHeight);
  if(away())fx.length=0;if(away()){hud?.remove();hud=null}
  for(let i=fx.length-1;i>=0;i--)if(!draw(fx[i],now))fx.splice(i,1);
  if(fx.length)raf=requestAnimationFrame(frame);else{raf=0;cv.remove();cv=null}};
const streak={},WINDOW=15000;
/* серия по одной цели: ×3 мега, ×5 ультра, три разных снаряда подряд — ассорти */
const bump=(id,kind)=>{const now=performance.now();let s=streak[id];if(!s||now-s.t>WINDOW)s=streak[id]={n:0,kinds:[],mixed:false};s.t=now;s.n++;if(!s.kinds.includes(kind))s.kinds.push(kind);
  const assort=!s.mixed&&s.kinds.length>=3;if(assort)s.mixed=true;const ultra=s.n%5===0;return{n:s.n,kinds:[...s.kinds],assort,ultra,mega:!ultra&&!assort&&s.n%3===0}};
const ICON={poop:'💩',tomato:'🍅',cake:'🎂',snow:'❄️',rose:'🌹',boom:'🧨'};
const ULTRA={poop:'ГОВНОГЕДДОН',tomato:'ТОМАТНЫЙ АД',cake:'САХАРНАЯ КОМА',snow:'ЯДЕРНАЯ ЗИМА',rose:'ЦВЕТОЧНЫЙ БЕСПРЕДЕЛ',boom:'КОНЕЦ СВЕТА'};
const rank=n=>n>=15?'ЛЕГЕНДА':n>=10?'БОЖЕСТВЕННО':n>=7?'БЕСПРЕДЕЛ':n>=5?'УЛЬТРА':n>=3?'МЕГА':'ДУБЛЬ';
let hud=null,hudTimer=0;
const showHud=c=>{clearTimeout(hudTimer);hud?.remove();hud=null;if(c.n<2)return;
  hud=document.createElement('div');hud.id='comboHud';hud.style.cssText='position:fixed;left:50%;bottom:calc(env(safe-area-inset-bottom,0px) + 86px);transform:translateX(-50%);z-index:2147483600;pointer-events:none;text-align:center;font:900 30px system-ui;white-space:nowrap;padding:8px 18px 10px;border-radius:18px;background:#10060ccc;border:2px solid '+(c.n>=5?'#ff4ad8':c.n>=3?'#ff5a36':'#ffd24a')+';color:'+(c.n>=5?'#ff9ae9':c.n>=3?'#ff8a5c':'#ffd24a')+';box-shadow:0 0 28px currentColor';
  const name=document.createElement('div');name.textContent='КОМБО ×'+c.n;const sub=document.createElement('div');sub.textContent=rank(c.n)+' '+c.kinds.map(k=>ICON[k]).join('');sub.style.cssText='font-size:13px;color:#fff;letter-spacing:1px';
  const bar=document.createElement('div');bar.style.cssText='height:4px;margin-top:6px;border-radius:2px;background:currentColor;transform-origin:left';hud.append(name,sub,bar);document.body.append(hud);
  bar.animate([{transform:'scaleX(1)'},{transform:'scaleX(0)'}],{duration:WINDOW,fill:'forwards'});
  if(!calm())hud.animate([{transform:'translateX(-50%) scale(2.2) rotate(-12deg)',opacity:0},{transform:'translateX(-50%) scale(.92) rotate(3deg)',opacity:1,offset:.7},{transform:'translateX(-50%) scale(1)'}],{duration:420,easing:'ease-out'});
  hudTimer=setTimeout(()=>{hud?.remove();hud=null},WINDOW)};
/* ультра и ассорти: метеоритный дождь из снарядов поверх всего чата */
let rainCv=null;
const ultra=(kind,c)=>{if(calm())return;rainCv?.remove();const cv2=rainCv=document.createElement('canvas'),W=innerWidth,H=innerHeight,D=low()?1:Math.min(1.5,devicePixelRatio||1),END=5200,DELAY=c.ultra?2600:1500;
  cv2.width=W*D;cv2.height=H*D;cv2.style.cssText='position:fixed;left:0;top:0;width:'+W+'px;height:'+H+'px;pointer-events:none;z-index:2147483100';const q=cv2.getContext('2d');q.scale(D,D);
  const kinds=c.ultra?[kind]:c.kinds,stamps=kinds.map(k=>{const s=document.createElement('canvas');s.width=s.height=128;const z=s.getContext('2d');z.font='96px system-ui';z.textAlign='center';z.textBaseline='middle';z.fillText(ICON[k],64,70);return s});
  const drops=Array.from({length:low()?40:110},(_,i)=>({u:Math.random(),d:Math.random()*2600,s:rnd(26,84),v:rnd(.45,1),w:rnd(-5,5),k:i%stamps.length}));
  const words=(c.ultra?ULTRA[kind]:'АДСКОЕ АССОРТИ').split(' '),t0=performance.now()+DELAY;let started=false;
  const step=now=>{if(rainCv!==cv2)return;const t=now-t0;if(t>END||away()){cv2.remove();rainCv=null;return}requestAnimationFrame(step);if(t<0)return;if(!cv2.isConnected)document.body.append(cv2);
    if(!started){started=true;noise(2,.8,420);[131,165,196,262,330,392].forEach((n,i)=>tone('sawtooth',n,n,1.6,.07,i*.09));navigator.vibrate?.([200,80,200,80,500]);
      document.querySelector('main')?.animate(Array.from({length:16},(_,i)=>({transform:i<15?'translate('+rnd(-20,20)+'px,'+rnd(-20,20)+'px)':'none'})),{duration:1500})}
    const a=Math.max(0,Math.min(1,t/250,(END-t)/600));q.clearRect(0,0,W,H);q.globalAlpha=a*.55;q.fillStyle='#0b0210';q.fillRect(0,0,W,H);
    for(const p of drops){const e=t-p.d;if(e<0)continue;const fall=e*p.v*.75,px=p.u*(W+240)-240+fall*.34,py=fall-90,floor=H*(.55+p.u*.4);
      if(py<floor){q.strokeStyle='#ffb04a';q.lineCap='round';q.lineWidth=p.s*.22;q.globalAlpha=a*.45;q.beginPath();q.moveTo(px,py);q.lineTo(px-p.s*.8,py-p.s*2.2);q.stroke();q.save();q.translate(px,py);q.rotate(e/400*p.w);q.globalAlpha=a;q.drawImage(stamps[p.k],-p.s/2,-p.s/2,p.s,p.s);q.restore()}
      else{const since=(py-floor)/(p.v*.75),k=since/450;if(k<1){const ix=p.u*(W+240)-240+(floor+90)*.34;q.globalAlpha=a*(1-k);q.strokeStyle='#ffe08a';q.lineWidth=7*(1-k)+1;q.beginPath();q.ellipse(ix,floor,p.s*k*1.8,p.s*k*.7,0,0,7);q.stroke()}}}
    /* радужная рамка и название */
    q.globalAlpha=a;q.lineWidth=12;q.strokeStyle='hsl('+(t/5%360)+',100%,60%)';q.strokeRect(6,6,W-12,H-12);
    const z=t<450?1+2*(1-ease(t/450)):1+Math.sin(t/90)*.05;q.save();q.translate(W/2,H*.4);q.rotate(Math.sin(t/220)*.06);q.scale(z,z);q.textAlign='center';q.textBaseline='middle';q.lineJoin='round';
    const size=Math.min(60,W*.14);q.font='900 '+size+'px system-ui';q.lineWidth=12;q.strokeStyle='#14000a';words.forEach((w,i)=>{const y=(i-(words.length-1)/2)*size*1.1;q.fillStyle='hsl('+((t/6+i*60)%360)+',100%,68%)';q.strokeText(w,0,y,W*.92);q.fillText(w,0,y,W*.92)});q.restore()};
  requestAnimationFrame(step)};
const launch=(id,kind)=>{if(fxMode()==='off')return;kind=Object.hasOwn(K,kind)||Object.hasOwn(G,kind)?kind:'poop';if(!target(id))return;
  const c=bump(id,kind);showHud(c);if(c.ultra||c.assort)ultra(kind,c);
  if(Object.hasOwn(G,kind))return gift(id,kind,c);if(fx.length>5)fx.shift();
  if(!cv){cv=document.createElement('canvas');cv.style.cssText='position:fixed;left:0;top:0;width:'+innerWidth+'px;height:'+innerHeight+'px;pointer-events:none;z-index:2147483000';document.body.append(cv);
    const k=Math.min(low()?1:2,devicePixelRatio||1);cv.width=innerWidth*k;cv.height=innerHeight*k;g=cv.getContext('2d');g.scale(k,k)}
  const now=performance.now(),{n:combo,mega}=c;
  fx.push({id,t:now,combo,mega,kind,word:mega?'МЕГАБАБАХ!':K[kind].words[Math.random()*K[kind].words.length|0],from:rnd(.1,.9),hit:false,drops:[],chunks:[],lens:[],blob:Array.from({length:18},(_,i)=>i%2?rnd(1.3,2):rnd(.75,1.05)),drips:Array.from({length:4},(_,i)=>({x:-.7+i*.45+rnd(-.1,.1),len:rnd(25,70),w:rnd(4,8),wait:rnd(0,700)}))});
  tone('square',80,160,.26,.08);tone('sine',250,1300,1.05,.14,.28);tone('sine',70,45,.6,.4,1.05);
  const log=document.getElementById('log'),av=target(id);if(log&&av&&!calm()){const a=av.getBoundingClientRect(),l=log.getBoundingClientRect(),o=(a.left-l.left+a.width/2)+'px '+(a.top-l.top+a.height/2)+'px';log.animate([{transform:'scale(1)',transformOrigin:o},{transform:'scale(1.3)',transformOrigin:o,offset:.85},{transform:'scale(1)',transformOrigin:o}],{duration:800,delay:1000,easing:'ease-out'})}tone('triangle',120,600,1.05,.08,.28);if(!raf)raf=requestAnimationFrame(frame)};
const G={rose:'🌹',boom:'🧨'};
const TAU=Math.PI*2;
const clamp=t=>Math.max(0,Math.min(1,t));
const out3=t=>1-Math.pow(1-clamp(t),3);
const back=t=>{t=clamp(t)-1;return 1+t*t*(2.70158*t+1.70158)};
const sprite=(w,h,paint)=>{const c=document.createElement('canvas');c.width=w;c.height=h;paint(c.getContext('2d'));return c};
const sprites={};
const glowSprite=col=>sprites[col]||=sprite(128,128,c=>{const r=c.createRadialGradient(64,64,0,64,64,64);r.addColorStop(0,col);r.addColorStop(.35,col+'99');r.addColorStop(1,col+'00');c.fillStyle=r;c.fillRect(0,0,128,128)});
/* лепесток: основание в (80,150), кончик вверху */
const petalSprite=(a,b,c)=>sprites['p'+a+b]||=sprite(160,160,p=>{
  const path=()=>{p.beginPath();p.moveTo(80,152);p.bezierCurveTo(18,132,-6,62,30,24);p.bezierCurveTo(48,6,66,10,80,22);p.bezierCurveTo(94,10,112,6,130,24);p.bezierCurveTo(166,62,142,132,80,152);p.closePath()};
  const q=p.createRadialGradient(80,150,6,80,90,120);q.addColorStop(0,c);q.addColorStop(.55,b);q.addColorStop(1,a);p.fillStyle=q;path();p.fill();
  p.save();path();p.clip();p.strokeStyle='#ffffff22';p.lineWidth=1.5;for(let i=-4;i<=4;i++){p.beginPath();p.moveTo(80,150);p.quadraticCurveTo(80+i*14,90,80+i*17,20);p.stroke()}p.restore();
  p.strokeStyle='#ffd0da88';p.lineWidth=3;p.beginPath();p.moveTo(22,40);p.bezierCurveTo(40,8,66,8,80,22);p.bezierCurveTo(94,8,120,8,138,40);p.stroke()});
const gifts=new Map();
const gift=(id,kind,{n:combo,mega})=>{
  if(!target(id))return;
  if(gifts.size>2){const[old]=gifts.keys();old.remove();gifts.delete(old)}
  const c=document.createElement('canvas'),W=innerWidth,H=innerHeight,D=Math.min(low()?1:2,devicePixelRatio||1),S=Math.min(W,H,560);
  c.width=W*D;c.height=H*D;c.style.cssText='position:fixed;left:0;top:0;width:'+W+'px;height:'+H+'px;pointer-events:none;z-index:2147483000';
  document.body.append(c);const q=c.getContext('2d');q.scale(D,D);gifts.set(c,1);
  const rose=kind==='rose',lite=calm(),HIT=rose?1200:2900,END=lite?HIT+1900:mega?9800:7600,T0=performance.now();
  const sound=localStorage.getItem('sound')!=='off';
  const snd=(...a)=>{if(sound)tone(...a)},boomSnd=(...a)=>{if(sound)noise(...a)};
  const glow=(x,y,r,col,al)=>{if(al<=0||r<=0)return;q.globalAlpha=Math.min(1,al);q.drawImage(glowSprite(col),x-r,y-r,r*2,r*2)};
  const light=fn=>{q.save();q.globalCompositeOperation='lighter';fn();q.restore()};
  const petal=(x,y,size,rot,al,sx=1,img=petalSprite('#ff5c7a','#d10f3c','#4a0016'))=>{if(al<=0||size<=0)return;q.save();q.globalAlpha=Math.min(1,al);q.translate(x,y);q.rotate(rot);q.scale(sx*size/130,size/130);q.drawImage(img,-80,-90);q.restore()};
  /* объёмная роза из слоёв лепестков, open 0..1 — раскрытие */
  const bloom=(x,y,R,open,spin,al)=>{if(al<=0||R<1)return;q.save();q.globalAlpha=al;q.translate(x,y);
    [[8,1,['#ff4a6c','#b80a33','#3c0012'],0],[7,.82,['#ff6180','#cc0f3b','#480016'],.45],[6,.64,['#ff7590','#d91a46','#55001a'],.9],[5,.47,['#ff8aa2','#c70f3c','#4a0016'],1.35],[4,.32,['#ff9db2','#b00b34','#3c0012'],1.8]].forEach(([n,k,col,off],l)=>{
      const o=back(open*1.6-l*.14),img=petalSprite(...col),len=R*k*(.45+.55*o);
      for(let i=0;i<n;i++){q.save();q.rotate(spin*(l%2?-1:1)+off+i*TAU/n);q.translate(0,-len*.08*o);q.scale(len/130*(1.3-.35*(1-o)),len/130);q.drawImage(img,-80,-150);q.restore()}});
    q.strokeStyle='#ff9db2';q.lineWidth=Math.max(1,R*.025);q.lineCap='round';q.beginPath();for(let i=0;i<60;i++){const a=i*.27+spin*2,r=R*.19*(i/60);i?q.lineTo(Math.cos(a)*r,Math.sin(a)*r):q.moveTo(0,0)}q.stroke();q.restore()};
  const leaf=(x,y,len,rot)=>{q.save();q.translate(x,y);q.rotate(rot);const g1=q.createLinearGradient(0,0,len,0);g1.addColorStop(0,'#0f4a26');g1.addColorStop(1,'#4fbf63');q.fillStyle=g1;q.beginPath();q.moveTo(0,0);q.quadraticCurveTo(len*.45,-len*.42,len,0);q.quadraticCurveTo(len*.45,len*.42,0,0);q.fill();q.strokeStyle='#a8e6a0';q.lineWidth=1;q.beginPath();q.moveTo(0,0);q.lineTo(len*.85,0);q.stroke();q.restore()};
  const title=(word,cx,cy,size,t,c1,c2,edge)=>{if(t<0)return;q.save();q.font='900 '+size+'px system-ui';q.textAlign='center';q.textBaseline='middle';q.lineJoin='round';
    const w=[...word].map(ch=>q.measureText(ch).width+1),full=w.reduce((a,b)=>a+b,0),fit=Math.min(1,W*.92/full);q.translate(cx,cy);q.scale(fit,fit);let px=-full/2;
    [...word].forEach((ch,i)=>{const k=clamp((t-i*55)/380);if(k){q.save();q.translate(px+w[i]/2,Math.sin(t/170+i*.7)*size*.05);const z=1+(1-back(k))*2.2;q.scale(z,z);q.rotate((1-k)*(i%2?.6:-.6));q.globalAlpha*=Math.min(1,k*3);
      q.lineWidth=size*.2;q.strokeStyle=edge;q.strokeText(ch,0,0);const g1=q.createLinearGradient(0,-size/2,0,size/2);g1.addColorStop(0,c1);g1.addColorStop(1,c2);q.fillStyle=g1;q.fillText(ch,0,0);q.restore()}px+=w[i]});q.restore()};
  const shake=(power,ms)=>{if(lite)return;document.querySelector('main')?.animate(Array.from({length:18},(_,i)=>{const k=power*(1-i/17);return{transform:i<17?'translate('+rnd(-k,k)+'px,'+rnd(-k,k)+'px) rotate('+rnd(-k,k)*.08+'deg)':'none'}}),{duration:ms})};
  const P=(n,fn)=>Array.from({length:lite?Math.ceil(n/5):low()?Math.ceil(n/2):n},(_,i)=>fn(i));
  const petals=P(130,()=>({a:rnd(0,TAU),v:rnd(.25,1),s:rnd(12,34),w:rnd(-4,4),h:rnd(0,TAU),u:Math.random()}));
  const rain=P(70,()=>({u:Math.random(),v:Math.random(),s:rnd(14,44),h:rnd(0,TAU),f:rnd(.6,1.5)}));
  const sparks=P(150,()=>({a:rnd(0,TAU),v:rnd(.2,1),s:rnd(1.5,4.5),h:rnd(0,TAU),u:Math.random()}));
  const puffs=P(70,()=>({a:rnd(0,TAU),v:Math.random(),s:rnd(.5,1.2),u:Math.random()}));
  const debris=P(46,()=>({a:rnd(-Math.PI,0)+rnd(-.5,.5),v:rnd(.35,1),s:rnd(5,15),w:rnd(-9,9),z:rnd(0,2.6),stick:Math.random()<.3}));
  const cracks=P(13,i=>{let a=i*TAU/13+rnd(-.2,.2),r=0;return Array.from({length:7},()=>{r+=rnd(.05,.14)*Math.max(W,H);a+=rnd(-.22,.22);return[Math.cos(a)*r,Math.sin(a)*r]})});
  const once={};const at=(t,when,key,fn)=>{if(t>=when&&!once[key]){once[key]=1;fn()}};

  const drawRose=(t,x,y,R,fade)=>{
    const age=t-HIT,dark=out3(t/600)*fade,cx=W/2,cy=H*.46;
    at(t,0,'a',()=>{snd('triangle',220,900,1.1,.08);[523,659,784,988,1175].forEach((n,i)=>snd('sine',n,n,.5,.07,i*.14))});
    q.globalAlpha=dark*.72;q.fillStyle='#1c0210';q.fillRect(0,0,W,H);
    if(age<0){
      const sx=W*.08,sy=H+80;
      const pos=k=>{const m=1-k,ax=W*1.05,ay=H*.55,bx=-W*.1,by=Math.max(20,y-200);return[m*m*m*sx+3*m*m*k*ax+3*m*k*k*bx+k*k*k*x,m*m*m*sy+3*m*m*k*ay+3*m*k*k*by+k*k*k*y]};
      const k=Math.pow(t/HIT,1.25),[bx,by]=pos(k);
      light(()=>{for(let i=26;i>0;i--){const w=k-i*.012;if(w<0)continue;const[px,py]=pos(w);glow(px,py,44-i,'#ff2d6b',.3*(1-i/27));glow(px+Math.sin(i*7+t/90)*18,py+Math.cos(i*5+t/80)*18,6,'#ffd98a',1-i/27)}});
      for(let i=1;i<14;i++){const w=k-i*.035;if(w<0)continue;const[px,py]=pos(w);petal(px+Math.sin(i*9)*26,py+i*5,26-i,t/200+i,1-i/14,Math.cos(t/110+i))}
      const size=S*(.3-.17*k),rot=k*TAU*2+.2;
      q.save();q.translate(bx,by);q.rotate(Math.sin(rot)*.5);q.strokeStyle='#1f7a39';q.lineWidth=size*.07;q.lineCap='round';q.beginPath();q.moveTo(0,0);q.quadraticCurveTo(size*.25,size*.6,0,size*1.2);q.stroke();leaf(size*.1,size*.6,size*.45,-.4);leaf(size*.08,size*.8,size*.4,3.5);q.restore();
      bloom(bx,by,size*.55,1,rot,1);
      return;
    }
    at(t,HIT,'hit',()=>{boomSnd(.5,.35,2400);[392,494,587,784,988].forEach((n,i)=>snd('triangle',n,n,1.6,.09,i*.03));navigator.vibrate?.([40,60,80]);shake(9,450)});
    [350,1250,2150,3050].forEach((d,i)=>at(t,HIT+d,'b'+i,()=>{snd('sine',75,45,.18,.55);snd('sine',68,40,.22,.4,.2);navigator.vibrate?.([30,120,30])}));
    const beat=Math.exp(-(((age-350)%900+900)%900)/130),open=clamp((age-250)/1800);
    light(()=>{q.save();q.translate(cx,cy);q.rotate(age/2600);for(let i=0;i<16;i++){q.rotate(TAU/16);const g1=q.createLinearGradient(0,0,H*.75,0);g1.addColorStop(0,'rgba(255,120,150,.3)');g1.addColorStop(1,'rgba(255,60,110,0)');q.globalAlpha=dark*out3(age/800);q.fillStyle=g1;q.beginPath();q.moveTo(0,0);q.lineTo(H*.75,-H*.05);q.lineTo(H*.75,H*.05);q.fill()}q.restore();
      glow(cx,cy,S*(.6+beat*.12),'#ff1f5e',.6*dark)});
    /* лозы с шипами растут по краям */
    for(const s of [0,1]){const grow=out3((age-100)/2200),pt=k=>[s?W-12-Math.sin(k*9)*22-k*k*26:12+Math.sin(k*9)*22+k*k*26,H+10-k*H*.93];
      q.globalAlpha=fade;q.strokeStyle='#1d6b34';q.lineCap='round';
      for(let i=1;i<=60*grow;i++){const[ax,ay]=pt((i-1)/60),[bx,by]=pt(i/60);q.lineWidth=11-i*.14;q.beginPath();q.moveTo(ax,ay);q.lineTo(bx,by);q.stroke();if(i%5===0){q.fillStyle='#8a2b3a';const d=(i%10?1:-1);q.beginPath();q.moveTo(bx,by-5);q.lineTo(bx+d*15,by-2);q.lineTo(bx,by+4);q.fill()}}
      for(let i=1;i<8;i++){const k=i/8,o=out3((grow-k)*6);if(o<=0)continue;const[px,py]=pt(k),d=(s?-1:1);q.globalAlpha=fade;leaf(px,py,34*o,(s?Math.PI:0)+(i%2?-.7:.5));if(i%2===0)bloom(px+d*10,py,S*.07*o,clamp((age-100-k*2200)/700),age/1400,fade)}}
    /* взрыв лепестков складывается в бьющееся сердце */
    const form=out3(age/900),loose=clamp((age-4300)/1200),hs=S*.029*(1+beat*.09);
    petals.forEach((p,i)=>{const u=i/petals.length*TAU,hx=16*Math.sin(u)**3,hy=-(13*Math.cos(u)-5*Math.cos(2*u)-2*Math.cos(3*u)-Math.cos(4*u));
      const bx=x+Math.cos(p.a)*p.v*S*.6*out3(age/350),by=y+Math.sin(p.a)*p.v*S*.6*out3(age/350),tx=cx+hx*hs*(.94+p.u*.14),ty=cy+hy*hs*(.94+p.u*.14);
      const px=bx+(tx-bx)*form+Math.cos(p.a)*loose*loose*W*p.v,py=by+(ty-by)*form+Math.sin(p.a)*loose*loose*H*.4+loose*loose*H*.5*p.v;
      petal(px,py,p.s,u+Math.PI+Math.sin(age/300+p.h)*.5+loose*p.w*3,fade,.55+.45*Math.cos(age/260*p.w*.4+p.h))});
    bloom(cx,cy,S*.2*back(age/700)*(1+beat*.07),open,age/3200,fade);
    light(()=>{if(age<700){glow(x,y,S*1.2*out3(age/300),'#ffc2d4',(1-age/700));}
      for(let i=0;i<3;i++){const k=(age-i*130)/800;if(k<0||k>1)continue;q.globalAlpha=(1-k)*.9;q.strokeStyle=['#fff1c9','#ff6f91','#ff2d6b'][i];q.lineWidth=14*(1-k)+1;q.beginPath();q.arc(x,y,R+out3(k)*S*.8,0,TAU);q.stroke()}
      for(const p of sparks){const k=(age/1800+p.u)%1,px=cx+Math.cos(p.a+age/3000)*S*.62*p.v+Math.sin(age/400+p.h)*14,py=cy+Math.sin(p.a)*S*.62*p.v-k*90;const tw=Math.abs(Math.sin(age/120+p.h));glow(px,py,p.s*3*tw,'#ffdf9e',fade*(1-k))}});
    /* дождь из лепестков и сердечки */
    for(const p of rain){const d=age-400-p.u*1400;if(d<0)continue;const py=-40+d*.16*p.f+p.v*H*.25,px=p.v*W+Math.sin(d/420+p.h)*38;if(py<H+40)petal(px,py,p.s,d/500+p.h,fade*.95,Math.cos(d/230+p.h))}
    q.textAlign='center';q.textBaseline='middle';for(let i=0;i<(lite||low()?3:12);i++){const d=age-700-i*220;if(d<0)continue;const k=(d%2600)/2600;q.globalAlpha=fade*(1-k);q.font=(18+i%4*8)+'px system-ui';q.fillText(['💖','💗','💕','❤️'][i%4],W*((i*.29+.08)%1)+Math.sin(d/300)*18,H*.95-k*H*.75)}
    /* получатель в венке */
    const wr=out3(age/600);for(let i=0;i<9;i++){const a=i*TAU/9+age/1100;bloom(x+Math.cos(a)*(R+9)*wr,y+Math.sin(a)*(R+9)*wr,R*.42*wr,1,a,fade)}
    
  };

  const bundle=(x,y,s,rot,swell,t)=>{q.save();q.translate(x,y);q.rotate(rot);q.scale(s/100*(1+swell),s/100*(1-swell*.5));q.globalAlpha=1;
    q.fillStyle='#0007';q.beginPath();q.ellipse(0,52,52,9,0,0,TAU);q.fill();
    for(const[dx,dy]of[[-27,3],[27,3],[0,-3]]){const g1=q.createLinearGradient(dx-15,0,dx+15,0);g1.addColorStop(0,'#6e0b10');g1.addColorStop(.35,'#ff5a43');g1.addColorStop(.6,'#d4202a');g1.addColorStop(1,'#5a070c');q.fillStyle=g1;q.beginPath();q.roundRect(dx-15,dy-47,30,96,7);q.fill();q.fillStyle='#8f1419';q.beginPath();q.ellipse(dx,dy-46,14,5,0,0,TAU);q.fill();q.fillStyle='#e8c690';q.fillRect(dx-3,dy-53,6,9)}
    for(const by of [-24,25]){q.fillStyle='#20242c';q.fillRect(-45,by,90,12);q.fillStyle='#ffffff22';q.fillRect(-45,by+1,90,2)}
    q.fillStyle='#11151c';q.strokeStyle='#c9ced8';q.lineWidth=3;q.beginPath();q.roundRect(-26,-10,52,28,5);q.fill();q.stroke();
    q.fillStyle=Math.sin(t/(t>2100?35:90))>0?'#ff3b30':'#7a1712';q.font='900 19px monospace';q.textAlign='center';q.textBaseline='middle';q.fillText('0:0'+Math.max(0,Math.ceil((HIT-t)/600)),0,5);
    q.restore()};
  const fuseAt=k=>[52*k+Math.sin(k*9)*13,-54-46*k+Math.sin(k*13)*9];

  const drawBoom=(t,x,y,R,fade)=>{
    const age=t-HIT,cx=W/2,size=S*.34;
    at(t,0,'a',()=>snd('sawtooth',500,130,.8,.12));
    if(age<0){
      const fly=clamp(t/900),k=out3(fly),lit=clamp((t-900)/(HIT-900)),tick=(t-1100)/600;
      q.globalAlpha=clamp(t/900)*.66;q.fillStyle='#160402';q.fillRect(0,0,W,H);
      light(()=>glow(x,y,S*(.5+lit*.4+Math.sin(t/60)*.05*lit),'#ff3512',.25+lit*.45));
      at(t,900,'land',()=>{snd('sine',140,50,.2,.5);boomSnd(.18,.5,700);navigator.vibrate?.(40);shake(6,250)});
      [1100,1700,2300].forEach((when,i)=>at(t,when,'n'+i,()=>{snd('square',660+i*220,660+i*220,.14,.14);navigator.vibrate?.(30+i*20)}));
      if(sound)at(t,900,'hiss',()=>boomSnd(2,.16,7000));
      const land=t>900?Math.exp(-(t-900)/140)*Math.cos((t-900)/45):0,jit=lit*lit*7;
      const bx=W*.5+(Math.max(size*.6,Math.min(W-size*.6,x))-W*.5)*k+rnd(-jit,jit),by=H+120+(y-H-120)*k-Math.sin(fly*Math.PI)*H*.16+rnd(-jit,jit),s=size*(1.5-.7*k)*(1+lit*.3),rot=(1-k)*TAU*2;
      bundle(bx,by,s,rot,land*.18+lit*lit*.12*Math.abs(Math.sin(t/55)),t);
      q.save();q.translate(bx,by);q.rotate(rot);q.scale(s/100,s/100);q.strokeStyle='#e7d3a8';q.lineWidth=5;q.lineCap='round';q.beginPath();q.moveTo(0,-54);for(let i=1;i<=20;i++){const u=i/20;if(u>1-lit)break;q.lineTo(...fuseAt(u))}q.stroke();
      const[fx0,fy0]=fuseAt(1-lit);
      light(()=>{glow(fx0,fy0,34+Math.sin(t/25)*9,'#ff8a1f',1);glow(fx0,fy0,13,'#fff6c9',1);
        for(let i=0;i<28;i++){const p=sparks[i%sparks.length],u=((t/(260+p.v*200))+p.u+i*.13)%1,a=p.a+i;q.globalAlpha=1-u;q.strokeStyle=i%3?'#ffd45e':'#fff';q.lineWidth=2.4;const r=u*(34+p.v*44);q.beginPath();q.moveTo(fx0+Math.cos(a)*r*.6,fy0+Math.sin(a)*r*.6+u*u*30);q.lineTo(fx0+Math.cos(a)*r,fy0+Math.sin(a)*r+u*u*40);q.stroke()}});
      q.restore();
      if(tick>=0){const n=Math.floor(tick),u=tick-n,z=2.4-1.4*out3(u*2.5);q.save();q.globalAlpha=1-u*u;q.translate(cx,H*.2);q.scale(z,z);q.font='900 '+Math.min(120,W*.3)+'px system-ui';q.textAlign='center';q.textBaseline='middle';q.lineWidth=12;q.lineJoin='round';q.strokeStyle='#2a0500';q.fillStyle=['#ffe27a','#ff9b2f','#ff3b30'][n]||'#ff3b30';q.strokeText(3-n,0,0);q.fillText(3-n,0,0);q.restore()}
      return;
    }
    at(t,HIT,'hit',()=>{boomSnd(2.4,1,380);boomSnd(.6,1,2600);boomSnd(1.6,.6,160,.25);snd('sine',95,22,1.8,.9);snd('sawtooth',160,30,.9,.4);navigator.vibrate?.([300,60,200,60,500]);shake(34,1300);
      target(id)?.animate([{transform:'scale(2) rotate(30deg)',filter:'brightness(4)'},{transform:'scale(.6) rotate(-25deg)',filter:'brightness(.15)',offset:.2},{transform:'scale(1.1) rotate(8deg)',filter:'brightness(.3) sepia(1)',offset:.7},{transform:'none',filter:'none'}],{duration:4200})});
    at(t,HIT+620,'echo',()=>{boomSnd(1.1,.6,500);snd('sine',70,25,.9,.5);shake(12,600)});
    q.globalAlpha=fade*(.82-.3*clamp((age-2500)/1500));q.fillStyle='#120503';q.fillRect(0,0,W,H);
    const grow=out3(age/450),rise=out3((age-300)/2600),top=y+(H*.34-y)*rise,cool=clamp((age-700)/1800),smokeOut=1-clamp((age-3300)/1300);
    /* дым: ножка и шляпка гриба */
    puffs.forEach((p,i)=>{const cap=i%3!==0;let px,py,r;
      if(cap){const a=p.a+age/1500*(Math.cos(p.a)>0?1:-1);px=x+(cx-x)*rise+Math.cos(a)*S*.36*grow*(.3+p.v);py=top+Math.sin(a)*S*.17*grow*(.3+p.v);r=S*.16*p.s*grow*(1+age/9000)}
      else{const u=(p.u+age/2400)%1;px=x+(cx-x)*rise*(1-u)+Math.sin(u*9+p.a)*S*.06;py=top+(H+40-top)*u;r=S*.11*p.s*grow*(.6+u)}
      glow(px,py,r*1.2,i%4?'#4a3a36':'#1d1716',fade*smokeOut*.85*cool)});
    light(()=>{
      puffs.forEach((p,i)=>{const cap=i%3!==0,u=(p.u+age/1600)%1,px=cap?x+(cx-x)*rise+Math.cos(p.a+age/900)*S*.33*p.v*grow:x+(cx-x)*rise*(1-u)+Math.sin(u*11+p.a)*S*.04,py=cap?top+Math.sin(p.a+age/900)*S*.19*p.v*grow:top+(H-top)*u;
        glow(px,py,S*(cap?.19:.1)*p.s*grow,['#ff3b0a','#ff7a12','#ffb327','#ffe79a'][i%4],fade*(1-cool)*.8+fade*.12*smokeOut*(i%5===0))});
      glow(x,y,S*1.8*grow,'#ff5a0a',fade*(1-clamp(age/1500)));
      glow(x,y,S*.9*grow,'#fff3c4',1-clamp(age/600));
      for(let i=0;i<4;i++){const k=(age-i*120)/900;if(k<0||k>1)continue;q.globalAlpha=(1-k)*.95;q.strokeStyle=['#ffffff','#ffd27a','#ff7a22','#7fd8ff'][i];q.lineWidth=26*(1-k)+1;q.beginPath();q.arc(x,y,out3(k)*Math.max(W,H)*(1.05-i*.1),0,TAU);q.stroke()}
      for(const p of sparks){const d=(1-Math.exp(-age/520))*p.v*Math.max(W,H)*.85,g2=age*age*.00005*(.5+p.u),px=x+Math.cos(p.a)*d,py=y+Math.sin(p.a)*d+g2,al=fade*(1-age/(2200+p.u*2200));if(al<=0)continue;
        q.globalAlpha=al;q.strokeStyle=p.s>3?'#fff2b0':'#ff8a1f';q.lineWidth=p.s;q.lineCap='round';const len=4+40*Math.exp(-age/400);q.beginPath();q.moveTo(px,py);q.lineTo(px-Math.cos(p.a)*len,py-Math.sin(p.a)*len);q.stroke()}
      for(let i=0;i<(lite?8:60);i++){const p=sparks[i%sparks.length],d=age-900-p.u*1200;if(d<0)continue;glow(p.u*W+Math.sin(d/300+p.h)*26,(p.v*H*.6+d*.12*(.4+p.v))%H,p.s*2.2*(.6+Math.abs(Math.sin(d/80+p.h))),'#ff9a2a',fade*.9)}
    });
    /* обломки, часть летит прямо в экран */
    debris.forEach((p,i)=>{const s=age/1000,v=p.v*Math.max(W,H)*1.15,px=x+Math.cos(p.a)*v*s,py=y+Math.sin(p.a)*v*s+H*.75*s*s,z=1+p.z*s*1.6;if(py>H+90||px<-90||px>W+90)return;
      light(()=>{for(let j=1;j<6;j++){const u=Math.max(0,s-j*.035);glow(x+Math.cos(p.a)*v*u,y+Math.sin(p.a)*v*u+H*.75*u*u,p.s*z*(1-j*.1),j<3?'#ff8a1f':'#5a2a16',fade*(1-j/6)*(1-clamp(s/2)))}});
      q.save();q.globalAlpha=fade;q.translate(px,py);q.rotate(p.w*s);q.scale(z,z);if(p.stick){q.fillStyle='#c41f28';q.beginPath();q.roundRect(-p.s,-p.s*.35,p.s*2,p.s*.7,3);q.fill()}else{q.fillStyle=i%2?'#241a17':'#4a3128';q.beginPath();q.moveTo(-p.s*.8,-p.s*.3);q.lineTo(0,-p.s*.8);q.lineTo(p.s*.7,0);q.lineTo(p.s*.1,p.s*.7);q.closePath();q.fill()}q.restore()});
    /* трещины на стекле */
    if(!lite){const k=out3(age/220),al=fade*(1-clamp((age-2800)/1500));if(al>0){q.save();q.translate(x,y);q.lineJoin='miter';
      for(const[w,col,o]of[[4,'#000',.55],[1.6,'#fff',.9]]){q.globalAlpha=al*o;q.strokeStyle=col;q.lineWidth=w;cracks.forEach((path,n)=>{q.beginPath();q.moveTo(0,0);for(let i=0;i<path.length*k;i++)q.lineTo(...path[i]);q.stroke();const b=path[2],e=cracks[(n+1)%cracks.length][2];if(b&&e&&n%3){q.beginPath();q.moveTo(...b);q.lineTo(...e);q.stroke()}})}q.restore()}}
    /* закопчённый получатель */
    const soot=fade*clamp((age-500)/300);if(soot>0){q.save();q.globalAlpha=soot*.88;q.fillStyle='#17110f';q.beginPath();q.arc(x,y,R+1,0,TAU);q.fill();q.globalAlpha=soot;const blink=Math.sin(age/260)>.94?.15:1;for(const d of [-1,1]){q.fillStyle='#fff';q.beginPath();q.ellipse(x+d*R*.36,y-R*.1,R*.24,R*.28*blink,0,0,TAU);q.fill();q.fillStyle='#000';q.beginPath();q.arc(x+d*R*.36,y-R*.08,R*.09*blink,0,TAU);q.fill()}
      for(let i=0;i<5;i++){const u=(age/1100+i/5)%1;glow(x+Math.sin(u*6+i)*12,y-R-u*80,8+u*18,'#8b827e',soot*(1-u)*.7)}q.restore()}
    
    
    if(age<90){q.globalAlpha=1;q.fillStyle='#fff';q.fillRect(0,0,W,H)}
    else if(age<550){q.globalAlpha=Math.min(1,1-(age-90)/460);q.fillStyle='#fff3d0';q.fillRect(0,0,W,H)}
  };

  /* мега (каждое третье): роза — сад на весь экран, динамит — ковровая бомбардировка и гриб */
  const megaRose=(t,fade)=>{const d=t-HIT-2600;if(!mega||lite||d<0)return;at(t,HIT+2600,'mr',()=>{[262,330,392,523,659,784,1047].forEach((n,i)=>snd('triangle',n,n,1.8,.09,i*.07));navigator.vibrate?.([100,50,100,50,300]);shake(16,800)});
    for(let i=0;i<34;i++){const col=i%5,row=i/5|0,o=back((d-((i*13)%34)*45)/600);if(o<=0)continue;bloom((col+.5+(row%2?.22:-.22))*W/5,(row+.5)*H/7,W*.17*o,clamp(o),d/1500*(i%2?1:-1)+i,fade)}
    for(let i=0;i<rain.length;i++){const p=rain[i],e=d-p.u*500;if(e<0)continue;petal((p.v*W+e*.35*p.f)%(W+60)-30,(p.u*H+e*.22)%H,p.s*1.7,e/200+p.h,fade,Math.cos(e/150+p.h))}
    bloom(W/2,H*.5,S*.46*back((d-900)/700),clamp((d-900)/1400),d/2600,fade);
    q.globalAlpha=fade;title('РОЗОКАЛИПСИС',W/2,H*.3,Math.min(70,W*.17),d-1100,'#ffffff','#ff4777','#4a0018')};
  const megaBoom=(t,fade)=>{const d=t-HIT-1500;if(!mega||lite||d<0)return;
    for(let i=0;i<9;i++){const p=puffs[i],e=d-i*170;if(e<0)continue;const tx=W*(.12+((i*.37)%1)*.76),ty=H*(.18+((i*.53)%1)*.66);
      if(e<320){const k=e/320;bundle(tx+(1-k)*90,-60+(ty+60)*k*k,S*.13,k*9,0,t);continue}
      const u=e-320;at(t,HIT+1820+i*170,'c'+i,()=>{boomSnd(.7,.7,500+i*80);snd('sine',90-i*4,25,.5,.5);navigator.vibrate?.(60);shake(14,220)});
      light(()=>{glow(tx,ty,S*.42*out3(u/220),'#ff5a0a',fade*(1-u/800));glow(tx,ty,S*.2,'#fff3c4',1-u/250);if(u<500){q.globalAlpha=1-u/500;q.strokeStyle='#ffd27a';q.lineWidth=10*(1-u/500)+1;q.beginPath();q.arc(tx,ty,out3(u/500)*S*.45,0,TAU);q.stroke()}
        for(let j=0;j<20;j++){const z=sparks[(i*20+j)%sparks.length],r=out3(u/600)*S*.4*z.v;glow(tx+Math.cos(z.a)*r,ty+Math.sin(z.a)*r+u*u*.0002,z.s*3,'#ffb327',fade*(1-u/900))}})}
    const n=d-2200;if(n<0)return;at(t,HIT+3700,'nuke',()=>{boomSnd(3,1,260);snd('sine',60,18,2.5,1);snd('sawtooth',220,25,1.6,.4);navigator.vibrate?.([500,80,500]);shake(40,1600)});
    const g2=out3(n/900),top=H*(.85-.5*out3(n/1800));q.globalAlpha=fade*clamp(n/200)*.85;q.fillStyle='#160502';q.fillRect(0,0,W,H);
    for(let i=0;i<puffs.length;i++){const p=puffs[i],u=(p.u+n/1500)%1;glow(W/2+Math.sin(u*9+p.a)*W*.07,top+(H-top)*u,W*.2*p.s*g2,i%3?'#8a2a0c':'#3a2420',fade*.8)}
    light(()=>{for(let i=0;i<puffs.length;i++){const p=puffs[i],a=p.a+n/700*(Math.cos(p.a)>0?1:-1);glow(W/2+Math.cos(a)*W*.42*g2*p.v,top+Math.sin(a)*H*.11*g2*(.3+p.v),W*.24*p.s*g2,['#ff3b0a','#ff7a12','#ffb327','#ffe79a'][i%4],fade*.75)}
      glow(W/2,top,W*.75*g2,'#fff3c4',fade*(1-n/1800));for(let i=0;i<3;i++){const k=(n-i*160)/1100;if(k<0||k>1)continue;q.globalAlpha=1-k;q.strokeStyle='#ffe0a0';q.lineWidth=30*(1-k)+1;q.beginPath();q.ellipse(W/2,H*.86,out3(k)*W*1.2,out3(k)*H*.16,0,0,TAU);q.stroke()}});
    q.globalAlpha=fade;title('ДИНАМАГЕДДОН',W/2,H*.68,Math.min(64,W*.155),n-300,'#fff6b8','#ff5a14','#3a0b00');
    if(n<350){q.globalAlpha=1-n/350;q.fillStyle='#fff3d0';q.fillRect(0,0,W,H)}};
  const step=now=>{
    const t=Math.max(0,now-T0),node=target(id);
    if(!gifts.has(c))return;perf(now);q.clearRect(0,0,W,H);
    if(t>END||!node){c.remove();gifts.delete(c);return}
    const b=node.getBoundingClientRect();
    q.save();(rose?drawRose:drawBoom)(t,b.left+b.width/2,b.top+b.height/2,b.width/2||20,clamp((END-t)/700));q.restore();
    const out=clamp((END-t)/700);q.save();(rose?megaRose:megaBoom)(t,out);q.restore();
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};
const channel=db.channel('splat-camp').on('broadcast',{event:'splat'},({payload})=>{if(payload&&payload.by===leader()&&/^\d+$/.test(payload.id))launch(payload.id,payload.kind)}).subscribe();
const bar=document.createElement('div');bar.id='splatBar';bar.hidden=true;document.body.append(bar);
const css=document.createElement('style');css.textContent='#log .msg .ava,#log .msg .ava *{-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}#splatBar{padding:6px;border-radius:32px;background:#1b232ef2;box-shadow:0 8px 24px #000a}';document.head.append(css);
let pick=null,hold=null,sx=0,sy=0,eat=0;
const close=()=>{bar.hidden=true;pick=null},stop=()=>{clearTimeout(hold);hold=null};
for(const k in {...K,...G}){const b=document.createElement('button');b.type='button';b.textContent=G[k]||K[k].e;b.setAttribute('aria-label','Бросить '+b.textContent);
  b.onclick=()=>{const id=pick;close();if(!id||!data0?.owner||performance.now()-last<900)return;last=performance.now();launch(id,k);channel.send({type:'broadcast',event:'splat',payload:{id,kind:k,by:data0.nick}});db.rpc('splat_api',{p_code:code,p_msg:+id,p_kind:k}).then(x=>{if(x.error)console.warn('splat',x.error.message)})};bar.append(b)}
const avaOf=e=>data0?.owner&&e.target.closest?.('#log .msg:not(.system) .ava');
window.addEventListener('pointerdown',e=>{if(!bar.hidden&&!bar.contains(e.target))close();stop();eat=0;const a=avaOf(e);if(!a)return;sx=e.clientX;sy=e.clientY;
  hold=setTimeout(()=>{hold=null;eat=Date.now();pick=a.closest('.msg').dataset.id;bar.hidden=false;const r=a.getBoundingClientRect(),w=bar.offsetWidth,h=bar.offsetHeight;
    bar.style.left=Math.max(8,Math.min(innerWidth-w-8,r.left+r.width/2-w/2))+'px';bar.style.top=(r.top-h-10>60?r.top-h-10:r.bottom+10)+'px';navigator.vibrate?.(30);tone('triangle',500,900,.12,.15)},450)},true);
window.addEventListener('pointermove',e=>{if(hold&&Math.hypot(e.clientX-sx,e.clientY-sy)>12)stop()},true);
for(const n of ['pointerup','pointercancel'])window.addEventListener(n,stop,true);
window.addEventListener('contextmenu',e=>{if(avaOf(e))e.preventDefault()},true);
window.addEventListener('click',e=>{if(eat&&Date.now()-eat<1500&&avaOf(e)){eat=0;e.preventDefault();e.stopImmediatePropagation()}},true);
document.getElementById('log')?.addEventListener('scroll',close,{passive:true});
document.querySelector('nav')?.addEventListener('click',close);
})();

let reply=null;const tr={};
let chatBeforeEdit='';
const clearChatEdit=()=>{const f=$('#cf');if(!f)return;delete f.dataset.editId;delete f.dataset.editQuote;const input=f.elements.body,button=f.querySelector('.main');if(input)input.placeholder='Сообщение союзникам';if(button)button.textContent='➤';f.querySelector('#chatEditNotice')?.remove()};
const setReply=m=>{reply=m;const r=$('#reply');r.hidden=!m;r.replaceChildren();if(!m)return;const quote=el('span'),x=el('span','×');quote.className='cv-reply';x.className='cv-x';quote.append(el('b',m.nick),el('span',m.text.slice(0,60)));r.append(quote,x);r.setAttribute('aria-label','Отменить ответ: '+m.nick)};
$('#reply').onclick=()=>setReply(null);
const foreign=x=>(['ru','uk','bg'].includes(lang)?/[a-z\u0600-\u06ff\u3040-\u9fff]{2}/i:/[\u0400-\u04ff\u0600-\u06ff\u3040-\u9fff]{2}/).test(x.replace(/https?:\S+|@\S+/g,''));
const translateMsg=async(id,text,box)=>{if(!localStorage.getItem('translateOk')){if(!confirm('Для перевода текст сообщения будет отправлен в Google Translate. Продолжить?'))return;localStorage.setItem('translateOk','1')}try{const r=await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl='+lang+'&dt=t&q='+encodeURIComponent(text));tr[id+lang]=(await r.json())[0].map(x=>x[0]).join('');box.textContent=tr[id+lang];box.hidden=false}catch(e){say(t('Не получилось'))}};
function nextChatText(current,sent,editing,previous){
  if(current!==sent)return current;
  return editing?previous:'';
}
const form=(id,action,prep=x=>x)=>$(id).onsubmit=async ev=>{
  ev.preventDefault();const f=ev.target,button=f.querySelector('.main');if(button.disabled)return;
  const v=Object.fromEntries(new FormData(f)),file=v.photo;delete v.photo;
  const editing=(action==='news'||action==='chat')&&!!f.dataset.editId,requestAction=editing?(action==='news'?'edit_news':'edit_chat'):action;
  if(editing)v.id=f.dataset.editId;
  if(action==='chat'&&!v.body.trim()&&!file?.size)return;
  const sentText=v.body;
  button.disabled=true;
  try{
    if(file?.size){v.img=await shrink(file);if(action==='chat'&&!v.body.trim())v.body='📷'}
    const d=await api(requestAction,prep(v));
    if(action==='news'&&!editing)db.functions.invoke('push',{body:{code,action:'send',kind:'news'}}).catch(()=>{});
    const keepNick=action==='profile'?f.elements.nick?.value:null;
    const pending=action==='chat'?nextChatText(f.elements.body.value,sentText,editing,chatBeforeEdit):'';
    f.reset();
    if(action==='chat'){f.elements.body.value=pending;chatBeforeEdit=''}
    if(action==='profile'&&f.elements.nick){f.elements.nick.value=keepNick||'';$('#nickEdit').hidden=true;$('#profileNickRow').hidden=false}delete f.dataset.editId;if(action==='chat'){clearChatEdit();$('#cf [name=body]').placeholder='Сообщение союзникам'}
    if(action==='news'){button.textContent='Опубликовать';$('#newsCancelEdit').hidden=true}
    say(action==='chat'?'':t('Готово.'));
    if(action==='chat'&&!pending){$('#cf [name=body]')?.blur();const toEnd=()=>{window.scrollTo(0,0);$('#log').scrollTop=1e9};toEnd();[100,350,700].forEach(ms=>setTimeout(toEnd,ms));}
    if(d.code){const l=$('#link');l.hidden=false;l.value=location.origin+location.pathname+'#'+d.code;l.select();navigator.clipboard&&navigator.clipboard.writeText(l.value).catch(()=>{});say(t('Скопируйте ссылку и отправьте лично союзнику.'))}
  }catch(e){say(e?.message==='taken'?t('Этот ник уже занят.'):e?.message==='nick_cooldown'?'Имя можно менять только один раз в 24 часа.':e?.message==='game_id_immutable'?'Игровой ID нельзя изменить.':t('Не получилось')+': '+(e?.message||'📷'))}
  finally{button.disabled=false}
};
document.querySelectorAll('[data-theme-choice]').forEach(x=>x.onclick=()=>{theme=x.dataset.themeChoice;localStorage.setItem('theme',theme);localStorage.setItem('theme-migrated-3','1');themeLabel()});
$('#lang').onchange=e=>{lang=e.target.value;localStorage.setItem('lang',lang);translate();label();seen='';data0&&render(data0)};
$('#toNews').onclick=()=>document.querySelector('[data-t=news]').click();
$('#chatTab').onclick=()=>{if($('#dm'))closeDmPanel();document.querySelectorAll('#chat>.tabs button').forEach(b=>b.classList.toggle('on',b.id==='chatTab'));setPageTitle('Чат')};
form('#pf','profile');
function hqFilter(){const q=$('#hqSearch').value.trim().toLowerCase();for(const a of $('#members').children)a.hidden=!a.dataset.nick.includes(q)}
$('#hqSearch').oninput=hqFilter;
$('#editNick').onclick=()=>{if($('#editNick').disabled)return;$('#profileNickRow').hidden=true;$('#nickEdit').hidden=false;const input=$('#pf [name=nick]');input.value=data0?.nick||input.dataset.saved||'';input.focus()};
$('#cancelNick').onclick=()=>{$('#nickEdit').hidden=true;$('#profileNickRow').hidden=false};

$('#pfPhoto').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button.main'),input=f.elements.photo,file=input.files[0];if(!file?.size){say('Сначала выберите фотографию.');return}const nick=data0?.nick||$('#pf [name=nick]').dataset.saved||$('#pf [name=nick]').value.trim();if(!nick){say('Не удалось определить ник профиля.');return}b.disabled=true;try{const img=await shrink(file);await api('profile',{nick,img});f.reset();$('#fname').textContent='';say('Фотография профиля обновлена.')}catch(err){say(t('Не получилось')+': '+(err?.message||''))}finally{input.value='';$('#fname').textContent='';b.disabled=false}};
const vsAvatarFile=el('input');vsAvatarFile.type='file';vsAvatarFile.id='vsAvatarFile';vsAvatarFile.accept='image/*';vsAvatarFile.hidden=true;
vsAvatarFile.onchange=()=>{const file=vsAvatarFile.files?.[0];if(!file)return;if(data0?.owner!==true){say('Нет доступа к настройке аватара VS.');vsAvatarFile.value='';return}openVsAvatarCrop(file)};
document.body.append(vsAvatarFile);
const openVsAvatarCrop=(file,custom)=>{
  const url=URL.createObjectURL(file),img=new Image(),overlay=el('div'),canvas=el('canvas'),zoom=el('input'),hint=el('small'),actions=el('div'),cancel=el('button','Отмена'),save=el('button','Сохранить аватар');
  overlay.id='vsCrop';canvas.width=canvas.height=512;zoom.type='range';zoom.min='1';zoom.max='3';zoom.step='.01';zoom.value='1';zoom.disabled=true;
  hint.textContent='Перемещай фото пальцем и настрой масштаб ползунком.';
  actions.className='vs-crop-actions';cancel.type=save.type='button';save.className='main';save.disabled=true;
  actions.append(cancel,save);overlay.append(el('h3',custom?.title||'Кадрирование VS'),canvas,zoom,hint,actions);
  let x=0,y=0,w=0,h=0,base=1,pointer=null,closed=false;
  const ctx=canvas.getContext('2d');
  const clamp=()=>{x=Math.min(0,Math.max(512-w,x));y=Math.min(0,Math.max(512-h,y))};
  const draw=()=>{if(!img.naturalWidth)return;clamp();ctx.clearRect(0,0,512,512);ctx.fillStyle='#111';ctx.fillRect(0,0,512,512);ctx.drawImage(img,x,y,w,h)};
  const finish=()=>{if(closed)return;closed=true;overlay.remove();URL.revokeObjectURL(url);vsAvatarFile.value=''};
  cancel.onclick=finish;
  zoom.oninput=()=>{const next=base*Number(zoom.value),ratio=next/w;x=256-(256-x)*ratio;y=256-(256-y)*ratio;w=img.naturalWidth*next;h=img.naturalHeight*next;draw()};
  canvas.style.touchAction='none';
  canvas.onpointerdown=e=>{if(!img.naturalWidth)return;pointer={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!pointer||pointer.id!==e.pointerId)return;const k=512/canvas.getBoundingClientRect().width;x+=(e.clientX-pointer.x)*k;y+=(e.clientY-pointer.y)*k;pointer.x=e.clientX;pointer.y=e.clientY;draw()};
  canvas.onpointerup=canvas.onpointercancel=()=>{pointer=null};
  overlay.addEventListener('click',e=>{if(e.target===overlay)finish()});
  save.onclick=async()=>{if(!img.naturalWidth||save.disabled)return;save.disabled=true;cancel.disabled=true;try{const image=canvas.toDataURL('image/jpeg',.88);if(custom){await custom.save(image);finish();return}const{error}=await db.rpc('vs_bot_avatar',{p_code:code,p_img:image});if(error)throw error;const{data:storedAvatar,error:readError}=await db.rpc('vs_bot_avatar',{p_code:code});if(readError)throw readError;if(!storedAvatar)throw new Error('Аватар не найден после сохранения');vsAvatarCache=storedAvatar;vsAvatarLoaded=true;finish();await api();say('Аватар бота VS обновлён.')}catch(err){save.disabled=false;cancel.disabled=false;say((custom?'Не удалось изменить аватар группы: ':'Не удалось изменить аватар VS: ')+(err?.message||err))}};
  img.onload=()=>{base=512/Math.min(img.naturalWidth,img.naturalHeight);w=img.naturalWidth*base;h=img.naturalHeight*base;x=(512-w)/2;y=(512-h)/2;zoom.value='1';zoom.disabled=false;save.disabled=false;draw()};
  img.onerror=()=>{finish();say('Не удалось прочитать изображение')};
  document.body.append(overlay);img.src=url;
};
$('#passwordForm').onsubmit=async e=>{e.preventDefault();const f=e.currentTarget,b=f.querySelector('button'),current=f.elements.currentPassword.value,password=f.elements.password.value;if(password.length<8){say(t('Пароль должен содержать не менее 8 символов.'));return}b.disabled=true;try{const{error}=await db.rpc('change_camp_password',{p_code:code,p_current_password:current,p_new_password:password});if(error)throw error;f.reset();say('Пароль изменён. Текущий и предыдущий пароли повторно использовать нельзя.')}catch(err){const msg=err?.message||'';say(msg.includes('password_reused')?'Нельзя повторно использовать текущий или предыдущий пароль.':msg.includes('current_password_invalid')?'Текущий пароль указан неверно.':t('Не получилось')+': '+msg)}finally{b.disabled=false}};
$('#createRecoveryCode').onclick=async()=>{const b=$('#createRecoveryCode');if(!confirm('Создать новый код восстановления? Предыдущий код, если он был, перестанет работать.'))return;b.disabled=true;try{const{data,error}=await db.rpc('create_camp_recovery_code',{p_code:code});if(error)throw error;$('#recoveryCode').textContent=data;$('#recoveryCodeBox').hidden=false;$('#recoveryHelp').textContent='Это код восстановления аккаунта. Скопируйте и сохраните его сейчас в надёжном месте отдельно от пароля. Он показывается только один раз; если потеряете код, создайте новый. Никому его не отправляйте.'}catch(err){say('Не удалось создать код восстановления: '+(err?.message||''))}finally{b.disabled=false}};
$('#copyRecoveryCode').onclick=()=>{const value=$('#recoveryCode').textContent;navigator.clipboard?.writeText(value).then(()=>say('Код скопирован. Сохраните его в надёжном месте.'),()=>prompt('Скопируйте код восстановления:',value))};
$('#out').onclick=e=>{const b=e.target;if(!b.dataset.s){b.dataset.s=1;b.textContent='Точно выйти?';return}localStorage.removeItem('lastCode');localStorage.removeItem('code');sessionStorage.removeItem('code');history.replaceState(null,'',location.pathname);location.reload()};
// кадрирование фото
$('#pfPhoto [name=photo]').addEventListener('change',e=>{const input=e.target,file=input.files[0];if(!file)return;
  const img=new Image(),d=el('div'),c=el('canvas'),z=el('input'),ok=el('button','Готово'),no=el('button','Отмена'),S=600;
  d.id='crop';c.width=c.height=S;z.type='range';z.min=1;z.max=4;z.step=.01;z.value=1;ok.className='main';d.append(c,z,ok,no);
  let x=0,y=0,p;const draw=()=>{const k=S/Math.min(img.width,img.height)*z.value,w=img.width*k,h=img.height*k;x=Math.min(0,Math.max(S-w,x));y=Math.min(0,Math.max(S-h,y));c.getContext('2d').drawImage(img,x,y,w,h)};
  let old=1;z.oninput=()=>{const r=z.value/old;x=S/2-(S/2-x)*r;y=S/2-(S/2-y)*r;old=z.value;draw()};
  c.onpointerdown=e=>{p=[e.clientX,e.clientY];c.setPointerCapture(e.pointerId)};c.onpointerup=c.onpointercancel=()=>p=null;
  c.onpointermove=e=>{if(!p)return;const k=S/c.clientWidth;x+=(e.clientX-p[0])*k;y+=(e.clientY-p[1])*k;p=[e.clientX,e.clientY];draw()};
  no.onclick=()=>{input.value='';$('#fname').textContent='';d.remove();URL.revokeObjectURL(img.src)};
  ok.onclick=()=>c.toBlob(b=>{if(!b)return;const dt=new DataTransfer();dt.items.add(new File([b],'avatar.jpg',{type:'image/jpeg'}));input.files=dt.files;d.remove();URL.revokeObjectURL(img.src)},'image/jpeg',.85);
  img.onload=()=>{const k=S/Math.min(img.width,img.height);x=(S-img.width*k)/2;y=(S-img.height*k)/2;document.body.append(d);draw()};img.src=URL.createObjectURL(file)});
const DM_TEST_BOT='Тест-бот';
let dmWith=null,dmSeen='',unread={},dmReady=false,lastIn=null,listSeen='',dmHoldInProgress=false,dmReply=null,dmContactsOpen=false;
let dmListCache=null;
const dmPendingByTarget=Object.create(null);
const dmTotal=()=>Object.values(unread).reduce((a,b)=>a+b,0);
paintDm=()=>{const n=dmTotal(),label=t('Личные');
  if(n)$('#dmTab').dataset.n=n>99?'99+':n;else delete $('#dmTab').dataset.n;
  $('#dmTab > span').textContent=label;const tile=$('.tiles [data-tile=dm] span');if(tile)tile.textContent=label;
  const nav=$('nav [data-t=chat]');if(chatN+n)nav.dataset.n=chatN+n>99?'99+':chatN+n;else delete nav.dataset.n};
const dmCall=async(body,w)=>{const{data,error}=await db.rpc('dm',{p_code:code,p_with:w,p_body:body||null});if(error)throw error;return data};
window.chatCtx={data:()=>data0,list:()=>dmListCache,setList:v=>{dmListCache=v},call:(body,w)=>dmCall(body,w),person:n=>personByNick(n),seen:(...x)=>seenEl(...x),photo:id=>photo(id),say:m=>say(m),upload:f=>upload(f),image:id=>db.rpc('api',{p_code:code,p_action:'img',p_data:{id}}).then(r=>{if(r.error)throw r.error;return r.data}),refresh:()=>{if(!dmWith)return;dmSeen='';dmPoll().catch(showNetworkError)}};
  /* Личный чат: черновики, переход по цитате, закреп, поиск, пересылка, «печатает» */
  const store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k)||'';v?localStorage.setItem(k,v):localStorage.removeItem(k)}catch(_){}return''};
  const dmKey=(kind,w)=>'syndicate-dm-'+kind+':'+code+':'+w;
  const dmInput=()=>document.querySelector('#dm form>input:not([type=file])');
  const jumpTo=row=>{if(!row)return;row.scrollIntoView({block:'center',behavior:'smooth'});row.animate([{background:'#55b4ff55'},{background:'transparent'}],{duration:1400})};
  const paintPin=box=>{
    document.querySelector('#dmPinBar')?.remove();
    let pin;try{pin=JSON.parse(store(dmKey('pin',dmWith)))}catch(_){return}
    const bar=el('div');bar.id='dmPinBar';bar.style.cssText='display:flex;gap:8px;align-items:center;margin:4px 0';
    const go=el('button','📌 '+pin.text),off=el('button','✕');go.type=off.type='button';
    go.style.cssText='flex:1;min-width:0;text-align:left;overflow:hidden;white-space:nowrap;text-overflow:ellipsis';off.style.cssText='flex:0 0 auto;width:auto';
    go.onclick=()=>jumpTo(box.querySelector('.msg[data-id="'+Number(pin.id)+'"]'));
    off.onclick=()=>{store(dmKey('pin',dmWith),'');bar.remove()};
    bar.append(go,off);(box.closest('.dm-wall-stage')||box).before(bar);
  };
  const dmExtras=box=>{
    const input=dmInput(),head=document.querySelector('#dm .dm-head:not(.dm-navigation)')||box.parentElement?.querySelector('.dm-head');
    if(input&&!input.dataset.draft){input.dataset.draft='1';if(!input.value)input.value=store(dmKey('draft',dmWith))}
    if(head)addChatSearch(box,head);
    paintPin(box);
  };
  let typingSent=0,typingFrom=null,typingTimer=0;
  const listenTyping=()=>{
    if(typingFrom||!data0?.nick)return;
    typingFrom=db.channel('t:'+data0.nick).on('broadcast',{event:'typing'},({payload})=>{
      if(payload?.from!==dmWith)return;
      const x=document.querySelector('.dm-head [data-seen]');if(!x)return;
      x.dataset.typing='1';x.textContent='печатает…';clearTimeout(typingTimer);
      typingTimer=setTimeout(()=>{delete x.dataset.typing;fillSeen(x)},3500);
    }).subscribe();
  };
  document.addEventListener('input',e=>{
    if(e.target!==dmInput()||!dmWith)return;
    store(dmKey('draft',dmWith),e.target.value);
    if(!data0?.nick||String(dmWith).startsWith('group:')||!e.target.value||Date.now()-typingSent<2500)return;
    typingSent=Date.now();
    const ch=db.channel('t:'+dmWith);ch.send({type:'broadcast',event:'typing',payload:{from:data0.nick}}).finally(()=>{if(ch!==typingFrom)db.removeChannel(ch)});
  });
  document.addEventListener('submit',e=>{if(!e.target.closest('#dm'))return;const w=dmWith,i=dmInput();setTimeout(()=>store(dmKey('draft',w),i?.value||''),0)});


Object.assign(L,{
'Кого пригласить?':['Кого запросити?','Who to invite?'],
'Найти участника':['Знайти учасника','Find a member'],
'В сети':['У мережі','Online'],
'Не в сети':['Не в мережі','Offline'],
'Нет доступных контактов для отправки.':['Немає доступних контактів для надсилання.','No contacts available to send to.'],
'🃏 Приглашаю сыграть в Дурака! Код стола: ':['🃏 Запрошую зіграти в Дурня! Код столу: ','🃏 Join me for a game of Durak! Table code: '],
'. Нажми на это сообщение, чтобы сесть за стол.':['. Натисни на це повідомлення, щоб сісти за стіл.','. Tap this message to join the table.']
});
Object.assign(X,{
'Кого пригласить?':['Wen einladen?','Кого да поканя?','من تريد دعوته؟'],
'Найти участника':['Mitglied suchen','Намери участник','البحث عن عضو'],
'В сети':['Online','На линия','متصل'],
'Не в сети':['Offline','Извън линия','غير متصل'],
'Нет доступных контактов для отправки.':['Keine Kontakte zum Senden verfügbar.','Няма налични контакти за изпращане.','لا توجد جهات اتصال متاحة للإرسال إليها.'],
'🃏 Приглашаю сыграть в Дурака! Код стола: ':['🃏 Komm zu einer Durak-Runde! Tischcode: ','🃏 Каня те на игра на Дурак! Код на масата: ','🃏 أدعوك للعب دوراك! رمز الطاولة: '],
'. Нажми на это сообщение, чтобы сесть за стол.':['. Tippe auf diese Nachricht, um dem Tisch beizutreten.','. Натисни това съобщение, за да се присъединиш към масата.','. اضغط على هذه الرسالة للانضمام إلى الطاولة.']
});
window.syndicateSendGameInvite=async tableCode=>{
  const people=(data0?.people||[]).filter(p=>p.nick!==data0?.nick&&p.nick!=='VS');
  if(!people.length){say(t('Нет доступных контактов для отправки.'));return}
  document.querySelector('.game-invite-backdrop')?.remove();
  const backdrop=el('div');backdrop.className='game-invite-backdrop';
  Object.assign(backdrop.style,{position:'fixed',inset:'0',zIndex:'2147483000',display:'flex',alignItems:'center',justifyContent:'center',padding:'18px',background:'rgba(0,0,0,.72)'});
  const modal=el('div');modal.className='dm-modal game-invite-modal';
  Object.assign(modal.style,{zIndex:'2147483001',width:'calc(100vw - 36px)',maxWidth:'420px',maxHeight:'min(70vh,560px)',minWidth:'0',boxSizing:'border-box',display:'flex',flexDirection:'column',gap:'10px',padding:'16px',overflow:'hidden',background:'#1d2b3c',border:'2px solid #52677e',borderRadius:'18px',boxShadow:'0 16px 48px #000b'});
  modal.style.setProperty('position','fixed','important');
  modal.style.setProperty('top','50%','important');
  modal.style.setProperty('left','50%','important');
  modal.style.setProperty('right','auto','important');
  modal.style.setProperty('bottom','auto','important');
  modal.style.setProperty('transform','translate(-50%,-50%)','important');
  const head=el('div');head.className='dm-modal-head';
  const heading=el('h3',t('Кого пригласить?'));
  const close=el('button','✕');close.type='button';close.className='dm-modal-close';close.onclick=()=>backdrop.remove();
  head.append(heading,close);modal.append(head);
  const search=el('input');search.type='search';search.placeholder=t('Найти участника');search.className='dm-group-search';search.autocomplete='off';modal.append(search);
  const list=el('div');list.className='dm-contacts';Object.assign(list.style,{display:'flex',flexDirection:'column',gap:'6px',overflowY:'auto',minHeight:'90px',maxHeight:'38vh'});modal.append(list);
  const invite=t('🃏 Приглашаю сыграть в Дурака! Код стола: ')+String(tableCode)+t('. Нажми на это сообщение, чтобы сесть за стол.');
  const rows=[];
  for(const person of people){
    const row=el('button');row.type='button';row.className='dm-contact';row.style.width='100%';
    const name=el('span',person.nick);name.className='dm-contact-name';
    const status=el('small',t(person.online?'В сети':'Не в сети'));status.className='dm-contact-status';
    row.append(name,status);row.onclick=async()=>{
      row.disabled=true;status.textContent='Отправка…';
      try{
        const result=await dmCall(invite,person.nick);
        const messageId=(result?.list||[]).find(m=>m.mine)?.id;
        if(messageId)Promise.resolve().then(()=>db.functions.invoke('push',{body:{code,action:'send',kind:'dm',to:person.nick,item_id:messageId}})).catch(e=>console.warn('Game invite push failed:',e));
        backdrop.remove();say('Приглашение отправлено: '+person.nick);
        dmSeen='';listSeen='';dmPoll().catch(showNetworkError);
      }catch(error){status.textContent='Не отправлено';row.disabled=false;say('Не удалось отправить приглашение: '+(error?.message||error))}
    };
    rows.push({row,nick:person.nick.toLocaleLowerCase()});list.append(row);
  }
  search.oninput=()=>{const q=search.value.trim().toLocaleLowerCase();for(const x of rows)x.row.hidden=!x.nick.includes(q)};
  const cancel=el('button','Отмена');cancel.type='button';cancel.onclick=()=>backdrop.remove();modal.append(cancel);
  backdrop.addEventListener('click',e=>{if(e.target===backdrop)backdrop.remove()});
  backdrop.append(modal);document.body.append(backdrop);
};

let dmPresenceBusy=false;
const syncDmPresence=()=>{
  if(dmPresenceBusy)return;
  const peer=(!document.hidden&&dmWith&&!String(dmWith).startsWith('group:')&&$('#dm'))?dmWith:null;
  dmPresenceBusy=true;
  Promise.resolve(db.rpc('dm_presence_set',{p_code:code,p_with:peer}))
    .then(({error})=>{if(error)console.warn('DM presence update failed:',error)})
    .catch(err=>console.warn('DM presence update failed:',err))
    .finally(()=>{dmPresenceBusy=false});
};
document.addEventListener('visibilitychange',syncDmPresence);
const personByNick=nick=>(data0?.people||[]).find(p=>p.nick===nick);
const fmtDmTime=value=>value?new Date(value).toLocaleString(lang,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Новый чат';
const dmPreview=value=>{const raw=String(value||'').trim();const attach=/^((?:[^\n:]{1,40}: )?)(?:https?:\/\/\S+\/storage\/v1\/object\/\S*|data:\S+)$/i;let decoded=raw;try{decoded=decodeURIComponent(raw)}catch(_){}if(/голосовое сообщение\.(?:webm|m4a)(?:$|[?#])/i.test(decoded))return'🎤 Голосовое сообщение';const hit=raw.match(attach);if(hit)return hit[1]+'📎 Вложение';return raw.replace(/\r/g,'').replace(/\n/g,'\n').split('\n').map(line=>line.trim()).find(Boolean)?.replace(/^⚔️\s*/u,'').slice(0,100)||''};
const applyVsAvatar=(node,src)=>{node.classList.add('vs-avatar');node.style.background='linear-gradient(145deg,#321018 0%,#8d1d2c 48%,#180b12 100%)';if(src){const img=el('img');img.alt='VS';img.src=src;node.replaceChildren(img)}else{const mark=el('span','VS');mark.className='vs-mark';node.replaceChildren(mark)}return node}; const groupAvatars={};
const showGroupAvatar=(node,id,at)=>{node.dataset.at=at||'';if(!at)return;const key=id+'|'+at;
  groupAvatars[key]??=db.rpc('dm_group_avatar',{p_code:code,p_group:id}).then(r=>{if(r.error||!r.data){delete groupAvatars[key];return''}return r.data});
  groupAvatars[key].then(src=>{if(!src||node.dataset.at!==at)return;const img=el('img');img.alt='';img.src=src;node.replaceChildren(img)})};
const dmRow=(title,preview,time,count,person,group,click)=>{
  preview=String(preview||'').replace(/↪ Переслано от .*\n/,'↪ ');
  const b=el('button');b.type='button';b.className='dm-row';b.onclick=click;
  const av=el('div');av.className='dm-avatar';
  if(group){av.textContent='👥';showGroupAvatar(av,group.id,group.at)}
  else if(title===DM_TEST_BOT)av.textContent='🤖';
  else if(title==='VS')applyVsAvatar(av,person?.avatar);
  else if(person?.avatar)av.append(photo(person.avatar));
  else av.textContent=[...title][0]?.toUpperCase()||'?';
  if(!group&&person?.frame)av.classList.add('f-'+person.frame);
  const info=el('div');info.className='dm-info';const titleLine=el('div');titleLine.className='dm-title-line';titleLine.append(el('strong',title));if(!group&&person){const presence=el('i');presence.className='dm-presence'+(person.online?' is-online':'');presence.setAttribute('aria-label',person.online?'В сети':'Не в сети');presence.title=person.online?'В сети':'Не в сети';titleLine.append(presence)}info.append(titleLine,...(!group&&person&&!person.online&&title!=='VS'?[seenEl(person.nick)]:[]),el('span',dmPreview(preview)||'Нет сообщений'),el('small',fmtDmTime(time)));
  const meta=el('div');meta.className='dm-meta';
  if(count>0){const dot=el('span',count>99?'99+':String(count));dot.className='dm-unread count';meta.append(dot)}
  else if(person?.online)meta.append(el('span')); 
  b.append(av,info,meta);return b;
};
const showDmList=(box,d)=>{
  const list=el('div');list.className='dm-list';
  const head=el('div');head.className='dm-head';head.append(el('h3','Личные сообщения'));
  const create=el('button','＋ Создать группу');create.type='button';create.onclick=()=>createGroup(box);
  head.append(create);
  const search=el('input');search.type='search';search.className='dm-search';search.placeholder='Поиск по переписке';search.setAttribute('aria-label','Поиск по переписке');search.value=window.dmQuery||'';
  const filter=()=>{const q=(window.dmQuery=search.value).trim().toLowerCase();list.querySelectorAll('.dm-conversation-row').forEach(r=>{r.hidden=!r.textContent.toLowerCase().includes(q)})};
  search.oninput=filter;box.replaceChildren(head,search,list);
  const groups=d.groups||[],convs=d.conversations||[];
  const items=[
    ...groups.map(g=>({kind:'group',id:g.id,title:g.name,preview:g.preview,time:g.last_at,avatarAt:g.avatar_at,count:+g.unread||0,members:g.members})),
    ...convs.map(c=>({kind:'direct',title:c.nick,preview:c.preview,time:c.last_at,count:+c.unread||0}))
  ].sort((a,b)=>(b.time?new Date(b.time).getTime():0)-(a.time?new Date(a.time).getTime():0));
  for(const item of items){
    const p=item.kind==='direct'?personByNick(item.title):null;
    const row=el('div');row.className='dm-conversation-row';
    const conversation=dmRow(item.title,item.preview,item.time,item.count,p,item.kind==='group'?{id:item.id,at:item.avatarAt}:false,()=>item.kind==='group'?openGroup(item.id,item.title):openDm(item.title));
    if(item.kind==='direct'){
      conversation.title='Удерживайте, чтобы удалить переписку';
      let holdTimer=null,holdX=0,holdY=0,suppressConversationClick=false;
      const clearConversationHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=null}};
      const deleteConversation=async()=>{
        if(!confirm('Полностью удалить всю переписку с «'+item.title+'» для обоих участников? Это действие нельзя отменить.'))return;
        conversation.disabled=true;
        try{const{error}=await db.rpc('dm_conversation_delete',{p_code:code,p_with:item.title});if(error)throw error;dmSeen='';await dmPoll();say('Диалог полностью удалён.')}
        catch(err){conversation.disabled=false;say('Не удалось удалить диалог: '+(err?.message||err))}
      };
      const triggerConversationDelete=()=>{
        clearConversationHold();suppressConversationClick=true;deleteConversation();
      };
      conversation.addEventListener('pointerdown',e=>{
        if(e.button!==undefined&&e.button!==0)return;
        holdX=e.clientX;holdY=e.clientY;suppressConversationClick=false;clearConversationHold();
        holdTimer=setTimeout(triggerConversationDelete,650);
      });
      conversation.addEventListener('pointermove',e=>{
        if(Math.abs(e.clientX-holdX)>14||Math.abs(e.clientY-holdY)>14)clearConversationHold();
      });
      conversation.addEventListener('pointerup',clearConversationHold);
      conversation.addEventListener('pointercancel',clearConversationHold);
      conversation.addEventListener('click',e=>{
        if(!suppressConversationClick)return;
        e.preventDefault();e.stopImmediatePropagation();suppressConversationClick=false;
      },true);
      conversation.addEventListener('contextmenu',e=>{
        e.preventDefault();triggerConversationDelete();
      });
    }
    row.append(conversation);
    list.append(row);
  }
  filter();
  const actions=el('div');actions.className='dm-actions';
  const contacts=el('button','👤 Контакты');contacts.type='button';contacts.onclick=()=>showContacts(box);
  actions.append(contacts);box.append(actions);
  if(!items.length)list.append(el('small','Пока нет переписок. Выберите контакт или создайте группу.'));
};
const showContacts=box=>{
  dmContactsOpen=true;
  const head=el('div');head.className='dm-head';const back=el('button','← Назад');back.type='button';back.onclick=()=>{dmContactsOpen=false;listSeen='';if(dmListCache)showDmList(box,dmListCache);dmPoll().catch(showNetworkError)};
  head.append(back,el('h3','Контакты'));const list=el('div');list.className='dm-list';
  for(const p of (data0?.people||[]).filter(p=>p.nick!==data0.nick)){
    list.append(dmRow(p.nick,p.online?'● В сети':'Начать переписку',null,unread[p.nick]||0,p,false,()=>openDm(p.nick)));
  }
  box.replaceChildren(head,list);
};
const createGroup=box=>{
  const modal=el('div');modal.className='dm-modal';
  const head=el('div');head.className='dm-modal-head';
  head.append(el('h3','Создать группу'));
  const close=el('button','✕');close.type='button';close.className='dm-modal-close';close.onclick=()=>modal.remove();head.append(close);
  modal.append(head);
  const name=el('input');name.type='text';name.maxLength=48;name.placeholder='Название группы';name.className='dm-group-name';modal.append(name);
  const people=(data0?.people||[]).filter(p=>p.nick!==data0.nick);
  const search=el('input');search.type='search';search.placeholder='🔎 Найти участника';search.className='dm-group-search';modal.append(search);
  const count=el('div','Выбрано: 0');count.className='dm-group-count';modal.append(count);
  const contacts=el('div');contacts.className='dm-contacts';
  const checks=[];
  const updateCount=()=>{const n=checks.filter(x=>x.cb.checked).length;count.textContent='Выбрано: '+n};
  for(const p of people){
    const row=el('label');row.className='dm-contact';row.dataset.nick=p.nick.toLocaleLowerCase();
    const cb=el('input');cb.type='checkbox';cb.value=p.nick;
    const label=el('span',p.nick);label.className='dm-contact-name';
    const status=el('small',p.online?'В сети':'Не в сети');status.className='dm-contact-status';
    if(!p.online)label.append(seenEl(p.nick));row.append(cb,label,status);contacts.append(row);checks.push({row,cb});
    cb.addEventListener('change',updateCount);
  }
  search.addEventListener('input',()=>{const q=search.value.trim().toLocaleLowerCase();for(const x of checks)x.row.hidden=!x.row.dataset.nick.includes(q)});
  modal.append(contacts);
  const actions=el('div');actions.className='dm-actions dm-group-actions';
  const cancel=el('button','Отмена');cancel.type='button';cancel.onclick=()=>modal.remove();
  const make=el('button','Создать группу');make.type='button';make.className='main';
  make.onclick=async()=>{
    const selected=checks.filter(x=>x.cb.checked).map(x=>x.cb.value);
    if(!name.value.trim()||!selected.length){say('Укажите название и выберите хотя бы одного участника.');return}
    make.disabled=true;
    try{const{data,error}=await db.rpc('dm_group_create',{p_code:code,p_name:name.value.trim(),p_members:selected});if(error)throw error;modal.remove();await dmPoll();openGroup(data.id,name.value.trim())}
    catch(e){say('Не получилось создать группу: '+e.message)}
    finally{make.disabled=false}
  };
  actions.append(cancel,make);modal.append(actions);document.body.append(modal);name.focus();
};
let dmRequest=0,dmApplied=0,dmReactionsApplied=0;
const dmPoll=async(body)=>{
  const request=++dmRequest,initialBox=$('#dmLog'),target=dmWith;
  const switched=()=>target!==dmWith||initialBox!==$('#dmLog');
  const stale=()=>request<dmApplied||switched();
  syncDmPresence();
  const w=body||!document.hidden?dmWith:null;
  let d;
  try{d=await dmCall(body,w)}catch(error){
    // Собеседник мог быть удалён или переименован: закрываем устаревший диалог и возвращаем список.
    if(stale())return;
    if(error?.message!=='nobody'||!w||body)throw error;
    dmList();return;
  }
  if(stale())return;
  dmApplied=request;
  const before=unread,had=dmTotal();
  if(!w&&Array.isArray(d.conversations))dmListCache=d;
  unread={...(d.unread||{})};
  if(!w&&d.groups)for(const g of d.groups)unread[g.id]=+g.unread||0;
  let ring=dmReady&&dmTotal()>had;dmReady=true;
  const same=w&&w===dmWith,list=same?d.list||[]:[];
  const gav=$('#dmGroupAvatar');if(gav&&same&&d.group){const own=d.group.created_by===code,at=d.group.avatar_at||'';gav.disabled=!own;gav.title=own?'Сменить аватар группы':'Аватар группы';gav.setAttribute('aria-label',gav.title);if(!at)gav.textContent=own?'📷':'👥';else if(gav.dataset.at!==at)showGroupAvatar(gav,d.group.id,at)}
  const groupDelete=$('#dmDeleteGroup');if(groupDelete)groupDelete.hidden=!(same&&String(w).startsWith('group:')&&d.group?.created_by===code);
  if(same){const newest=Math.max(0,...list.filter(m=>!m.mine).map(m=>+new Date(m.created_at)));if(lastIn!==null&&newest>lastIn&&!before[w])ring=true;lastIn=newest}
  if(ring){beep(880,1175);if(document.hidden)document.title='('+(++missed)+') 1st Syndicate'}
  paintDm();
  // Reactions are secondary metadata: never wait for them before displaying messages.
  if(same&&list.length){
    const ids=list.map(m=>Number(m.id)).filter(Number.isFinite);
    db.rpc('dm_reaction_list',{p_code:code,p_with:w,p_ids:ids}).then(({data:reactions,error})=>{
      if(error)throw error;
      const byMessage={};for(const r of reactions||[])(byMessage[r.message_id]??=[]).push(r);

      const current=$('#dmLog');
      // Реакции могут приходить медленнее опроса сообщений.
      if(!switched()&&request>dmReactionsApplied&&current&&!document.hidden){
        dmReactionsApplied=request;
        const {messages}=chatIndex(current);
        for(const m of list){
          const row=messages.get(String(m.id));
          const article=row?.querySelector('article'),bar=article?.querySelector('.msg-footer > .rc'),pick=article?.querySelector('.rp');
          if(!article||!bar||!pick)continue;
          const items=byMessage[m.id]||[];
          const key=JSON.stringify(items);
          if(bar._rxKey===key)continue;
          bar._rxKey=key;
          const totals={},who={};
          for(const r of items){
            const x=totals[r.emoji]||(totals[r.emoji]={n:0,my:false});
            x.n++;if(r.code===code)x.my=true;
            (who[r.emoji]||(who[r.emoji]=[])).push(r.nick);
          }
          bar.replaceChildren();
          const react=emoji=>{
            rxOptimisticToggle(bar,emoji,react);
            db.rpc('dm_reaction_toggle',{p_code:code,p_with:w,p_message:Number(m.id),p_emoji:emoji}).then(({error})=>{if(error)throw error}).catch(e=>{say('Не удалось поставить реакцию: '+(e?.message||e));dmPoll()});
          };
          for(const [emoji,x] of Object.entries(totals)){
            const button=el('button',emoji+' '+x.n);button.type='button';if(x.my)button.className='my';
            button.onclick=e=>{e.stopPropagation();react(emoji)};bar.append(button);
          }
          bar.hidden=!bar.childElementCount;
          rxSetup(article,bar,pick,react,Object.entries(who));
        }
      }
    }).catch(error=>console.warn('DM messages displayed; reactions refresh failed:',error));
  }
  const box=$('#dmLog');if(!box)return;
  if(!dmWith){
    if(dmContactsOpen)return;
    const listKey=JSON.stringify([d.groups||[],d.conversations||[]]);
    if(listKey!==listSeen||!box.querySelector('.dm-list')){
      listSeen=listKey;
      removeDmWallpaperStage(box);
      const panel=box.parentElement;
      if(panel)for(const child of [...panel.children])if(child!==panel.firstElementChild&&child!==box)child.remove();
      showDmList(box,d);
    }
    return
  }
  if(!same)return;
  if(dmHoldInProgress)return;
  if(dmPendingByTarget[w])return;
  listenTyping();
  const key=JSON.stringify([w,lang,list]);if(key===dmSeen)return;
  const firstRender=!box.dataset.ready;
  const wasAtBottom=firstRender||box.scrollHeight-box.scrollTop-box.clientHeight<60;
  const previousTop=box.scrollTop;
  {
    const rows=[],index=chatIndex(box);let day='';
    for(const src of [...list].sort((a,b)=>new Date(a.created_at)-new Date(b.created_at))){
      const qm=String(src.body||'').match(/^↩ (.*)\n/),quoteHead=qm?qm[0]:'',fm=qm?null:String(src.body||'').match(/^↪ Переслано от (.*)\n/),headLength=quoteHead.length||(fm?fm[0].length:0),m=headLength?{...src,body:src.body.slice(headLength)}:src;
      const date=new Date(m.created_at),dayKey=date.toDateString(),mine=!!m.mine,text=String(m.body||'');
      if(dayKey!==day){day=dayKey;rows.push(chatDay(index,date,lang))}
      const sig=JSON.stringify([src.body,src.edited_at,src.nick,mine,src.created_at,lang]);
      const kept=index.messages.get(String(src.id));
      if(kept&&kept._dmSignature===sig){
        const seen=src.seen?'1':'';
        if(kept.dataset.seen!==seen)kept.dataset.seen=seen;
        rows.push(kept);continue;
      }
      const nick=String(m.nick||(mine?data0?.nick:(String(w).startsWith('group:')?'':w))||'?');
      const wallpaperMatch=text.match(/^\[\[SYNDICATE_WALLPAPER:(\d+)\]\]$/);
      const a=el(wallpaperMatch?'div':'article'),row=el('div'),col=el('div');
      a.className=mine?'me':'';row.className=mine?'msg me':'msg';row.dataset.id=String(m.id);row.dataset.seen=m.seen?'1':'';row._dmSignature=sig;col.className='col';
      row._dmSearch={author:nick,mine,date:m.created_at,text:wallpaperMatch?'':text};
      if(qm){const e=el('small',qm[1]);e.className='quote';a.append(e);
        e.onclick=ev=>{ev.stopPropagation();const part=qm[1].slice(qm[1].indexOf(': ')+2).replace(/…$/,''),me=e.closest('.msg'),all=[...box.querySelectorAll('.msg')];
          jumpTo(all.slice(0,all.indexOf(me)).reverse().find(r=>r.querySelector('article>span:not(.tr)')?.textContent.startsWith(part)))}}
      if(text&&!wallpaperMatch)row.ctForward={text,from:fm?fm[1]:nick};
      if(fm){const e=el('small'),mark=el('span'),who=el('b',fm[1]);e.className='ct-from';mark.className='ct-fwd';mark.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 4.5 22 12l-8.500 7.500v-4.300c-5.200 0-8.700 1.500-11.500 4.800.8-5.700 4.300-10 11.500-11z"/></svg>';e.append(mark,el('span','Переслано от'),who);a.append(e)}
      if(wallpaperMatch){
        row.classList.add('wall-service');
        a.classList.add('dm-wallpaper-announcement');
        const card=el('div');card.style.cssText='width:min(280px,78vw);margin:4px auto;padding:18px 16px 14px;border-radius:22px;background:linear-gradient(145deg,#12364b,#102b40);color:#f5f8fc;text-align:center;box-shadow:0 10px 30px #0003';
        const thumb=el('div');thumb.style.cssText='width:112px;height:112px;margin:0 auto 12px;border-radius:50%;overflow:hidden;background:#24394b center/cover no-repeat;box-shadow:0 0 0 3px #ffffff28';
        const caption=el('div',mine?'Вы установили новые обои в этом чате':nick+' установил(а) новые обои в этом чате');caption.style.cssText='font-size:15px;line-height:1.35;margin:0 auto 12px;text-wrap:balance';
        const action=el('button','Загрузка…');action.type='button';action.style.cssText='border:0;border-radius:24px;padding:10px 26px;background:#ffffff20;color:#fff;font-weight:800;min-width:130px';
        card.append(thumb,caption,action);a.append(card);
        const localKey='syndicate-dm-wallpaper:'+String(code)+':'+String(w);
        const openLocalDb=()=>new Promise((resolve,reject)=>{const q=indexedDB.open('syndicate-chat-wallpapers',1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains('wallpapers'))q.result.createObjectStore('wallpapers',{keyPath:'key'})};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)});
        const localAction=(mode,value)=>openLocalDb().then(dbx=>new Promise((resolve,reject)=>{const tx=dbx.transaction('wallpapers',mode==='get'?'readonly':'readwrite'),store=tx.objectStore('wallpapers'),q=mode==='get'?store.get(localKey):mode==='put'?store.put(value):store.delete(localKey);q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error);tx.oncomplete=()=>dbx.close();tx.onerror=()=>reject(tx.error)}));
        const paint=(blob,settings={})=>paintDmWallpaper(box,blob,settings);
        let info=null,installed=false;
        const refresh=async()=>{try{const [res,saved]=await Promise.all([db.rpc('dm_wallpaper_share_card',{p_code:code,p_id:Number(wallpaperMatch[1])}),localAction('get')]);if(res.error)throw res.error;info=res.data;if(!info?.image_data)throw new Error('Обои недоступны');const imageUrl=URL.createObjectURL(await fetch(info.image_data).then(x=>x.blob()));thumb.style.backgroundImage='url("'+imageUrl+'")';caption.textContent=mine?'Вы установили новые обои в этом чате':(info.sender_nick||nick)+' установил(а) новые обои в этом чате';installed=Number(saved?.shareId)===Number(wallpaperMatch[1]);action.textContent=installed?'Удалить':'Применить'}catch(error){caption.textContent='Не удалось загрузить обои';action.textContent='Недоступно';action.disabled=true;console.warn('Wallpaper card:',error)}};
        action.onclick=async()=>{if(!info||action.disabled)return;action.disabled=true;try{if(installed){await localAction('delete');paint(null);installed=false;action.textContent='Применить'}else{const blob=await fetch(info.image_data).then(x=>x.blob()),settings={blur:0,dim:30,motion:false,...(info.settings||{})};await localAction('put',{key:localKey,blob,settings,shareId:Number(wallpaperMatch[1]),updatedAt:Date.now()});paint(blob,settings);installed=true;action.textContent='Удалить'}}catch(error){say('Не удалось изменить обои: '+(error?.message||error))}finally{action.disabled=false}};
        refresh();
      }else{const content=el('span');content.append(...rich(text));if(/^(\p{Extended_Pictographic}|\uFE0F|\u200D){1,6}$/u.test(text))content.className='big';a.append(content);}
      if(!wallpaperMatch&&!mine&&text.trim()&&!/^https?:\/\//i.test(text.trim())&&foreign(text)){const tbox=el('span'),go=el('button','⇄');tbox.className='tr';tbox.hidden=true;go.type='button';go.className='dm-translate';go.onclick=()=>{if(!tbox.hidden){tbox.hidden=true;return}translateMsg('dm-'+m.id,text,tbox)};a.append(tbox,go)}
      const sentAt=el('time',date.toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'}));
      if(m.edited_at){const edited=el('small','ред.');edited.className='edited-label';sentAt.append(edited)}
      const voiceBox=a.querySelector('.voice-player');if(voiceBox)sentAt.className='voice-sent-time';

      const pick=el('div'),bar=el('div');pick.className='rc rp';pick.hidden=true;bar.className='rc';
      const react=emoji=>{
        rxOptimisticToggle(bar,emoji,react);
        db.rpc('dm_reaction_toggle',{p_code:code,p_with:w,p_message:Number(m.id),p_emoji:emoji}).then(({error})=>{if(error)throw error}).catch(e=>{say('Не удалось поставить реакцию: '+(e?.message||e));dmPoll()});
      };
      const totals={};for(const r of m.reactions||[]){const x=totals[r.emoji]||(totals[r.emoji]={n:0,my:false});x.n++;if(r.code===code)x.my=true}
      for(const [emoji,x] of Object.entries(totals)){const button=el('button',emoji+' '+x.n);button.type='button';if(x.my)button.className='my';button.onclick=e=>{e.stopPropagation();react(emoji)};bar.append(button)}
      rxFill(pick,react);
      pick.addEventListener('click',e=>e.stopPropagation());bar.hidden=!bar.childElementCount;a.append(pick);
      const showDmMessageMenu=()=>{
        const status=$('#dmStatus')||{};
        document.querySelector('.chat-message-menu')?.remove();
        const overlay=el('div');overlay.className='chat-message-menu';overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');
        const card=el('div');card.className='chat-message-menu-card';card.append(el('strong','Действия с сообщением'));
        const close=()=>overlay.remove();
        const addAction=(label,handler,cls)=>{const button=el('button',label);button.type='button';if(cls)button.className=cls;button.onclick=handler;card.append(button);return button};
        addAction('⧉  Копировать сообщение',async()=>{
          const value=String(m.body||'');if(!value)return;
          try{if(!navigator.clipboard?.writeText)throw new Error('clipboard');await navigator.clipboard.writeText(value);close();status.textContent='Сообщение скопировано'}
          catch(_){const area=el('textarea');area.value=value;area.style.position='fixed';area.style.opacity='0';document.body.append(area);area.select();const ok=document.execCommand('copy');area.remove();if(ok){close();status.textContent='Сообщение скопировано'}else status.textContent='Не удалось скопировать сообщение'}
        });
        if(text&&!wallpaperMatch){
          addAction('📌  Закрепить у себя',()=>{store(dmKey('pin',w),JSON.stringify({id:m.id,text:/^(https?:|data:)/i.test(text)?'Вложение':text.slice(0,80)}));close();paintPin(box)});
          addAction('↪  Переслать',()=>{close();openForwardSheet(text,fm?fm[1]:nick)});
          addAction('☑  Выбрать',()=>{close();startChatSelect(box,m.id)});
        }
        const canEdit=mine&&!fm&&typeof m.body==='string'&&m.body.trim()&&!/^https?:\/\//i.test(m.body.trim())&&!m.body.startsWith('data:');
        if(canEdit){
          addAction('✎  Редактировать',()=>{
            close();
            const form=$('#dm form');
            if(form?.startEdit)form.startEdit(Number(m.id),quoteHead,String(m.body||''));else say('Не удалось открыть редактор. Откройте переписку заново.');
          });
        }
        if(mine)addAction('⌫  Удалить сообщение',async e=>{
          const button=e.currentTarget;if(!confirm('Удалить это сообщение?'))return;button.disabled=true;
          try{const{error}=await db.rpc('dm_message_delete',{p_code:code,p_with:w,p_message:Number(m.id)});if(error)throw error;close();dmSeen='';await dmPoll()}
          catch(err){button.disabled=false;status.textContent='Не удалось удалить сообщение: '+err.message}
        },'chat-message-menu-delete');
        addAction('Отмена',close);
        overlay.addEventListener('click',e=>{if(e.target===overlay)close()});
        overlay.append(card);
        compactMenu(card,overlay,()=>{const plain=text.trim();dmReply={nick,text:/^(https?:|data:)/i.test(plain)?'📎 Вложение':plain};const rb=$('#dmReply');if(rb){rb.textContent='↩ '+nick+': '+dmReply.text.slice(0,60)+'  ✕';rb.hidden=false}$('#dm form>input:not([type=file])')?.focus()});document.body.append(overlay);
      };
      let holdTimer=null,x0=0,y0=0,swiping=false,longPressed=false,suppressTap=false;
      const clearHold=()=>{if(holdTimer){clearTimeout(holdTimer);holdTimer=null}dmHoldInProgress=false};
      const resetSwipe=()=>{clearHold();row.style.transition='transform 170ms ease-out';row.style.transform='';swiping=false};
      const openMenu=()=>{holdBuzz();clearHold();if(longPressed)return;longPressed=true;suppressTap=true;pick.hidden=true;showDmMessageMenu();rxMenu(a);setTimeout(()=>{suppressTap=false},700)};
      row.ontouchstart=e=>{if(!e.touches.length)return;x0=e.touches[0].clientX;y0=e.touches[0].clientY;swiping=false;longPressed=false;suppressTap=false;row.style.transition='none';clearHold();if(!a.contains(e.target)||e.target.closest('.rp,.dm-translate,.voice-wave,.music-track-progress'))return;dmHoldInProgress=true;holdTimer=setTimeout(openMenu,500)};
      row.ontouchmove=e=>{if(!e.touches.length||longPressed)return;const dx=e.touches[0].clientX-x0,dy=e.touches[0].clientY-y0;if(Math.abs(dx)>18||Math.abs(dy)>18)clearHold();if(e.target.closest('.voice-wave,video'))return;if(!swiping&&Math.abs(dx)>8&&Math.abs(dx)>Math.abs(dy)*1.15)swiping=true;if(swiping){if(e.cancelable)e.preventDefault();row.style.transform='translateX('+Math.max(-48,Math.min(48,dx*.85))+'px)'}};
      row.ontouchend=e=>{const c=e.changedTouches[0];if(swiping&&!longPressed&&Math.abs(c.clientX-x0)>55&&Math.abs(c.clientY-y0)<55){const plain=text.trim();dmReply={nick,text:/^(https?:|data:)/i.test(plain)?'📎 Вложение':plain};const rb=$('#dmReply');if(rb){rb.textContent='↩ '+nick+': '+dmReply.text.slice(0,60)+'  ✕';rb.hidden=false}$('#dm form>input:not([type=file])')?.focus()}if(longPressed)suppressTap=true;resetSwipe()};
      row.ontouchcancel=resetSwipe;
      a.oncontextmenu=e=>{if(e.target.closest('.rp,.dm-translate'))return;e.preventDefault();openMenu();longPressed=false};
      a.addEventListener('click',e=>{if(suppressTap&&e.target!==a){e.preventDefault();e.stopPropagation()}},true);
      a.onclick=e=>{if(suppressTap){suppressTap=false;return}if(reactionPickerDismissedOnPointerDown)return;if(e.target.closest('a,button,img:not(.sticker),audio,video,.voice-play,.voice-wave,.voice-speed'))return;rxToggle(pick)};
      const voicePlayer=a.querySelector('.voice-player');
      if(wallpaperMatch){col.append(a);row.append(col);rows.push(row);continue}
      const footer=el('div');footer.className='msg-footer';footer.append(bar,sentAt);
      {const by={};for(const r of m.reactions||[])(by[r.emoji]||(by[r.emoji]=[])).push(r.nick);rxSetup(a,bar,pick,react,Object.entries(by))}
      if(voicePlayer){
        voicePlayer.append(footer);
        // The waveform remains a seek control. Open reactions from the voice bubble's
        // non-control area / timestamp, never from the waveform or playback buttons.
      }else a.append(footer);
      col.append(a);row.append(col);rows.push(row);
    }
    syncChatRows(box,rows);
    dmSeen=key;
    dmExtras(box);
    if(wasAtBottom)box.scrollTop=box.scrollHeight;
    else box.scrollTop=previousTop;
  }
  // Прокручиваем только внутреннюю область сообщений, не всю страницу.
  const scrollToLatest=()=>{
    if(!box.isConnected)return;
    box.scrollTop=box.scrollHeight;
  };
  const media=[...box.querySelectorAll('img,video')].filter(m=>!m._waitForSize&&(m.tagName==='IMG'?!m.complete:m.readyState<1));
  const waits=media.map(m=>new Promise(done=>{
    m._waitForSize=true;
    const event=m.tagName==='IMG'?'load':'loadedmetadata';
    const finish=()=>{
      m.removeEventListener(event,finish);m.removeEventListener('error',finish);
      delete m._waitForSize;
      if(box.contains(m)&&box.scrollHeight-box.scrollTop-box.clientHeight<60)scrollToLatest();
      done();
    };
    m.addEventListener(event,finish);m.addEventListener('error',finish);
  }));
  // Первое открытие: показываем ленту, когда она уже стоит на последнем сообщении (ждём картинки не дольше 0,7 с).
  if(!box.dataset.ready){box.dataset.ready='1';box.style.visibility='hidden';
    Promise.race([Promise.all(waits),new Promise(done=>setTimeout(done,700))]).then(()=>{scrollToLatest();box.style.visibility=''})}
  return d;
};
let reactionPickerDismissedOnPointerDown=false;
/* ===== Реакции: общая логика для чата и личных сообщений ===== */
const RX_QUICK=['👍','❤️','😂','🔥','😮','😢'];
const RX_MORE=['👎','👏','🎉','🙏','💪','😁','😍','🤔','😡','🤝','🫡','💯','👀','🤣','😎','🥳','💔','🏆'];
const rxButton=(label,handler,cls)=>{const b=document.createElement('button');b.type='button';b.textContent=label;if(cls)b.className=cls;b.onclick=e=>{e.stopPropagation();handler()};return b};
const rxPlace=pick=>{if(pick.hidden)return;pick.classList.remove('below');const box=pick.closest('#log,#dmLog');if(box&&pick.getBoundingClientRect().top<box.getBoundingClientRect().top+4)pick.classList.add('below')};
const rxOptimisticToggle=(bar,emoji,send)=>{
  bar._rxKey=null;
  const button=[...bar.querySelectorAll('button')].find(x=>x.textContent.startsWith(emoji));
  if(button){
    const count=Number(button.textContent.slice(emoji.length).trim())||1;
    if(button.classList.contains('my')){
      if(count<=1)button.remove();else{button.textContent=emoji+' '+(count-1);button.classList.remove('my')}
    }else{button.textContent=emoji+' '+(count+1);button.classList.add('my')}
  }else{
    const b=el('button',emoji+' 1');b.type='button';b.className='my';b.onclick=e=>{e.stopPropagation();send(emoji)};bar.append(b);
  }
  bar.hidden=!bar.childElementCount;
};
const rxFill=(pick,send)=>{
  const add=e=>pick.append(rxButton(e,()=>{pick.hidden=true;send(e)}));
  RX_QUICK.forEach(add);
  pick.append(rxButton('＋',()=>{pick.classList.add('all');pick.querySelector('.rx-plus').remove();RX_MORE.forEach(add);rxPlace(pick)},'rx-plus'));
};
const rxToggle=pick=>{const open=pick.hidden;document.querySelectorAll('.rp').forEach(x=>{x.hidden=true});pick.hidden=!open;rxPlace(pick)};
const rxSetup=(a,bar,pick,send,who)=>{
  a._rx={send,who};
};
const rxMenu=a=>{
  const card=document.querySelector('.chat-message-menu-card'),rx=a._rx;if(!card)return;
  const sticker=a.querySelector('.sticker');
  if(sticker&&!a.closest('.msg.me')){const save=rxButton('Добавить в мои стикеры',()=>{card.closest('.chat-message-menu').remove();window.saveSticker(sticker.dataset.src||sticker.src)},'st-save');card.firstElementChild.after(save)}
  if(!rx)return;
  const row=document.createElement('div');row.className='rx-menu';
  const close=()=>card.closest('.chat-message-menu').remove();
  const add=e=>row.append(rxButton(e,()=>{close();rx.send(e)}));
  RX_QUICK.forEach(add);
  row.append(rxButton('＋',()=>{row.querySelector('.rx-plus').remove();RX_MORE.forEach(add)},'rx-plus'));
  card.firstElementChild.after(row);
  if(rx.who.length){const list=document.createElement('div');list.className='rx-who';for(const [emoji,names] of rx.who){const line=document.createElement('div');line.textContent=emoji+'  '+names.join(', ');list.append(line)}row.after(list)}
};
document.addEventListener('pointerdown',e=>{
  const openPicker=[...document.querySelectorAll('.rp')].some(p=>!p.hidden);
  reactionPickerDismissedOnPointerDown=openPicker&&!e.target.closest('.rp');
  if(reactionPickerDismissedOnPointerDown)document.querySelectorAll('.rp').forEach(p=>{p.hidden=true});
},true);
document.addEventListener('click',()=>{reactionPickerDismissedOnPointerDown=false});
let dmVoiceCleanup=()=>{};
const closeDmPanel=()=>{
  setPageTitle('Чат');
  dmVoiceCleanup();
  $('#dm')?.remove();
  dmWith=null;dmSeen='';listSeen='';
  dmPoll().catch(showNetworkError);
};
const panel=title=>{
  setPageTitle(title==='Личные сообщения'?'Личные':title);
  dmVoiceCleanup();$('#dm')?.remove();const p=el('div'),head=el('div'),x=el('button','← '+title),back=el('button','Чат');
  p.id='dm';head.className='dm-head dm-navigation';
  x.type='button';x.onclick=()=>{if(dmWith){dmVoiceCleanup();dmWith=null;dmSeen='';lastIn=null;dmPoll().catch(showNetworkError);return}const chatTab=document.querySelector('nav button[data-t="chat"]');if(chatTab)chatTab.click();else closeDmPanel()};
  back.type='button';back.className='dm-back-chat';back.onclick=()=>{const chatTab=document.querySelector('nav button[data-t="chat"]');if(chatTab)chatTab.click();else closeDmPanel()};
  head.append(x,back);p.append(head);document.body.append(p);return p;
};
/* когда человек был в сети последний раз (функция presence_seen в Supabase) */
let seenMap={},seenBusy=false;
const seenText=iso=>{const t=new Date(iso),min=Math.floor((Date.now()-t)/60000);if(!(min>=0||min<0))return'';
  if(min<2)return'был(а) только что';if(min<60)return'был(а) '+min+' мин назад';
  const hm=t.toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}),day=x=>new Date(x).toDateString();
  if(day(t)===day(Date.now()))return'был(а) сегодня в '+hm;if(day(t)===day(Date.now()-864e5))return'был(а) вчера в '+hm;
  return'был(а) '+t.toLocaleDateString('ru-RU',{day:'numeric',month:'long'})+' в '+hm};
const fillSeen=x=>{if(x.dataset.typing)return;const person=(data0?.people||[]).find(p=>p.nick===x.dataset.seen),iso=seenMap[x.dataset.seen];
  x.textContent=person?.online?(x.dataset.online||''):(iso?seenText(iso):(x.dataset.offline||''))};
const seenEl=(nick,online,offline)=>{const x=el('small');x.className='last-seen';x.dataset.seen=nick;if(online)x.dataset.online=online;if(offline)x.dataset.offline=offline;fillSeen(x);return x};
const syncSeen=()=>{if(seenBusy||document.hidden||!data0)return;seenBusy=true;
  Promise.resolve(db.rpc('presence_seen',{p_code:code})).then(({data,error})=>{if(!error&&data){seenMap=data;document.querySelectorAll('.last-seen').forEach(fillSeen);if($('#rosterPresence')?.value==='away')filterRoster()}},()=>{}).finally(()=>{seenBusy=false})};
setInterval(syncSeen,60000);(function first(){if(data0)syncSeen();else setTimeout(first,1000)})();document.addEventListener('visibilitychange',syncSeen);
/* Обои личного чата: фон лежит за прокручиваемым списком и не уезжает вместе с сообщениями. */
let dmWallpaperUrl='';
const ensureDmWallpaperStage=log=>{
  if(!document.getElementById('syndicate-dm-wallpaper-css')){
    const st=el('style');st.id='syndicate-dm-wallpaper-css';
    st.textContent='.dm-wall-stage{position:relative;display:flex;flex-direction:column;flex:1;min-height:0;overflow:hidden;isolation:isolate;border-radius:17px}.dm-wall-stage>#dmLog{position:relative;z-index:1;flex:1;min-height:0}.dm-wall-layer{position:absolute;inset:-14px;z-index:0;pointer-events:none;background-color:#17212d;background-position:center;background-size:cover;background-repeat:no-repeat}@keyframes syndicateWallpaperDrift{from{transform:scale(1.04) translate(-1.5%,-1%)}to{transform:scale(1.09) translate(1.5%,1%)}}@media (prefers-reduced-motion:reduce){.dm-wall-layer,.dmw-bg{animation:none!important}}';
    document.head.append(st);
  }
  if(log.parentElement?.classList.contains('dm-wall-stage'))return log.parentElement;
  const stage=el('div'),layer=el('div');stage.className='dm-wall-stage';layer.className='dm-wall-layer';layer.hidden=true;
  log.before(stage);stage.append(layer,log);
  return stage;
};
const removeDmWallpaperStage=log=>{
  const stage=log.parentElement;
  if(!stage?.classList.contains('dm-wall-stage'))return;
  if(dmWallpaperUrl){URL.revokeObjectURL(dmWallpaperUrl);dmWallpaperUrl=''}
  log.style.removeProperty('background');
  stage.replaceWith(log);
};
const paintDmWallpaper=(log,blob,settings={})=>{
  // обои рисуются только внутри открытого диалога, не в списке
  if(!dmWith||!log?.parentElement||log.querySelector('.dm-list'))return;
  const layer=ensureDmWallpaperStage(log).querySelector('.dm-wall-layer');
  if(dmWallpaperUrl){URL.revokeObjectURL(dmWallpaperUrl);dmWallpaperUrl=''}
  if(blob instanceof Blob){
    dmWallpaperUrl=URL.createObjectURL(blob);
    const blur=Math.max(0,Math.min(12,Number(settings?.blur)||0)),dim=Math.max(0,Math.min(80,Number(settings?.dim??30)||0));
    layer.style.backgroundImage='url("'+dmWallpaperUrl+'")';
    layer.style.filter='blur('+blur+'px) brightness('+(.2+dim/80*.8)+')';
    layer.style.animation=settings?.motion?'syndicateWallpaperDrift 18s ease-in-out infinite alternate':'none';
    layer.hidden=false;
    log.style.setProperty('background','transparent','important');
  }else{
    layer.hidden=true;layer.style.backgroundImage='';
    log.style.removeProperty('background');
  }
};
/* Сжимает фото, пока data URL не уложится в лимит сервера. */
const fitDmWallpaper=async(blob,limit=400000)=>{
  const read=b=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result||''));r.onerror=()=>reject(r.error||new Error('Не удалось подготовить изображение'));r.readAsDataURL(b)});
  let data=await read(blob);if(data.length<=limit)return data;
  const url=URL.createObjectURL(blob);
  try{
    const img=new Image();img.src=url;await img.decode();
    for(const [max,quality] of [[1280,.55],[1080,.55],[960,.5],[800,.5],[640,.45]]){
      const scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=el('canvas');
      canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
      canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
      data=canvas.toDataURL('image/jpeg',quality);
      if(data.length<=limit)return data;
    }
    throw new Error('Фотография слишком большая. Выберите другое изображение.');
  }finally{URL.revokeObjectURL(url)}
};
const ensureDmWallpaperEditorCss=()=>{
  if(document.getElementById('dm-wallpaper-editor-css'))return;
  const st=el('style');st.id='dm-wallpaper-editor-css';
  st.textContent=`.dm-wallpaper-editor{position:fixed;inset:0;z-index:2147483002;display:flex;flex-direction:column;background:#0b1017;color:#fff;font-family:inherit}
.dm-wallpaper-editor [hidden]{display:none!important}
.dm-wallpaper-editor button{font:inherit;cursor:pointer;margin:0;-webkit-tap-highlight-color:transparent}
.dm-wallpaper-editor button:active{transform:scale(.97)}
.dm-wallpaper-editor :disabled,.dm-wallpaper-editor .off{opacity:.4}
.dm-wallpaper-editor .off :disabled{opacity:1}
.dmw-stage{position:relative;flex:1;min-height:150px;overflow:hidden;isolation:isolate;display:flex;flex-direction:column;justify-content:space-between}
.dmw-bg{position:absolute;inset:-14px;z-index:-1;background:#17212d center/cover no-repeat}
.dmw-top{display:grid;grid-template-columns:40px 1fr 40px;align-items:center;padding:calc(env(safe-area-inset-top,0px) + 10px) 14px 0}
.dm-wallpaper-editor .dmw-close{width:40px;height:40px;min-width:40px;min-height:40px;padding:0;border:0;border-radius:50%;background:#0008;color:#fff;font-size:18px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.dmw-title{justify-self:center;padding:7px 16px;border-radius:20px;background:#0008;font-weight:800;font-size:15px;backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px)}
.dmw-demo{display:flex;flex-direction:column;gap:8px;padding:12px 14px 34px;overflow:hidden}
.dmw-bubble{align-self:flex-start;max-width:80%;padding:9px 14px;border-radius:18px 18px 18px 5px;background:#1c2733;font-size:15px;box-shadow:0 2px 8px #0004}
.dmw-bubble.me{align-self:flex-end;border-radius:18px 18px 5px 18px;background:#2b6ca8}
.dmw-sheet{position:relative;flex:none;max-height:68%;overflow-y:auto;overscroll-behavior:contain;margin-top:-20px;padding:14px 16px calc(env(safe-area-inset-bottom,0px) + 14px);border-radius:24px 24px 0 0;background:#141c26;box-shadow:0 -8px 30px #0006;display:flex;flex-direction:column;gap:12px}
.dmw-gallery{display:flex;flex:none;gap:10px;overflow-x:auto;padding:3px;scrollbar-width:none;touch-action:pan-x pan-y;overscroll-behavior-x:contain;-webkit-overflow-scrolling:touch}
.dm-wallpaper-editor .dmw-tile{flex:0 0 66px;width:66px;height:92px;min-height:92px;padding:0 0 6px;border:0;border-radius:14px;color:#fff;font-size:28px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;text-shadow:0 1px 4px #000c}
.dmw-tile small{font-size:11px;font-weight:700}
.dm-wallpaper-editor .dmw-tile.on{box-shadow:0 0 0 3px #55b4ff}
.dm-wallpaper-editor .dmw-own{background:#22303f;justify-content:center}
.dm-wallpaper-editor .dmw-plain{background:linear-gradient(180deg,#1d4486,#16336b)}
.dmw-chips{display:grid;grid-template-columns:1fr 1fr;gap:10px;flex:none}
.dm-wallpaper-editor .dmw-chip{min-height:40px;border:1.5px solid #33475b;border-radius:20px;background:transparent;color:#b8c7d8;font-size:14px;font-weight:700}
.dm-wallpaper-editor .dmw-chip[aria-pressed="true"]{border-color:#55b4ff;background:#55b4ff26;color:#fff}
.dm-wallpaper-editor .dmw-row{display:grid;grid-template-columns:76px 1fr 40px;align-items:center;gap:10px;margin:0;font-size:13px;color:#b8c7d8;flex:none}
.dm-wallpaper-editor .dmw-row input{width:100%;min-width:0;min-height:28px;margin:0;padding:0;border:0;background:transparent;accent-color:#55b4ff}
.dmw-row output{text-align:right;font-variant-numeric:tabular-nums;color:#fff}
.dmw-actions{display:flex;flex-direction:column;gap:4px;flex:none}
.dm-wallpaper-editor .dmw-main{min-height:50px;border:0;border-radius:15px;background:#2f8fdb;color:#fff;font-weight:800;font-size:16px}
.dm-wallpaper-editor .dmw-second{min-height:40px;border:0;background:transparent;color:#6cc0ff;font-weight:700;font-size:14px}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k#l#m#n,*) .dm-wallpaper-editor .dmw-chip{border:1.5px solid #33475b!important;background:transparent!important;color:#b8c7d8!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k#l#m#n,*) .dm-wallpaper-editor .dmw-chip[aria-pressed="true"]{border-color:#55b4ff!important;background:#55b4ff40!important;color:#fff!important}
html:root:is(#a#b#c#d#e#f#g#h#i#j#k#l#m#n,*) .dm-wallpaper-editor .dmw-second{border:0!important;background:transparent!important;color:#6cc0ff!important}`;
  document.head.append(st);
};
const openDm=nick=>openDmTarget(nick,nick,false);
const openGroup=(id,title)=>openDmTarget('group:'+id,title,true);
const openDmTarget=(target,title,group)=>{
  dmContactsOpen=false;dmWith=target;dmSeen='';lastIn=null;
  const p=panel('Назад'),head=el('div');head.className='dm-head';const heading=el('h3',title);if(!group){const peer=personByNick(title),peerAvatar=el('div');peerAvatar.className='dm-peer-avatar';if(title===DM_TEST_BOT){peerAvatar.textContent='🤖';heading.title='Личный тестовый бот';heading.style.cursor='default'}else{if(title==='VS')applyVsAvatar(peerAvatar,peer?.avatar);else if(peer?.avatar)peerAvatar.append(photo(peer.avatar));else peerAvatar.textContent=[...title][0]?.toUpperCase()||'?';if(peer?.frame)peerAvatar.classList.add('f-'+peer.frame);heading.style.cursor='pointer';heading.title='Открыть профиль';heading.onclick=()=>openMemberProfile(title);if(title!=='VS'){heading.append(seenEl(title,'в сети','не в сети'));setTimeout(syncSeen,0)}}head.append(peerAvatar,heading);if(title===DM_TEST_BOT)head.append(el('small','Только для вас · тестирование сообщений'))}else head.append(heading);
  if(group){const gav=el('button','👥');gav.type='button';gav.id='dmGroupAvatar';gav.className='dm-peer-avatar';gav.disabled=true;
    const pick=el('input');pick.type='file';pick.accept='image/*';pick.hidden=true;
    gav.onclick=()=>pick.click();
    pick.onchange=()=>{const file=pick.files?.[0];pick.value='';if(!file)return;const gid=target.slice(6);openVsAvatarCrop(file,{title:'Аватар группы',save:async image=>{const{error}=await db.rpc('dm_group_avatar',{p_code:code,p_group:gid,p_img:image});if(error)throw error;dmSeen='';listSeen='';await dmPoll();say('Аватар группы обновлён.')}})};
    head.prepend(gav,pick)}
  if(group)head.append(el('small','Групповой чат'));
  const groupDelete=el('button','Удалить группу');groupDelete.type='button';groupDelete.id='dmDeleteGroup';groupDelete.className='dm-group-delete';groupDelete.hidden=true;
  groupDelete.onclick=async()=>{if(!confirm('Удалить группу и всю историю сообщений для всех участников?'))return;groupDelete.disabled=true;try{const{error}=await db.rpc('dm_group_delete',{p_code:code,p_group:target.slice(6)});if(error)throw error;p.remove();dmWith=null;dmSeen='';await dmPoll()}catch(e){say('Не удалось удалить группу: '+e.message);groupDelete.disabled=false}};
  if(group)head.append(groupDelete);
  const log=el('div'),status=el('small'),f=el('form'),clip=el('label','📎'),file=el('input'),i=el('input'),b=el('button','➤'),record=el('button');
  log.id='dmLog';status.id='dmStatus';file.type='file';i.type='text';i.autocomplete='off';i.placeholder='Сообщение…';i.maxLength=500;b.type='submit';b.className='main';clip.setAttribute('aria-label','Вложение');clip.append(file);let editingMessage=null;const editBar=el('div'),editLabel=el('small','Редактирование сообщения'),editCancel=el('button','Отмена');editBar.className='dm-editing-indicator';editBar.hidden=true;editCancel.type='button';editCancel.onclick=()=>{editingMessage=null;i.value='';b.textContent='➤';editBar.hidden=true;f.classList.remove('dm-editing');status.textContent='';i.focus();i.dispatchEvent(new Event('input',{bubbles:true}))};editBar.append(editLabel,editCancel);
  f.startEdit=(id,prefix,body)=>{editingMessage={id,prefix};dmReply=null;replyBar.hidden=true;emojiPicker.hidden=true;status.textContent='';i.value=body;b.textContent='✓';editBar.hidden=false;f.classList.add('dm-editing');i.focus();i.setSelectionRange(body.length,body.length);i.dispatchEvent(new Event('input',{bubbles:true}))};
  record.type='button';record.className='dm-record';record.title='Удерживайте: отпустить — отправить, вверх — закрепить, влево — отменить';record.setAttribute('aria-label','Удерживайте для записи');record.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"></rect><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7"></path></svg>';record.hidden=group;
  const vx=el('button');vx.type='button';vx.className='dm-voice-extra';vx.hidden=true;
  const emojiButton=el('button','😀');emojiButton.type='button';emojiButton.className='dm-emoji';emojiButton.setAttribute('aria-label','Смайлики');
  const emojiPicker=el('div');emojiPicker.className='dm-emoji-picker';emojiPicker.hidden=true;
  const dmEmojiSet=window.EMOJI;
  dmEmojiSet.forEach(value=>{const option=el('button',value);option.type='button';option.onclick=()=>{const start=i.selectionStart??i.value.length,end=i.selectionEnd??start;i.setRangeText(value,start,end,'end');i.blur();emojiPicker.hidden=true};emojiPicker.append(option)});
  emojiButton.onclick=()=>{emojiPicker.hidden=!emojiPicker.hidden;if(!emojiPicker.hidden)i.blur()};
  f.append(clip,i,emojiButton,record,b);if(target==='VS'){f.hidden=true;status.textContent='Бот VS · личные сообщения отключены'}dmReply=null;const replyBar=el('button');replyBar.type='button';replyBar.id='dmReply';replyBar.hidden=true;
replyBar.onclick=()=>{dmReply=null;replyBar.hidden=true};p.append(head,log,emojiPicker,status,vx,replyBar,editBar,f);
/* Полноэкранный редактор обоев личного чата + предложения собеседнику. */
if(!group&&title!=='VS'){
  const wallpaperKey='syndicate-dm-wallpaper:'+String(code)+':'+String(target);
  const wallpaperButton=el('button');wallpaperButton.type='button';wallpaperButton.className='dm-wallpaper-button';
  wallpaperButton.title='Обои чата';wallpaperButton.setAttribute('aria-label','Обои чата');
  wallpaperButton.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a9 9 0 1 0 0 18c1.2 0 1.9-.9 1.9-1.9 0-.5-.2-.9-.5-1.3-.3-.3-.5-.7-.5-1.2 0-1 .8-1.8 1.8-1.8H17a4 4 0 0 0 4-4C21 6.600 17 3 12 3z"/><circle cx="7.6" cy="11.5" r="1.2"/><circle cx="10" cy="7.6" r="1.2"/><circle cx="14.4" cy="7.6" r="1.2"/></svg>';
  if(!document.getElementById('dm-wallpaper-button-css')){
    const st=el('style');st.id='dm-wallpaper-button-css';
    st.textContent='html:root .dm-head button.dm-wallpaper-button.dm-wallpaper-button{display:grid;place-items:center;flex:0 0 42px!important;width:42px!important;height:42px!important;min-width:42px!important;min-height:42px!important;margin:0 0 0 auto!important;padding:0!important;border:0!important;border-radius:50%!important;background:color-mix(in srgb,var(--acc,#55b4ff) 18%,transparent)!important;box-shadow:none!important;color:var(--acc,#55b4ff)!important;-webkit-tap-highlight-color:transparent;transition:transform .15s}html:root .dm-head button.dm-wallpaper-button.dm-wallpaper-button:active{transform:scale(.92)}.dm-wallpaper-button svg{width:23px;height:23px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.dm-wallpaper-button svg circle{fill:currentColor;stroke:none}html:root:is(#a#b#c#d#e#f#g#h#i#j#k#l#m#n,*) body:has(.dm-head .dm-wallpaper-button) button.bell{display:none!important}';
    document.head.append(st);
  }
  head.append(wallpaperButton);
  let previewUrl='';
  ensureDmWallpaperStage(log);
  const defaultWallpaperSettings={blur:0,dim:30,motion:false};
  const openWallpaperDb=()=>new Promise((resolve,reject)=>{
    if(!('indexedDB'in window)){reject(new Error('Браузер не поддерживает хранилище изображений'));return}
    const request=indexedDB.open('syndicate-chat-wallpapers',1);
    request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains('wallpapers'))db.createObjectStore('wallpapers',{keyPath:'key'})};
    request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Не удалось открыть хранилище обоев'));
  });
  const wallpaperDbAction=async(action,value)=>{
    const db=await openWallpaperDb();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('wallpapers',action==='get'?'readonly':'readwrite'),store=tx.objectStore('wallpapers');
      const request=action==='get'?store.get(wallpaperKey):action==='put'?store.put(value):store.delete(wallpaperKey);
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error('Ошибка хранилища обоев'));
      tx.onabort=()=>reject(tx.error||new Error('Не удалось сохранить обои'));tx.oncomplete=()=>db.close();
    });
  };
  const applyWallpaper=(blob,settings={})=>dmWith===target&&paintDmWallpaper(log,blob,{...defaultWallpaperSettings,...(settings||{})});
  const blobFromDataUrl=data=>fetch(data).then(r=>r.blob());
  const loadWallpaper=async()=>{
    try{
      const saved=await wallpaperDbAction('get');
      if(saved?.blob){applyWallpaper(saved.blob,saved.settings);return saved}
      let legacy='';try{legacy=localStorage.getItem(wallpaperKey)||''}catch(_){}
      if(legacy){const blob=await blobFromDataUrl(legacy);await wallpaperDbAction('put',{key:wallpaperKey,blob,settings:defaultWallpaperSettings,updatedAt:Date.now()});try{localStorage.removeItem(wallpaperKey)}catch(_){}applyWallpaper(blob);return{blob,settings:defaultWallpaperSettings}}
    }catch(error){console.warn('DM wallpaper load failed:',error)}
    applyWallpaper(null);return null;
  };
  const saveWallpaper=(blob,settings)=>wallpaperDbAction('put',{key:wallpaperKey,blob,settings:{...defaultWallpaperSettings,...settings},updatedAt:Date.now()});
  loadWallpaper();
  wallpaperButton.onclick=async()=>{
    document.querySelector('.dm-wallpaper-editor')?.remove();
    const saved=await wallpaperDbAction('get').catch(()=>null);
    let draftBlob=saved?.blob||null,draftSettings={...defaultWallpaperSettings,...(saved?.settings||{})};
    ensureDmWallpaperEditorCss();
    const node=(tag,cls,text)=>{const n=el(tag,text);if(cls)n.className=cls;return n};
    const button=(cls,text)=>{const n=node('button',cls,text);n.type='button';return n};
    const overlay=node('div','dm-wallpaper-editor');overlay.setAttribute('role','dialog');overlay.setAttribute('aria-modal','true');overlay.setAttribute('aria-label','Обои чата');

    const stage=node('div','dmw-stage'),bg=node('div','dmw-bg');
    const top=node('div','dmw-top'),closeBtn=button('dmw-close','✕'),heading=node('div','dmw-title','Обои чата');
    closeBtn.setAttribute('aria-label','Закрыть');top.append(closeBtn,heading);
    const demo=node('div','dmw-demo');
    demo.append(node('div','dmw-bubble','Как тебе такие обои?'),node('div','dmw-bubble me','Огонь 🔥'),node('div','dmw-bubble','Ставим!'));
    stage.append(bg,top,demo);

    const sheet=node('div','dmw-sheet'),gallery=node('div','dmw-gallery');
    const picker=el('input');picker.type='file';picker.accept='image/*';picker.hidden=true;
    const own=button('dmw-tile dmw-own','＋');own.setAttribute('aria-label','Выбрать своё фото');own.append(node('small','','Фото'));
    const plain=button('dmw-tile dmw-plain','');plain.setAttribute('aria-label','Стандартный фон');plain.append(node('small','','Обычный'));
    gallery.append(own,plain);
    const select=tile=>{gallery.querySelectorAll('.dmw-tile').forEach(t=>{t.classList.toggle('on',t===tile);t.setAttribute('aria-pressed',String(t===tile))})};

    const chips=node('div','dmw-chips'),blurChip=button('dmw-chip','Размытие'),motionChip=button('dmw-chip','Движение');
    chips.append(blurChip,motionChip);
    const slider=(title,min,max,value)=>{
      const row=node('label','dmw-row'),name=node('span','',title),input=el('input'),out=node('output','');
      input.type='range';input.min=min;input.max=max;input.step='1';input.value=String(value);
      row.append(name,input,out);return{row,input,out};
    };
    const blur=slider('Размытие','1','12',Number(draftSettings.blur)||4),light=slider('Яркость','0','80',draftSettings.dim??30);
    let blurOn=Number(draftSettings.blur)>0,motionOn=!!draftSettings.motion;

    const applyMine=button('dmw-main','Установить у себя'),applyBoth=button('dmw-second','Предложить собеседнику');
    const actions=node('div','dmw-actions');actions.append(applyMine,applyBoth);
    sheet.append(gallery,chips,blur.row,light.row,actions,picker);
    overlay.append(stage,sheet);

    const updatePreview=()=>{
      const b=blurOn?Number(blur.input.value):0,dim=Number(light.input.value),level=.2+dim/80*.8;
      draftSettings={blur:b,dim,motion:motionOn};
      bg.style.filter='blur('+b+'px) brightness('+level+')';
      bg.style.animation=motionOn&&draftBlob?'syndicateWallpaperDrift 18s ease-in-out infinite alternate':'none';
      blurChip.setAttribute('aria-pressed',String(blurOn));motionChip.setAttribute('aria-pressed',String(motionOn));
      blur.row.hidden=!blurOn;blur.out.textContent=String(b);light.out.textContent=Math.round(level*100)+'%';
      chips.classList.toggle('off',!draftBlob);blur.row.classList.toggle('off',!draftBlob);light.row.classList.toggle('off',!draftBlob);
      [blurChip,motionChip,blur.input,light.input,applyBoth].forEach(x=>x.disabled=!draftBlob);
    };
    const showDraft=blob=>{
      draftBlob=blob;
      if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=''}
      if(blob){previewUrl=URL.createObjectURL(blob);bg.style.backgroundImage='url("'+previewUrl+'")'}
      else bg.style.backgroundImage='';
      updatePreview();
    };

    // готовые обои рисуются на canvas, поэтому сохраняются и отправляются как обычное фото
    const PRESETS=[['Закат',['#2b1055','#d53a9d','#ff9a5a']],['Океан',['#031b34','#0b6e99','#5ee7c5']],['Лес',['#071a12','#1f6f4a','#b7d96c']],['Ночь',['#05060f','#232b6b','#7b5cff']],['Огонь',['#1a0505','#a3201d','#ffb03a']],['Сакура',['#4a2545','#c96b93','#ffd6c9']]];
    const drawPreset=([c1,c2,c3])=>{
      const canvas=el('canvas');canvas.width=720;canvas.height=1280;const x=canvas.getContext('2d');
      const base=x.createLinearGradient(0,0,720,1280);base.addColorStop(0,c1);base.addColorStop(.55,c2);base.addColorStop(1,c3);
      x.fillStyle=base;x.fillRect(0,0,720,1280);
      [[120,260,420,c3],[640,620,460,c1],[200,1080,400,c2]].forEach(([px,py,r,color])=>{const g=x.createRadialGradient(px,py,0,px,py,r);g.addColorStop(0,color+'cc');g.addColorStop(1,color+'00');x.fillStyle=g;x.fillRect(0,0,720,1280)});
      return canvas;
    };
    PRESETS.forEach(([name,colors])=>{
      const tile=button('dmw-tile','');tile.setAttribute('aria-label','Обои «'+name+'»');
      tile.style.background='linear-gradient(160deg,'+colors.join(',')+')';tile.append(node('small','',name));
      tile.onclick=()=>drawPreset(colors).toBlob(blob=>{if(!blob){say('Не удалось создать обои.');return}select(tile);if(!draftBlob)light.input.value='64';showDraft(blob)},'image/jpeg',.82);
      gallery.append(tile);
    });

    blurChip.onclick=()=>{blurOn=!blurOn;updatePreview()};
    motionChip.onclick=()=>{motionOn=!motionOn;updatePreview()};
    blur.input.oninput=updatePreview;light.input.oninput=updatePreview;
    own.onclick=()=>picker.click();
    plain.onclick=()=>{select(plain);showDraft(null)};
    picker.onchange=()=>{
      const file=picker.files?.[0];picker.value='';if(!file)return;
      if(file.type&&!file.type.startsWith('image/')){say('Выберите файл изображения.');return}
      const url=URL.createObjectURL(file),img=new Image();
      img.onload=()=>{
        try{
          const max=1280,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight)),canvas=el('canvas');
          canvas.width=Math.max(1,Math.round(img.naturalWidth*scale));canvas.height=Math.max(1,Math.round(img.naturalHeight*scale));
          const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Не удалось обработать изображение');
          ctx.drawImage(img,0,0,canvas.width,canvas.height);
          canvas.toBlob(blob=>{URL.revokeObjectURL(url);if(!blob){say('Не удалось подготовить фотографию.');return}select(own);showDraft(blob)},'image/jpeg',.68);
        }catch(error){URL.revokeObjectURL(url);say('Ошибка обработки фотографии: '+(error?.message||error))}
      };
      img.onerror=()=>{URL.revokeObjectURL(url);say('Не удалось открыть эту фотографию. Попробуйте JPG или PNG.')};img.src=url;
    };
    const close=()=>{if(previewUrl){URL.revokeObjectURL(previewUrl);previewUrl=''}overlay.remove()};
    closeBtn.onclick=close;
    applyMine.onclick=async()=>{
      applyMine.disabled=true;applyMine.textContent='Сохранение…';
      try{
        if(draftBlob){await saveWallpaper(draftBlob,draftSettings);applyWallpaper(draftBlob,draftSettings);say('Обои установлены только у вас.')}
        else{await wallpaperDbAction('delete');try{localStorage.removeItem(wallpaperKey)}catch(_){}applyWallpaper(null);say('Стандартный фон восстановлен.')}
        close();
      }catch(error){say('Не удалось сохранить обои: '+(error?.message||error))}
      finally{applyMine.disabled=false;applyMine.textContent='Установить у себя'}
    };
    applyBoth.onclick=async()=>{
      if(!draftBlob)return;
      applyBoth.disabled=true;applyBoth.textContent='Отправка…';
      try{
        const data=await fitDmWallpaper(draftBlob);
        const result=await db.rpc('dm_wallpaper_share_request',{p_code:code,p_with:target,p_image:data,p_settings:draftSettings});
        if(result.error)throw result.error;
        const shareId=Number(result.data);if(!shareId)throw new Error('Сервер не вернул ID предложения');
        await saveWallpaper(draftBlob,draftSettings);applyWallpaper(draftBlob,draftSettings);
        await dmCall('[[SYNDICATE_WALLPAPER:'+shareId+']]',target);
        say('Обои установлены у вас. Карточка отправлена в переписку.');
        close();
      }catch(error){say('Не удалось отправить предложение: '+(error?.message||error))}
      finally{applyBoth.disabled=false;applyBoth.textContent='Предложить собеседнику'}
    };
    select(draftBlob?own:plain);showDraft(draftBlob);
    document.body.append(overlay);
  };
}
  let voiceRecorder=null,voiceStream=null,voiceChunks=[],voiceFile=null,voiceStarted=0,voiceTimer=null,voiceDisposed=false;
  const stopVoiceStream=()=>{if(voiceStream){voiceStream.getTracks().forEach(track=>{try{track.stop()}catch(_){}});voiceStream=null}};
  const clearVoice=()=>{
    if(voiceTimer){clearTimeout(voiceTimer);voiceTimer=null}
    if(voiceIgnoreClickTimer){clearTimeout(voiceIgnoreClickTimer);voiceIgnoreClickTimer=null}
    voiceIgnoreClick=false;
    stopVoiceStream();
        voiceFile=null;voiceChunks=[];voiceRecorder=null;vx.hidden=true;
    voicePointerDown=false;voiceLocked=false;voiceCancelRequested=false;voiceAutoSend=false;voiceStartPending=false;voiceStartPoint=null;voicePointerId=null;
    record.classList.remove('recording','locked');record.disabled=false;setMicIcon('mic');
  };  dmVoiceCleanup=()=>{voiceDisposed=true;if(voiceRecorder&&voiceRecorder.state==='recording'){try{voiceRecorder.stop()}catch(e){}}clearVoice()};
  const setMicIcon=mode=>{
    const icons={
      mic:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="2.5" width="6" height="12" rx="3"></rect><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0M12 17v4M8.5 21h7"></path></svg>',
      stop:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2"></rect></svg>',
      send:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"></path></svg>'
    };
    record.innerHTML=icons[mode]||icons.mic;
    record.setAttribute('aria-label',mode==='send'?'Отправить запись':mode==='stop'?'Идёт запись':'Удерживайте для записи');
  };
  let voicePointerDown=false,voiceLocked=false,voiceCancelRequested=false,voiceAutoSend=false,voiceStartPending=false,voiceStartPoint=null,voicePointerId=null,voiceIgnoreClick=false,voiceIgnoreClickTimer=null;
  dmVoiceCleanup=()=>{
    voiceDisposed=true;voicePointerDown=false;voiceLocked=false;voiceCancelRequested=true;
    if(voiceRecorder&&voiceRecorder.state==='recording'){try{voiceRecorder.stop()}catch(e){}}
    clearVoice();
  };
  const startVoiceRecording=async()=>{
    if(voiceStartPending||voiceRecorder?.state==='recording'||record.disabled)return;
    if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){status.textContent='Запись голоса не поддерживается этим браузером.';voicePointerDown=false;return}
    const hasLiveAudioStream=!!voiceStream&&voiceStream.getAudioTracks().some(track=>track.readyState==='live');
    voiceStartPending=true;voiceDisposed=false;status.textContent=hasLiveAudioStream?'Подготовка записи…':'Запрашиваю доступ к микрофону…';
    try{
      if(!hasLiveAudioStream){
        if(voiceStream)voiceStream.getTracks().forEach(track=>track.stop());
        voiceStream=await navigator.mediaDevices.getUserMedia({audio:true});
      }
      voiceStream.getAudioTracks().forEach(track=>track.enabled=true);
      voiceStartPending=false;
      // Do not start a recording if the user released the button while the iOS permission prompt was open.
      if(voiceDisposed||dmWith!==target||!voicePointerDown){
        voiceStream.getTracks().forEach(track=>track.stop());voiceStream=null;record.disabled=false;
        if(!voiceDisposed)status.textContent='Удерживайте микрофон, чтобы записать голосовое.';
        return;
      }
      const types=['audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/webm;codecs=opus','audio/webm'];
      const mime=types.find(type=>MediaRecorder.isTypeSupported?.(type))||'';
      voiceRecorder=new MediaRecorder(voiceStream,{...(mime&&{mimeType:mime}),audioBitsPerSecond:32000});voiceChunks=[];voiceDisposed=false;
      voiceRecorder.ondataavailable=e=>{if(e.data&&e.data.size)voiceChunks.push(e.data)};
      voiceRecorder.onstop=()=>{
        if(voiceTimer){clearTimeout(voiceTimer);voiceTimer=null}
        stopVoiceStream();
        record.disabled=false;record.classList.remove('recording','locked');setMicIcon('mic');vx.hidden=true;voiceLocked=false;
        if(voiceDisposed)return;
        if(voiceCancelRequested){
          voiceCancelRequested=false;voiceAutoSend=false;voiceChunks=[];voiceRecorder=null;
          status.textContent='Запись отменена.';return;
        }
        if(!voiceChunks.length){voiceAutoSend=false;status.textContent='Не удалось получить аудиозапись.';voiceRecorder=null;return}
        const type=voiceRecorder?.mimeType||voiceChunks[0].type||'audio/webm';
        const ext=type.includes('mp4')?'m4a':'webm';
        voiceFile=new File(voiceChunks,'Голосовое сообщение.'+ext,{type});
        voiceRecorder=null;voiceAutoSend=false;
        if(Date.now()-voiceStarted<600){voiceFile=null;status.textContent='Слишком короткая запись. Удерживайте микрофон.';return}
        sendVoice();
      };
      voiceStarted=Date.now();voiceRecorder.start();record.disabled=false;record.classList.add('recording');setMicIcon('stop');
      status.textContent='Запись… отпустите, чтобы отправить · влево — отмена · вверх — закрепить';
      voiceTimer=setTimeout(()=>{if(voiceRecorder?.state==='recording'){voiceAutoSend=true;voiceRecorder.stop()}},120000);
    }catch(err){
      voiceStartPending=false;
      stopVoiceStream();
      record.disabled=false;voicePointerDown=false;
      status.textContent=err?.name==='NotAllowedError'?'Нет доступа к микрофону. Разрешите его для сайта в настройках Safari.':'Не удалось начать запись: '+(err?.message||err);
    }
  };
  record.addEventListener('pointerdown',e=>{
    if(e.button!==undefined&&e.button!==0)return;
    if(voiceLocked){
      e.preventDefault();voiceLocked=false;voiceAutoSend=true;voiceIgnoreClick=true;
      if(voiceIgnoreClickTimer)clearTimeout(voiceIgnoreClickTimer);
      voiceIgnoreClickTimer=setTimeout(()=>{voiceIgnoreClick=false;voiceIgnoreClickTimer=null},350);
      status.textContent='Отправляю голосовое…';
      if(voiceRecorder?.state==='recording')voiceRecorder.stop();
      return;
    }
    if(record.disabled||voiceStartPending)return;
    e.preventDefault();voicePointerDown=true;voiceCancelRequested=false;voiceAutoSend=false;
    voicePointerId=e.pointerId;voiceStartPoint={x:e.clientX,y:e.clientY};
    try{record.setPointerCapture(e.pointerId)}catch(err){}
    startVoiceRecording();
  });
  record.addEventListener('pointermove',e=>{
    if(!voicePointerDown||e.pointerId!==voicePointerId||!voiceStartPoint)return;
    const dx=e.clientX-voiceStartPoint.x,dy=e.clientY-voiceStartPoint.y;
    if(dx<-72){
      voiceCancelRequested=true;status.textContent='Отпустите, чтобы отменить запись';
    }else if(dy<-72){
      voiceLocked=true;voicePointerDown=false;voiceIgnoreClick=true;if(voiceIgnoreClickTimer)clearTimeout(voiceIgnoreClickTimer);voiceIgnoreClickTimer=setTimeout(()=>{voiceIgnoreClick=false;voiceIgnoreClickTimer=null},350);record.classList.add('locked');setMicIcon('send');vx.textContent='✕ Отменить запись';vx.hidden=false;
      status.textContent='Запись закреплена. Нажмите ✓, чтобы отправить.';
    }
  });
  record.addEventListener('pointerup',e=>{
    if(e.pointerId!==voicePointerId)return;
    if(voiceLocked){voicePointerId=null;return}
    if(!voicePointerDown)return;
    voicePointerDown=false;voicePointerId=null;
    if(voiceCancelRequested){
      voiceAutoSend=false;
      if(voiceRecorder?.state==='recording')voiceRecorder.stop();
      else if(!voiceStartPending){voiceCancelRequested=false;status.textContent='Запись отменена.'}
      return;
    }
    if(voiceRecorder?.state==='recording'){voiceAutoSend=true;voiceRecorder.stop()}
  });
  const cancelVoiceGesture=()=>{
    if(!voicePointerDown&&!voiceStartPending)return;
    voicePointerDown=false;voicePointerId=null;voiceCancelRequested=true;voiceAutoSend=false;
    if(voiceRecorder?.state==='recording')voiceRecorder.stop();
  };
  record.addEventListener('pointercancel',cancelVoiceGesture);
  record.addEventListener('lostpointercapture',()=>{if(voicePointerDown)cancelVoiceGesture()});
  record.addEventListener('click',()=>{
    if(voiceIgnoreClick){voiceIgnoreClick=false;if(voiceIgnoreClickTimer){clearTimeout(voiceIgnoreClickTimer);voiceIgnoreClickTimer=null}return}
  });
  const sendVoice=async()=>{
    const voice=voiceFile;if(!voice)return;record.disabled=true;vx.hidden=true;status.textContent='Отправляю голосовое…';
    try{const url=await upload(voice);if(dmWith!==target)return;await send(url);if(voiceFile===voice)voiceFile=null;status.textContent=''}
    catch(err){status.textContent=t('Не получилось')+': '+err.message;vx.textContent='↻ Повторить отправку голосового';vx.hidden=false}
    finally{record.disabled=false}
  };
  vx.onclick=()=>{if(voiceRecorder?.state==='recording'){voiceLocked=false;voiceCancelRequested=true;voiceRecorder.stop()}else sendVoice()};
  let pushNoticeTimer=0;
  const pushNotice=value=>{console.debug(value);return;status.textContent=value;const notice=++pushNoticeTimer;setTimeout(()=>{if(notice===pushNoticeTimer&&status.textContent===value)status.textContent=''},1000)};
  const send=async(text,recipient=target)=>{
    if(recipient==='VS'){status.textContent='Боту VS нельзя отправлять личные сообщения.';return}
    const outgoing=String(text||'').slice(0,500);
    const box=$('#dmLog');
    dmPendingByTarget[recipient]=(dmPendingByTarget[recipient]||0)+1;
    let pendingRow=null;
    // Render immediately; the database request confirms persistence in the background.
    if(box&&dmWith===recipient){
      const quote=outgoing.match(/^↩ (.*)\n/),body=quote?outgoing.slice(quote[0].length):outgoing;
      const article=el('article'),row=el('div'),col=el('div');
      article.className='me';row.className='msg me';row.dataset.id='pending-'+Date.now()+'-'+Math.random().toString(36).slice(2);
      col.className='col';
      if(quote){const q=el('small',quote[1]);q.className='quote';article.append(q)}
      const content=el('span');content.append(...rich(body));
      if(/^([\p{Extended_Pictographic}\uFE0F\u200D]){1,6}$/u.test(body))content.className='big';
      article.append(content);
      const footer=el('div'),sentAt=el('time','Отправка…');
      footer.className='msg-footer';footer.append(sentAt);article.append(footer);
      col.append(article);row.append(col);pendingRow=row;box.append(row);box.scrollTop=box.scrollHeight;
    }
    try{
      const result=await dmCall(outgoing,recipient);
      dmPendingByTarget[recipient]=Math.max(0,(dmPendingByTarget[recipient]||1)-1);
      const pendingTime=pendingRow?.querySelector('time');if(pendingTime)pendingTime.textContent=new Date().toLocaleTimeString(lang,{hour:'2-digit',minute:'2-digit'});
      const messageId=(result?.list||[]).find(m=>m.mine)?.id;
      dmSeen='';
      dmPoll().catch(refreshError=>{
        console.warn('DM saved; dialog refresh failed:',refreshError);
        if(dmWith===recipient)status.textContent='Сообщение отправлено. Обновление переписки повторится автоматически.';
      });
      if(messageId){
        const payload=recipient.startsWith('group:')
          ? {code,action:'send',kind:'dm_group',ext:recipient.slice(6),item_id:messageId}
          : {code,action:'send',kind:'dm',to:recipient,item_id:messageId};
        Promise.resolve().then(()=>db.functions.invoke('push',{body:payload})).then(({data,error})=>{
          if(error)throw error;
          if(data?.error)throw new Error(data.error);
          if(!data?.sent&&data?.reason&& !['already_processed','no_mention','recipient_has_no_push_subscription','group_members_have_no_push_subscriptions','no_active_subscriptions'].includes(data.reason))
            console.warn('DM push not delivered:',data.reason);
        }).catch(pushError=>console.warn('DM push delivery failed:',pushError));
      }
      return result;
    }catch(error){
      dmPendingByTarget[recipient]=Math.max(0,(dmPendingByTarget[recipient]||1)-1);
      pendingRow?.remove();
      dmPoll().catch(()=>{});
      throw error;
    }
  };
  window.dmSticker=(url,recipient)=>send(url,recipient);
  window.dmStickerTarget=()=>target;
  f.onsubmit=async e=>{
    e.preventDefault();
    if(target==='VS'){status.textContent='Боту VS нельзя отправлять личные сообщения.';return}
    const v=i.value.trim();if(!v||b.disabled)return;
    if(editingMessage){const current=editingMessage;b.disabled=true;try{const{error}=await db.rpc('dm_message_edit',{p_code:code,p_with:target,p_message:current.id,p_body:(current.prefix+v).slice(0,500)});if(error)throw error;editingMessage=null;i.value='';b.textContent='➤';editBar.hidden=true;f.classList.remove('dm-editing');i.dispatchEvent(new Event('input',{bubbles:true}));status.textContent='';dmSeen='';await dmPoll()}catch(err){status.textContent='Не удалось изменить сообщение: '+(err.message||err)}finally{b.disabled=false}return}
    const outgoing=dmReply?('↩ '+dmReply.nick+': '+dmReply.text.replace(/\n/g,' ').slice(0,60)+'\n'+v).slice(0,500):v;
    dmReply=null;replyBar.hidden=true;i.value='';status.textContent='';
    const task=send(outgoing);
    task.catch(err=>{
      status.textContent=t('Не получилось')+': '+err.message;
      if(dmWith===target&&!i.value)i.value=v;
    });
  };
  file.onchange=async()=>{const chosen=file.files[0];file.value='';if(!chosen)return;if(target==='VS'){status.textContent='Боту VS нельзя отправлять файлы.';return}file.disabled=true;status.textContent='Загрузка…';
    try{const url=await upload(chosen);if(dmWith!==target)return;await send(url);status.textContent=''}catch(err){status.textContent=t('Не получилось')+': '+err.message}file.disabled=false};
  dmPoll().catch(showNetworkError);
};
const dmList=()=>{dmContactsOpen=false;dmWith=null;dmSeen='';listSeen='';setPageTitle('Личные');const p=panel('Личные сообщения'),box=el('div');box.id='dmLog';p.append(box);if(dmListCache){listSeen=JSON.stringify([dmListCache.groups||[],dmListCache.conversations||[]]);showDmList(box,dmListCache)}else box.append(el('small','Загружаем переписки…'));dmPoll().catch(showNetworkError)};
$('#dmTab').onclick=dmList;
const showNetworkError=e=>{const message=e?.message||'сервер не отвечает';const target=$('#dmStatus');if(target)target.textContent='Нет связи с сервером. Проверьте мобильную сеть или DNS. ('+message+')';else say('Нет связи с сервером. Проверьте сеть или DNS. ('+message+')')};
function poller(fn){
  let pending=null,last=0,again=false;
  const run=(force=false)=>{
    if(navigator.onLine===false)return;
    const now=Date.now();
    if(document.hidden&&now-last<30000)return;
    if(pending){if(force)again=true;return pending}
    last=now;
    pending=Promise.resolve().then(fn).catch(showNetworkError).finally(()=>{
      pending=null;
      if(again){again=false;run()}
    });
    return pending;
  };
  return run;
}
const pollDm=poller(()=>{lastDmLoad=Date.now();return dmPoll()});
const refreshApp=poller(()=>{lastAppLoad=Date.now();return api()});
/* Realtime: база шлёт пустой сигнал «есть новое», и мы сразу забираем данные.
   Пока канал подписан, опрос редкий (раз в 45 с). Нет канала (резервный сервер, плохая сеть), опрос снова каждые 5 с. */
const SLOW_POLL=45000,live={sync:false,dm:false};
let lastAppLoad=Date.now(),lastDmLoad=Date.now();
const nudge=fn=>{let timer=0,busy=false,again=false,done=0;
  const run=async()=>{timer=0;busy=true;try{await fn()}catch(e){showNetworkError(e)}busy=false;done=Date.now();if(again){again=false;go()}};
  const go=()=>{if(document.hidden||navigator.onLine===false)return;if(busy){again=true;return}if(!timer)timer=setTimeout(run,Math.max(0,done+2500-Date.now())+200+Math.random()*800)};
  return go};
const pingApp=nudge(()=>refreshApp(true)),pingDm=nudge(()=>pollDm(true));
const listen=(topic,key,go)=>db.channel(topic).on('broadcast',{event:'ping'},go).subscribe(state=>{live[key]=state==='SUBSCRIBED';if(live[key])go()});
listen('sync','sync',pingApp);
crypto.subtle?.digest('SHA-256',new TextEncoder().encode(code)).then(hash=>listen('u:'+[...new Uint8Array(hash)].map(b=>b.toString(16).padStart(2,'0')).join(''),'dm',pingDm));
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollDm()});
/* при открытом диалоге опрос частый: от него зависят отметки «прочитано» и то, слать ли пуш */
setInterval(()=>{if(!live.dm||$('#dm')||Date.now()-lastDmLoad>=SLOW_POLL)pollDm()},5000);pollDm();
window.addEventListener('offline',()=>say('Нет подключения к интернету.'));
window.addEventListener('online',()=>{say('Связь восстановлена. Подключаемся…');refreshApp(true);pollDm(true)});
// музыка и видео
$('#clip').onchange=async e=>{const file=e.target.files[0];e.target.value='';if(!file)return;say('Загрузка…');
  try{const fileUrl=await upload(file);await api('chat',{body:fileUrl});say('');$('#log').scrollTop=1e9}
  catch(err){say(t('Не получилось')+': '+err.message)}};
form('#cf','chat',v=>{if($('#cf').dataset.editId){v.body=(($('#cf').dataset.editQuote||'')+v.body).slice(0,500)}else if(reply){v.body=('↩ '+reply.nick+': '+reply.text.replace(/\n/g,' ').slice(0,60)+'\n'+v.body).slice(0,500);setReply(null)}return v});
const all=el('button','@все');all.type='button';all.onclick=()=>{const i=$('#cf [name=body]');i.value+='@все ';i.focus()};$('#cf .pick').prepend(all);
const mentionInput=$('#cf [name=body]');
const mentionPicker=el('div');mentionPicker.className='mention-picker';mentionPicker.hidden=true;mentionPicker.setAttribute('role','listbox');$('#cf').append(mentionPicker);
let mentionMatches=[],mentionActive=-1,mentionToken=null;
const hideMentionPicker=()=>{mentionPicker.hidden=true;mentionPicker.replaceChildren();mentionMatches=[];mentionActive=-1;mentionToken=null};
const refreshMentionPicker=()=>{
  const value=mentionInput.value,caret=mentionInput.selectionStart??value.length,before=value.slice(0,caret);
  const match=before.match(/(^|\s)@([\p{L}\p{N}_-]*)$/u);
  if(!match){hideMentionPicker();return}
  const query=match[2].toLocaleLowerCase();
  const start=caret-match[0].length+match[1].length;
  mentionToken={start,end:caret};
  const people=(data0?.people||[]).filter(p=>p?.nick&&p.nick.toLocaleLowerCase().startsWith(query)).sort((a,b)=>a.nick.localeCompare(b.nick,'ru'));
  mentionMatches=people;mentionActive=-1;mentionPicker.replaceChildren();
  if(!people.length){mentionPicker.append(el('small','Никого не найдено'));mentionPicker.hidden=false;return}
  for(const person of people){
    const option=el('button');option.type='button';option.setAttribute('role','option');
    const nick=el('strong',person.nick);option.append(nick);
    if(person.online)option.append(el('small',' · В сети'));
    option.onpointerdown=e=>e.preventDefault();
    option.onclick=()=>selectMention(person.nick);
    mentionPicker.append(option);
  }
  mentionPicker.hidden=false;
};
const selectMention=nick=>{
  if(!mentionToken)return;
  const value=mentionInput.value,token='@'+nick+' ';
  mentionInput.value=value.slice(0,mentionToken.start)+token+value.slice(mentionToken.end);
  const caret=mentionToken.start+token.length;hideMentionPicker();mentionInput.focus();mentionInput.setSelectionRange(caret,caret);
};
mentionInput.addEventListener('input',refreshMentionPicker);
mentionInput.addEventListener('click',refreshMentionPicker);
mentionInput.addEventListener('keyup',e=>{if(['ArrowUp','ArrowDown','Enter','Escape'].includes(e.key))return;refreshMentionPicker()});
mentionInput.addEventListener('keydown',e=>{
  if(mentionPicker.hidden)return;
  if(e.key==='Escape'){e.preventDefault();hideMentionPicker();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();if(!mentionMatches.length)return;
    mentionActive=(mentionActive+(e.key==='ArrowDown'?1:-1)+mentionMatches.length)%mentionMatches.length;
    [...mentionPicker.querySelectorAll('button')].forEach((b,i)=>{b.style.background=i===mentionActive?'#2b75aa':'transparent'});
    mentionPicker.querySelectorAll('button')[mentionActive]?.scrollIntoView({block:'nearest'});
  }else if(e.key==='Enter'&&mentionActive>=0&&mentionMatches[mentionActive]){
    e.preventDefault();selectMention(mentionMatches[mentionActive].nick);
  }
});

(()=>{
  const btnPush=$('#push'),btnTest=$('#pushTest'),hint=$('#hint');
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent),installed=navigator.standalone||matchMedia('(display-mode: standalone)').matches;
  const wait=(promise,stage,ms=12000)=>Promise.race([promise,new Promise((_,reject)=>setTimeout(()=>reject(new Error(stage+': превышено время ожидания')),ms))]);
  const call=async body=>{
    const{data,error}=await wait(db.functions.invoke('push',{body:{code,...body}}),'Ответ сервера',15000);
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    return data;
  };
  let reg=null,keyBytes=null,enabled=false,busy=false;
  const message=value=>{hint.hidden=false;hint.textContent=value};
  const paint=on=>{
    enabled=!!on;
    btnPush.hidden=false;
    btnPush.disabled=busy;
    btnPush.textContent=enabled?t('Выключить уведомления'):t('Включить уведомления');
    btnTest.hidden=!enabled;
    // Keep one state-specific handler, as in the original working implementation.
    btnPush.onclick=toggle;
  };
  const toggle=async()=>{
    if(busy)return;
    busy=true;btnPush.disabled=true;
    // Start the iOS permission request synchronously from the tap, before any await.
    let permissionRequest=null;
    if(!enabled&&Notification.permission==='default'){
      try{permissionRequest=Notification.requestPermission()}catch(err){permissionRequest=Promise.reject(err)}
    }
    try{
      const current=await wait(reg.pushManager.getSubscription(),'Подписка браузера');
      if(enabled){
        if(current){
          const data=current.toJSON();
          const removed=await wait(current.unsubscribe(),'Отключение подписки');
          if(!removed)throw new Error('Браузер не отключил подписку');
          try{await call({action:'unsub',sub:data})}
          catch(err){message('На этом устройстве уведомления выключены, но сервер не подтвердил удаление: '+err.message)}
        }
        paint(false);
        message(t('Уведомления выключены.'));
      }else{
        if(Notification.permission!=='granted'){
          const permission=await wait(permissionRequest||Notification.requestPermission(),'Разрешение браузера',30000);
          if(permission!=='granted')throw new Error(t('Уведомления запрещены в настройках телефона.'));
        }
        const sub=current||await wait(reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes}),'Создание подписки',15000);
        await call({action:'sub',sub:sub.toJSON()});
        paint(true);
        message(t('Уведомления включены.'));
      }
    }catch(err){
      // Read the browser's real state once; never leave the control stuck in a loading state.
      try{
        const actual=await wait(reg.pushManager.getSubscription(),'Проверка подписки',5000);
        paint(!!actual&&Notification.permission==='granted');
      }catch(_){paint(false)}
      message(t('Не получилось')+': '+(err?.message||String(err)));
    }finally{
      busy=false;btnPush.disabled=false;
    }
  };
  btnPush.type='button';
  btnPush.hidden=true;
  btnTest.type='button';
  btnTest.hidden=true;
  btnTest.onclick=async()=>{
    btnTest.disabled=true;
    try{const result=await call({action:'test'});message(result?.sent?'Тест отправлен на '+result.sent+' устройство(а).':'Тест не доставлен: '+(result?.reason||'нет активной подписки'))}
    catch(err){message(t('Не получилось')+': '+(err?.message||String(err)))}
    finally{btnTest.disabled=false}
  };
  (async()=>{
    try{
      if(!('serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window))throw new Error(t('Этот браузер не поддерживает push-уведомления.'));
      if(ios&&!installed)throw new Error(t('На iPhone сначала добавьте сайт на экран «Домой» и откройте его оттуда.'));
      reg=await wait(swRegistration,'Service Worker');
      if(!reg)throw new Error('Не удалось запустить Service Worker');
      await wait(navigator.serviceWorker.ready,'Готовность Service Worker');
      const keyResult=await call({action:'key'});
      if(!keyResult?.key)throw new Error('Сервер не вернул ключ уведомлений');
      const key=keyResult.key.replace(/-/g,'+').replace(/_/g,'/');
      keyBytes=Uint8Array.from(atob(key),c=>c.charCodeAt(0));
      let current=await wait(reg.pushManager.getSubscription(),'Подписка браузера');
      // Restore the server record for an existing browser subscription.
      if(current&&Notification.permission==='granted')await call({action:'sub',sub:current.toJSON()});
      paint(!!current&&Notification.permission==='granted');
      hint.hidden=true;
    }catch(err){
      btnPush.hidden=false;btnPush.disabled=true;btnPush.textContent=t('Уведомления недоступны');
      btnTest.hidden=true;
      message(t('Не получилось')+': '+(err?.message||String(err)));
    }
  })();
})();
;
$('#vsEditDay').onchange=()=>{
  const form=$('#vsEditor'),day=Number($('#vsEditDay').value),row=vsScheduleCache.find(x=>Number(x.weekday)===day);
  $('#vsEditTitle').value=row?.title||'';$('#vsEditBody').value=row?.body||'';
  form.dataset.loadedDay=String(day);form.dataset.dirty='';
};
$('#vsEditTitle').oninput=$('#vsEditBody').oninput=()=>{$('#vsEditor').dataset.dirty='1'};
$('#vsEditor').onsubmit=async e=>{
  e.preventDefault();const day=Number($('#vsEditDay').value),title=$('#vsEditTitle').value.trim(),body=$('#vsEditBody').value.trim(),save=$('#vsEditor button[type=submit]');
  if(!title||!body)return;save.disabled=true;
  try{await api('vs_update',{weekday:day,title,body});$('#vsEditor').dataset.dirty='';$('#vsEditor').dataset.loadedDay=String(day);say('Расписание VS сохранено.')}
  catch(err){say('Не удалось сохранить расписание VS: '+err.message)}
  finally{save.disabled=false}
};
$('#vsPublishNow').onclick=async()=>{
  const day=Number($('#vsEditDay').value),row=vsScheduleCache.find(x=>Number(x.weekday)===day);
  if($('#vsEditor').dataset.dirty){say('Сначала сохраните изменения расписания, затем публикуйте его.');return}
  if(!row)return;
  if(!confirm('Опубликовать выбранное расписание в общем чате и закрепить его вместо текущего закреплённого сообщения?'))return;
  const button=$('#vsPublishNow');button.disabled=true;
  try{await api('vs_publish_now',{weekday:day});say('Публикация VS отправлена в общий чат и закреплена.')}
  catch(err){say('Не удалось опубликовать VS: '+err.message)}
  finally{button.disabled=false}
};
form('#nf','news');$('#newsCancelEdit').onclick=()=>{const f=$('#nf');f.reset();delete f.dataset.editId;f.querySelector('.main').textContent='Опубликовать';$('#newsCancelEdit').hidden=true;say('Редактирование отменено.')};form('#if','invite');

document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshApp()});
try{const c=JSON.parse(localStorage.getItem('homeCache'));if(c&&c.c===code){render(c.d);window.dispatchEvent(new Event('syndicate:app-ready'))}}catch(e){console.warn('cache',e)}
  // The connectivity hint can be stale during standalone startup.
  if(navigator.onLine===false){
    api().catch(showNetworkError).finally(()=>window.dispatchEvent(new Event('syndicate:app-ready')));
  }else refreshApp();
  timer=setInterval(()=>{if(!live.sync||Date.now()-lastAppLoad>=SLOW_POLL)refreshApp()},5000);
}
