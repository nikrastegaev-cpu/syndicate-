(()=>{
let current=null,target='chat';
const ctx=()=>{if(!window.stickerCtx)throw new Error(tr('приложение ещё загружается, попробуйте через пару секунд'));return window.stickerCtx};
const db={rpc:(...a)=>ctx().db.rpc(...a),functions:{invoke:(...a)=>ctx().db.functions.invoke(...a)}},upload=f=>ctx().upload(f),api=(...a)=>ctx().api(...a);
const rpc=async(action,data={})=>{const r=await db.rpc('sticker_api',{p_code:ctx().code,p_action:action,p_data:data});if(r.error){const m=r.error.message;throw new Error(({pack_limit:tr('можно создать не больше 10 паков'),sticker_limit:tr('в паке уже 40 стикеров'),bad_image:tr('картинка слишком большая')})[m]||m)}if(action==='create'||action==='add'||action==='delete')cache.clear();return r.data};
const all=()=>rpc('packs'),blobOf=async u=>{const get=async x=>{const r=await fetch(x);if(!r.ok)throw new Error(tr('картинка не загрузилась'));return r.blob()};try{return await get(u)}catch(e){const next=otherStorage(u);if(!next)throw e;return get(next)}};
const dataUrl=blob=>new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(r.error);r.readAsDataURL(blob)});
const bits=u=>u.slice(u.indexOf(',')+1);
/* png до 320px не пережимаем: так копии одного стикера совпадают байт в байт */
const ready=async blob=>{if(blob.type==='image/png'){const b=await createImageBitmap(blob),small=Math.max(b.width,b.height)<=320;b.close();if(small)return dataUrl(blob)}return dataUrl(await shrink(blob))};
const has=async(pack,img)=>(await rpc('items',{pack})).some(x=>bits(x)===bits(img));
const fit=async img=>{for(let side=256;img.length>500000&&side>=96;side-=40){const i=new Image();i.src=img;await i.decode();const k=side/Math.max(i.width,i.height),c=document.createElement('canvas');c.width=Math.max(1,Math.round(i.width*k));c.height=Math.max(1,Math.round(i.height*k));c.getContext('2d').drawImage(i,0,0,c.width,c.height);img=c.toDataURL('image/png')}return img};
const add=async(pack,blob)=>{const moving=/^(video\/webm|application\/x-tgsticker)$/.test(blob.type),img=moving?await dataUrl(blob):await fit(await ready(blob));if(await has(pack,img))throw new Error(tr('такой стикер уже есть в паке'));return rpc('add',{pack,img})};
/* удаление одного стикера: сервер отдаёт id в том же порядке, что и картинки */
const editRpc=async(action,data)=>{const r=await db.rpc('sticker_edit',{p_code:ctx().code,p_action:action,p_data:data});if(r.error)throw new Error(r.error.message);return r.data};
const removeSticker=async(pack,items,i)=>{say(tr('Удаляю стикер…'));const list=await editRpc('list',{pack:pack.id});
 const found=list[i]?.img===items[i]?list[i]:list.find(x=>x.img===items[i]);if(found)await editRpc('remove',{item:found.id});cache.clear();say(tr('Стикер удалён'))};
/* редактор перед загрузкой: обрезка и удаление фона. Возвращает Blob или null */
const edit=async(file,label)=>{const u=URL.createObjectURL(file),img=new Image();img.src=u;try{await img.decode()}finally{URL.revokeObjectURL(u)}
 const k=Math.min(1,900/Math.max(img.width,img.height)),W=Math.max(1,Math.round(img.width*k)),H=Math.max(1,Math.round(img.height*k));
 const canvas=()=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
 const work=canvas(),view=canvas(),wx=work.getContext('2d',{willReadFrequently:true}),vx=view.getContext('2d');
 let ops=[],tol=40,mode='crop',crop={x:0,y:0,w:W,h:H},drag=null,size=30,line=null;
 const rub=(a,b,w,back)=>{wx.save();
  if(back){const n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/(w/8))||1;wx.beginPath();for(let k=0;k<=n;k++){const x=a[0]+(b[0]-a[0])*k/n,y=a[1]+(b[1]-a[1])*k/n;wx.moveTo(x+w/2,y);wx.arc(x,y,w/2,0,Math.PI*2)}wx.clip();wx.clearRect(0,0,W,H);wx.drawImage(img,0,0,W,H);wx.restore();return}
  wx.globalCompositeOperation='destination-out';wx.strokeStyle='#000';wx.lineWidth=w;wx.lineCap=wx.lineJoin='round';wx.beginPath();wx.moveTo(a[0],a[1]);wx.lineTo(b[0],b[1]);wx.stroke();wx.restore()};
 const flood=(d,seeds,refs)=>{const seen=new Uint8Array(W*H),stack=seeds.slice(),max=tol*tol*3;
  while(stack.length){const p=stack.pop();if(seen[p])continue;seen[p]=1;const i=p*4;
   if(d[i+3]&&!refs.some(r=>(d[i]-r[0])**2+(d[i+1]-r[1])**2+(d[i+2]-r[2])**2<=max))continue;d[i+3]=0;
   const x=p%W;if(x)stack.push(p-1);if(x<W-1)stack.push(p+1);if(p>=W)stack.push(p-W);if(p<W*(H-1))stack.push(p+W)}};
 const draw=()=>{vx.clearRect(0,0,W,H);vx.drawImage(work,0,0);const{x,y,w,h}=crop;
  vx.fillStyle='rgba(0,0,0,.55)';vx.fillRect(0,0,W,y);vx.fillRect(0,y+h,W,H-y-h);vx.fillRect(0,y,x,h);vx.fillRect(x+w,y,W-x-w,h);
  vx.strokeStyle='#fff';vx.lineWidth=Math.max(2,W/200);vx.strokeRect(x,y,w,h);
  const r=Math.max(8,W/40);vx.fillStyle='#fff';for(const[cx,cy]of[[x,y],[x+w,y],[x,y+h],[x+w,y+h]])vx.fillRect(cx-r/2,cy-r/2,r,r)};
 const apply=()=>{wx.clearRect(0,0,W,H);wx.drawImage(img,0,0,W,H);
  for(const op of ops){
   if(op.pts){op.pts.forEach((p,i)=>rub(op.pts[i-1]||p,p,op.w,op.back));continue}
   const data=wx.getImageData(0,0,W,H),d=data.data,color=p=>[d[p*4],d[p*4+1],d[p*4+2]];
   if(op==='auto'){const edge=[];for(let x=0;x<W;x++)edge.push(x,W*(H-1)+x);for(let y=0;y<H;y++)edge.push(W*y,W*y+W-1);flood(d,edge,[0,W-1,W*(H-1),W*H-1].map(color))}else flood(d,[op],[color(op)]);
   wx.putImageData(data,0,0)}
  draw()};
 const point=e=>{const r=view.getBoundingClientRect(),c=(v,m)=>Math.max(0,Math.min(m,Math.round(v)));return{x:c((e.clientX-r.left)*W/r.width,W),y:c((e.clientY-r.top)*H/r.height,H),grab:26*W/r.width}};
 view.onpointerdown=e=>{e.preventDefault();const p=point(e);
  if(mode==='brush'||mode==='back'){if(line)return;view.setPointerCapture(e.pointerId);const at=[p.x,p.y];line={id:e.pointerId,w:size*W/view.getBoundingClientRect().width,pts:[at],back:mode==='back'};ops.push(line);rub(at,at,line.w,line.back);draw();return}
  view.setPointerCapture(e.pointerId);const{x,y,w,h}=crop,near=(a,b)=>Math.abs(a-b)<p.grab;
  const cx=near(p.x,x)?x+w:near(p.x,x+w)?x:null,cy=near(p.y,y)?y+h:near(p.y,y+h)?y:null;
  if(cx!==null&&cy!==null)drag={ax:cx,ay:cy};
  else if((w<W||h<H)&&p.x>x&&p.x<x+w&&p.y>y&&p.y<y+h)drag={dx:p.x-x,dy:p.y-y};
  else drag={ax:p.x,ay:p.y}};
 view.onpointermove=e=>{if(line){if(e.pointerId!==line.id)return;const p=point(e),at=[p.x,p.y];rub(line.pts[line.pts.length-1],at,line.w,line.back);line.pts.push(at);draw();return}
  if(!drag)return;const p=point(e);
  if('dx'in drag){crop.x=Math.max(0,Math.min(W-crop.w,p.x-drag.dx));crop.y=Math.max(0,Math.min(H-crop.h,p.y-drag.dy))}
  else{const w=Math.abs(p.x-drag.ax),h=Math.abs(p.y-drag.ay);if(w>8&&h>8)crop={x:Math.min(p.x,drag.ax),y:Math.min(p.y,drag.ay),w,h}}
  draw()};
 view.onpointerup=view.onpointercancel=e=>{if(line&&e.pointerId!==line.id)return;drag=null;line=null};
 return new Promise(done=>{const box=el('div');box.id='stEdit';box.setAttribute('role','dialog');box.setAttribute('aria-label',tr('Редактор стикера'));
  const finish=v=>{box.remove();done(v)},row=(...n)=>{const r=el('div');r.className='row1';r.append(...n);return r};
  const hint=el('p'),cropB=btn(tr('Обрезать'),()=>setMode('crop')),brushB=btn(tr('Стёрка'),()=>setMode('brush')),backB=btn(tr('Восстановить'),()=>setMode('back'));
  const setMode=m=>{mode=m;cropB.className=m==='crop'?'on':'';brushB.className=m==='brush'?'on':'';backB.className=m==='back'?'on':'';power.hidden=m!=='crop';brushSize.hidden=m==='crop';hint.textContent=m==='crop'?tr('Проведите по картинке, чтобы выделить область. Углы можно тянуть.'):m==='brush'?tr('Водите пальцем по тому, что нужно стереть.'):tr('Водите пальцем по тому, что нужно вернуть.')};
  const range=el('input');range.type='range';range.min=5;range.max=120;range.value=tol;range.onchange=()=>{tol=+range.value;apply()};
  const power=el('label',tr('Сила удаления фона'));power.append(range);
  const thick=el('input');thick.type='range';thick.min=8;thick.max=90;thick.value=size;thick.oninput=()=>{size=+thick.value};
  const brushSize=el('label',tr('Размер кисти'));brushSize.append(thick);
  const save=btn(tr('Добавить в пак'),()=>{const k=Math.min(1,320/Math.max(crop.w,crop.h)),c=document.createElement('canvas');c.width=Math.max(1,Math.round(crop.w*k));c.height=Math.max(1,Math.round(crop.h*k));c.getContext('2d').drawImage(work,crop.x,crop.y,crop.w,crop.h,0,0,c.width,c.height);c.toBlob(finish,'image/png')});save.className='on';
  box.append(el('p',label),view,hint,row(cropB,brushB,backB,btn(tr('Убрать фон'),()=>{ops.push('auto');apply()})),power,brushSize,row(btn(tr('Отменить шаг'),()=>{ops.pop();apply()}),btn(tr('Сбросить'),()=>{ops=[];crop={x:0,y:0,w:W,h:H};apply()})),row(btn(tr('Пропустить'),()=>finish(null)),save));
  document.body.append(box);setMode('crop');apply()})};
const btn=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=()=>Promise.resolve(fn(b)).catch(e=>say(tr('Не получилось: ')+e.message));return b};
const drop=()=>document.getElementById('stSheet')?.remove();
const close=()=>{seq++;drop()};
const loading=()=>{drop();const w=el('div');w.id='stSheet';w.style.minHeight='40dvh';w.append(el('p',tr('Загружаю…')));document.body.append(w)};
const shrink=async file=>{const u=URL.createObjectURL(file),i=new Image();i.src=u;await i.decode();const k=Math.min(1,320/Math.max(i.width,i.height)),c=document.createElement('canvas');c.width=Math.round(i.width*k);c.height=Math.round(i.height*k);c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(u);return new Promise(ok=>c.toBlob(ok,'image/png'))};
const newPack=async()=>{const name=prompt(tr('Название стикерпака'));if(!name?.trim())return null;current=await rpc('create',{name});return{id:current,name:name.trim()}};
/* недавние и уже загруженные стикеры: повторная отправка не грузит файл заново */
const sent=new Map();
const recents=()=>{try{return(JSON.parse(localStorage.getItem('stickerRecent'))||[]).filter(x=>!x.startsWith('data:image/webp'))}catch(_){return[]}};
const remember=src=>{try{localStorage.setItem('stickerRecent',JSON.stringify([src,...recents().filter(x=>x!==src)].slice(0,12)))}catch(_){}};
let sending=false;const hideKeyboard=()=>document.activeElement?.blur?.();
const sendSticker=async src=>{if(sending)return;sending=true;try{const to=target;close();hideKeyboard();window.sendSound?.();say(tr('Отправляю стикер…'));
 let url=sent.get(src);if(!url){const blob=await blobOf(src),kind=blob.type==='video/webm'?'webm':blob.type==='application/x-tgsticker'?'zip':'png';
  url=await upload(new File([kind==='png'&&blob.type==='image/webp'?await shrink(blob):blob],'sticker.'+kind,{type:kind==='webm'?'video/webm':kind==='zip'?'application/zip':'image/png'}));
  if(kind==='zip')url=url.split('#')[0]+'#sticker.tgs';else if(kind==='webm')url=url.split('#')[0]+'#sticker.webm';sent.set(src,url)}
 if(to==='dm'){await window.dmSticker(url)}else{await api('chat',{body:url});db.functions.invoke('push',{body:{code:ctx().code,action:'send',kind:'chat'}}).catch(()=>{})}remember(src);say('')}finally{hideKeyboard();sending=false}};
/* импорт статичных стикеров из Telegram по ссылке */
const importTg=async()=>{const link=prompt(tr('Ссылка на стикерпак Telegram'));if(!link?.trim())return;say(tr('Загружаю из Telegram…'));
 const r=await db.functions.invoke('tg-stickers',{body:{code:ctx().code,link}});if(r.error)throw new Error(tr('сервер импорта недоступен'));if(r.data.error)throw new Error(r.data.error);
 const{title,images}=r.data;if(!images.length)throw new Error(tr('в паке нет стикеров'));
 const name=(title||'Telegram').slice(0,24).trim(),old=(await all()).find(p=>p.mine&&p.name===name),id=old?old.id:await rpc('create',{name});
 let done=0,failed=0;for(const u of images){say(tr('Добавляю ')+(done+failed+1)+tr(' из ')+images.length);try{await add(id,await(await fetch(u)).blob());done++}catch(e){failed++}}
 cache.clear();current=id;await render();say(tr('Добавлено: ')+done+(failed?tr(', не добавлено (дубли или лимит): ')+failed:''))};
/* анимированные стикеры: играют только пока видны на экране */
let lottieLib=null;
const loadLottie=()=>lottieLib||=new Promise((ok,no)=>{const s=document.createElement('script');s.src='https://cdnjs.cloudflare.com/ajax/libs/lottie-web/5.12.2/lottie_light.min.js';s.onload=()=>ok(window.lottie);s.onerror=()=>{lottieLib=null;s.remove();no(new Error(tr('проигрыватель не загрузился')))};document.head.append(s)});
const seen=new Set();
const sync=async n=>{const on=seen.has(n)&&!document.hidden;
 if(n.tagName==='VIDEO'){if(on)n.play().catch(()=>{});else n.pause();return}
 if(!on){n.anim?.destroy();n.anim=null;return}
 if(n.anim||n.loading)return;n.loading=true;
 try{const lib=await loadLottie();n.data||=await new Response((await blobOf(n.dataset.src)).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  if(seen.has(n)&&!document.hidden&&n.isConnected)n.anim=lib.loadAnimation({container:n,renderer:'svg',loop:true,autoplay:true,animationData:JSON.parse(n.data)})
 }catch(e){n.textContent='🧩'}finally{n.loading=false}};
const watcher=new IntersectionObserver(list=>list.forEach(x=>{x.isIntersecting?seen.add(x.target):seen.delete(x.target);sync(x.target)}));
document.addEventListener('visibilitychange',()=>seen.forEach(sync));
const stickerEl=(src,kind)=>{kind||=src.startsWith('data:video/')?'webm':src.startsWith('data:application/x-tgsticker')?'tgs':'img';
 const n=el(kind==='webm'?'video':kind==='tgs'?'div':'img');n.className='sticker';
 if(kind==='img'){n.src=src;n.draggable=false;return n}
 if(kind==='webm'){n.muted=n.loop=n.playsInline=true;n.preload='metadata';n.src=src}else n.dataset.src=src;
 watcher.observe(n);return n};
window.stickerEl=stickerEl;
let removing=false,busy=false,seq=0;const cache=new Map();
const cached=async(key,load)=>{if(!cache.has(key))cache.set(key,await load());return cache.get(key)};
async function render(){const my=++seq;if(!cache.has('packs'))loading();const packs=(await cached('packs',all)).filter(p=>p.mine),recent=recents();
 const onRecent=current==='recent'&&recent.length,pack=onRecent?null:packs.find(p=>p.id===current)||packs[0];current=onRecent?'recent':pack?pack.id:null;
 if(pack&&!cache.has(pack.id))loading();
 const items=onRecent?recent:pack?await cached(pack.id,()=>rpc('items',{pack:pack.id})):[];if(my!==seq)return;drop();
 const sheet=el('div');sheet.id='stSheet';const tabs=el('div');tabs.className='row1';
 if(recent.length){const b=btn(tr('Недавние'),()=>{current='recent';return render()});if(onRecent)b.className='on';tabs.append(b)}
 for(const p of packs){const b=btn(p.name,()=>{current=p.id;return render()});if(p.id===current)b.className='on';tabs.append(b)}
 tabs.append(btn(tr('+ Пак'),async()=>{if(await newPack())await render()}),btn(tr('+ Из Telegram'),importTg),btn('✕',close));sheet.append(tabs);
 {const grid=el('div');grid.className='grid';
  items.forEach((src,i)=>{const img=stickerEl(src);const del=removing&&pack?.mine;const b=btn('',async()=>{if(!del)return sendSticker(src);if(busy||!confirm(tr('Удалить этот стикер из пака?')))return;busy=true;try{await removeSticker(pack,items,i);await render()}finally{busy=false}});if(del){b.className='del';b.setAttribute('aria-label',tr('Удалить стикер'))}b.append(img);grid.append(b)});
  sheet.append(grid);if(!onRecent&&!pack)sheet.append(el('p',tr('Паков пока нет. Нажмите «+ Из Telegram» или «+ Пак».')));
  if(pack?.mine){sheet.append(el('small',items.length+tr(' из 40')));const file=el('input');file.type='file';file.accept='image/*';file.multiple=true;file.hidden=true;
   file.onchange=async()=>{const files=[...file.files];close();try{for(let n=0;n<files.length;n++){const blob=await edit(files[n],tr('Стикер ')+(n+1)+tr(' из ')+files.length);if(!blob)continue;say(tr('Загружаю…'));await add(pack.id,blob);say('')}}catch(e){say(tr('Не получилось добавить: ')+e.message)}await render()};
   const tools=el('div');tools.className='row1';tools.append(btn(tr('+ Добавить картинки'),()=>file.click()),btn(removing?tr('Готово'):tr('Удалить стикеры'),()=>{removing=!removing;return render()}),btn(tr('Удалить пак'),async()=>{if(confirm(tr('Удалить пак «')+pack.name+'»?')){await rpc('delete',{pack:pack.id});await render()}}),file);sheet.append(tools)}}
 document.body.append(sheet)}
const trigger=to=>{const b=btn('',()=>{target=to;hideKeyboard();if(document.getElementById('stSheet'))return close();return render()});b.className='st-btn';b.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.5 21H9a6 6 0 0 1-6-6V9a6 6 0 0 1 6-6h6a6 6 0 0 1 6 6v3.500Z"/><path d="M12.500 21c0-6 2.500-8.500 8.500-8.500"/></svg>';b.setAttribute('aria-label',tr('Стикеры'));return b};
document.querySelector('#cf .row')?.prepend(trigger('chat'));
const warm=async()=>{try{const p=(await cached('packs',all)).find(x=>x.mine);if(p)await cached(p.id,()=>rpc('items',{pack:p.id}))}catch(_){cache.clear()}};
setTimeout(warm,2500);document.addEventListener('visibilitychange',()=>{if(!document.hidden){cache.clear();warm()}});
const addDm=()=>{const x=document.querySelector('#dm .dm-emoji');if(!x)return false;if(!x.parentElement.querySelector('.st-btn'))x.before(trigger('dm'));return true};
addDm();new MutationObserver(addDm).observe(document.body,{childList:true,subtree:true});
document.addEventListener('click',e=>{if(e.target.closest?.('nav,#chatTab,#dmTab'))close()});
/* тап мимо окна стикеров или смайлов закрывает его (прокрутка не считается) */
let tap=null;
document.addEventListener('pointerdown',e=>{tap={x:e.clientX,y:e.clientY,t:e.target}},true);
document.addEventListener('pointerup',e=>{const d=tap;tap=null;if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>10)return;const out=q=>!d.t.closest?.(q);
 const stickers=document.getElementById('stSheet')&&out('#stSheet,.st-btn,#stEdit'),emoji=out('.pick,.dm-emoji-picker,.emo,.dm-emoji');
 setTimeout(()=>{if(stickers)close();if(emoji)document.querySelectorAll('.pick,.dm-emoji-picker').forEach(p=>p.hidden=true)},50)},true);
/* сохранить чужой стикер себе (из меню по удержанию) */
const prepare=async src=>{let blob=await blobOf(src);
 if(/\.tgs($|\?)/i.test(src)||src.startsWith('data:application/x-tgsticker'))blob=new Blob([blob],{type:'application/x-tgsticker'});
 const moving=/^(video\/webm|application\/x-tgsticker)$/.test(blob.type);
 return{blob,img:moving?await dataUrl(blob):await fit(await ready(blob))}};
const owner=async img=>{for(const p of (await all()).filter(x=>x.mine))if(await has(p.id,img))return p;return null};
window.saveSticker=async src=>{
 try{const{blob,img}=await prepare(src),old=await owner(img);
  if(old)return say(tr('Этот стикер уже есть в паке «')+old.name+'»');
  const mine=(await all()).filter(x=>x.mine);
  const p=mine.find(x=>x.id===current)||mine[0]||{id:await rpc('create',{name:tr('Мои стикеры')}),name:tr('Мои стикеры')};
  await add(p.id,blob);say(tr('Стикер добавлен в «')+p.name+'»')}catch(err){say(tr('Не получилось: ')+err.message)}
};
/* как в Telegram: нажатие на чужой стикер показывает весь пак и добавляет его целиком */
const itemsOf=p=>cached(p.id,()=>rpc('items',{pack:p.id}));
const sourcePack=async img=>{for(const p of (await all()).filter(x=>!x.mine)){const items=await itemsOf(p);if(items.some(x=>bits(x)===bits(img)))return{pack:p,items}}return null};
const addPack=async({pack,items})=>{
 const old=(await all()).find(p=>p.mine&&p.name===pack.name),id=old?old.id:await rpc('create',{name:pack.name});
 const have=new Set((await rpc('items',{pack:id})).map(bits));let n=0;
 for(const img of items){say(tr('Добавляю ')+(++n)+tr(' из ')+items.length);if(!have.has(bits(img)))await rpc('add',{pack:id,img})}
 cache.clear();current=id;say(tr('Пак «')+pack.name+tr('» добавлен'))};
let asked=0;
const preview=async src=>{
 const my=++asked;document.getElementById('stAdd')?.remove();
 const box=el('div');box.id='stAdd';const card=el('div');
 const title=el('b'),grid=el('div');grid.className='grid';grid.append(stickerEl(src,/\.(webm|tgs)($|\?)/i.exec(src)?.[1].toLowerCase()));
 let job=null;
 const action=btn(tr('Проверяю…'),async b=>{b.disabled=true;try{await job();box.remove()}catch(e){b.disabled=false;throw e}});action.disabled=true;
 card.append(title,grid,action,btn(tr('Закрыть'),()=>box.remove()));
 box.onclick=e=>{if(e.target===box)box.remove()};box.append(card);document.body.append(box);
 const offer=(text,fn)=>{action.textContent=text;job=fn;action.disabled=!fn};
 try{const{img}=await prepare(src),found=await sourcePack(img);if(my!==asked)return;
  if(found){title.textContent=found.pack.name;grid.replaceChildren(...found.items.map(x=>stickerEl(x)));
   let full=false;for(const p of (await all()).filter(x=>x.mine&&x.name===found.pack.name)){const have=new Set((await itemsOf(p)).map(bits));full=found.items.every(x=>have.has(bits(x)))}
   offer(full?tr('Пак уже есть у вас'):tr('Добавить пак (')+found.items.length+')',full?null:()=>addPack(found))}
  else{const old=await owner(img);offer(old?tr('Уже есть у вас'):tr('Добавить стикер'),old?null:()=>window.saveSticker(src))}}
 catch(e){offer(tr('Добавить стикер'),()=>window.saveSticker(src));say(tr('Не получилось загрузить пак: ')+e.message)}};
let pressed=0;
document.addEventListener('pointerdown',()=>{pressed=Date.now()},true);
document.addEventListener('click',e=>{
 const s=e.target.closest?.(':is(#log,#dmLog) .sticker');
 if(!s||s.closest('.msg.me'))return;
 e.preventDefault();e.stopPropagation();
 if(Date.now()-pressed<450)preview(s.dataset.src||s.src)},true);
})();