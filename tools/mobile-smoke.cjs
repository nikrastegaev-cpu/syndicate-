/* Run with Playwright installed. Uses only synthetic data and a loopback server. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
(async()=>{
 const dest=fs.mkdtempSync(path.join(os.tmpdir(),'syndicate-mobile-'));
 const {buildFixture}=await import('./mobile-fixture.mjs');
 const {ceremonyAssets}=await import('./ceremony-assets.mjs');
 const ceremonyArt=Object.fromEntries(ceremonyAssets().map(({id,art})=>[id,art]));
 let server,browser;
 try{
  buildFixture(dest);
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
  server=http.createServer((request,response)=>{
   const pathname=new URL(request.url,'http://localhost').pathname;
   const file=path.resolve(dest,'.'+pathname);
   if(!file.startsWith(dest+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404).end();return}
   response.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(response);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const engine=process.env.MOBILE_ENGINE==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(engine===chromium?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1']}:{proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}}),...(process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{})});
  for(const [width,height] of [[320,568],[390,844],[430,932]]){
   const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   if(width===390&&fs.existsSync(path.join(dest,'maintenance.html'))){
    const requests=[];
    const track=request=>requests.push(request.url());
    page.on('request',track);
    await page.goto(origin+'/maintenance.html');
    await page.getByRole('heading',{name:'С Новым 2027 годом!'}).waitFor();
    assert.match(await page.locator('main').innerText(),/временно закрыт на технические работы/);
    assert.equal(await page.locator('input, form, button').count(),0);
    assert.equal(await page.evaluate(()=>typeof window.EMOJI),'undefined');
    assert(requests.every(url=>new URL(url).origin===origin),'Maintenance does not contact app services');
    assert(!requests.some(url=>/app-4\.js|vendor\//.test(url)),'Maintenance leaves application assets inert');
    page.off('request',track);
   }
   const b=name=>page.getByRole('button',{name,exact:typeof name==='string'});
   await page.goto(origin+'/fixture.html?page=chat');
   const composer=await page.locator('#cf .row').boundingBox();
   assert(composer.height>=42&&composer.y+composer.height<=height+1);
   const message=page.getByText('Всем привет!',{exact:true});
   await message.click({button:'right'});
   await b('В закладки').click();await b(/Чат · Поиск/).click();
   await page.getByRole('searchbox').fill('@ghost');
   assert.equal(await page.locator('.ct-count').textContent(),'1 из 2');
   await b('Закладки').click();await b('Ghost Всем привет!').click();
   assert.equal(await page.locator('#log .msg.saved-jump').count(),1);
   await page.goto(origin+'/fixture.html?page=chat&user=67891');await b(/Чат · Поиск/).click();await b('Закладки').click();
   assert.equal(await page.locator('.saved-item').count(),0);
   await page.goto(origin+'/fixture.html?page=chat');await b(/Чат · Поиск/).click();await b('Закладки').click();
   assert(await b('Ghost Всем привет!').isVisible());
   await b('Удалить закладку 1').click();assert.equal(await page.locator('.saved-item').count(),0);
   await b('Закрыть закладки').click();await b('Закрыть поиск').click();
   assert(await page.locator('#cf [name=body]').isVisible());
   await page.evaluate(()=>{
    const log=document.getElementById('log');
    const add=(id,cls,body)=>{
      const row=document.createElement('div');row.className='msg system';row.dataset.id=id;
      const col=document.createElement('div');col.className='col';
      const a=document.createElement('article');a.className=cls;a.append(body);col.append(a);row.append(col);log.append(row);return a;
    };
    add('91','frame-announcement',document.createTextNode('Поздравляем, «Ghost» открыл рамку «Легенда союза»'));
    for(const [id,promoted] of [['92',true],['93',false]]){
      const body=document.createElement('div');body.className='rank-event-content '+(promoted?'is-promotion':'is-demotion');
      body.innerHTML='<div class="rank-event-head"><span class="rank-event-symbol">↗</span><strong class="rank-event-title">РАНГ</strong></div><div class="rank-event-player">Ghost</div><div class="rank-event-transition"><span class="rank-event-rank rank-event-from">Р2</span><span class="rank-event-arrow">→</span><span class="rank-event-rank rank-event-to">Р'+(promoted?'3':'1')+'</span></div>';
      add(id,'rank-announcement',body);
      RankCard(body,{id,promoted,face:document.createTextNode('G')});
    }
   });
   const award=page.locator('#log .msg[data-id="91"] .award');
   await award.waitFor({state:'visible'});
   assert.equal(await award.getAttribute('data-scene'),'eclipse');
   assert.equal(await award.getAttribute('data-tier'),'3');
   await award.scrollIntoViewIfNeeded();
   assert.equal(await page.locator('.awx').count(),0);
   await award.locator('.aw-stage').click();
   await page.locator('.awx').waitFor({state:'visible'});
   assert.equal(await page.locator('.awx').getAttribute('data-tier'),'3');
   await page.locator('.awx-close').click();await page.locator('.awx').waitFor({state:'detached'});
   await award.locator('.aw-share').click();
   await page.locator('.ct-overlay').waitFor({state:'visible'});
   await page.locator('.ct-overlay').getByRole('button',{name:'Raven',exact:true}).click();
   assert.match(await page.locator('.ct-overlay .ct-quote').textContent(),/Карточка награды.*Легенда союза/s);
   assert.equal(await page.evaluate(()=>fixtureForward.length),0);
   await page.locator('.ct-overlay').getByRole('button',{name:'Отправить',exact:true}).click();
   await page.locator('.ct-overlay').waitFor({state:'detached'});
   assert.deepEqual(await page.evaluate(()=>fixtureForward.map(x=>x.target)),['Raven']);
   await award.locator('.aw-hail').click();
   assert.match(await page.locator('#cf [name=body]').inputValue(),/@Ghost/);
   for(const cls of ['is-promotion','is-demotion']){
     const rank=page.locator('#log .rk.'+cls);
     assert.equal(await rank.locator('.rk-ava').count(),1);
     const rect=await rank.boundingBox();assert(rect.width<=width);
   }
   await page.evaluate(()=>openFixtureDm());
   const dm=page.locator('#dm');await dm.getByRole('button',{name:'Поиск по переписке'}).click();
   const ds=dm.locator('.dm-workspace-search');
   await ds.getByRole('searchbox').fill('Сбор');
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'2 / 2');
   await ds.getByRole('button',{name:'Мои',exact:true}).click();
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'1 / 1');
   await ds.getByRole('button',{name:'Все',exact:true}).click();
   await ds.getByRole('button',{name:'Предыдущее совпадение'}).click();
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'1 / 2');
   await ds.getByRole('combobox',{name:'Автор сообщения'}).selectOption('Ghost');
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'1 / 1');
   await ds.getByLabel('Дата сообщения').fill('2026-12-30');
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'Нет совпадений');
   await ds.getByLabel('Дата сообщения').fill('2026-12-29');
   assert.equal(await ds.locator('.dm-ws-count').textContent(),'1 / 1');
   await ds.getByRole('searchbox').blur();
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-04-DM-search.png'});
   await page.evaluate(()=>{
    const log=document.getElementById('dmLog');
    const makeRow=(id,tag,label,url)=>{
     const row=document.createElement('div'),article=document.createElement('article'),content=document.createElement('span'),item=document.createElement(tag);
     row.className='msg';row.dataset.id=id;row._dmSearch={author:'Ghost',date:'2026-12-29',text:label};
     if(tag==='img'){item.alt=label;item.src=url}else{item.textContent=label;item.href=url}
     content.append(item);article.append(content);row.append(article);log.append(row);
    };
    makeRow('501','img','Фото перевала',location.origin+'/outpost.webp');
    makeRow('502','a','📎 Отчёт.pdf',location.origin+'/storage/v1/object/public/files/report.pdf');
    makeRow('503','a','Памятка','https://example.org/briefing');
    makeRow('pending-1','a','Не отправлено','https://example.net/private');
   });
   await page.evaluate(theme=>document.documentElement.dataset.theme=theme,width===320?'light':width===390?'dark':'game');
   const composerInput=dm.locator('form input:not([type=file])');
   await composerInput.fill('Черновик для Ghost');
   await ds.getByRole('button',{name:'Вложения переписки',exact:true}).click();
   const shelf=dm.getByRole('dialog',{name:'Вложения переписки',exact:true});
   assert.equal(await shelf.getByRole('button',{name:'Медиа 1',exact:true}).getAttribute('aria-pressed'),'true');
   await shelf.getByRole('button',{name:'Файлы 1',exact:true}).click();
   assert.match(await shelf.getByRole('link',{name:'Открыть · Отчёт.pdf'}).getAttribute('href'),/report\.pdf$/);
   await shelf.getByRole('button',{name:'Ссылки 1',exact:true}).click();
   assert.equal(await shelf.getByRole('link',{name:'Открыть · example.org'}).getAttribute('rel'),'noopener noreferrer');
   await page.evaluate(()=>document.querySelector('#dmLog [data-id="503"]').remove());
   await shelf.getByText('В загруженных сообщениях таких вложений нет.',{exact:true}).waitFor();
   await shelf.getByRole('button',{name:'Медиа 1',exact:true}).click();
   if(process.env.ATTACHMENT_SCREENSHOTS)await page.screenshot({path:process.env.ATTACHMENT_SCREENSHOTS+'/dm-attachments-'+width+'.png'});
   const photoMessage=shelf.getByRole('button',{name:'К сообщению · Фото перевала'});
   await photoMessage.focus();
   assert(await photoMessage.evaluate(async control=>{
    const row=document.createElement('div');
    row.className='msg';row.dataset.id='504';row._dmSearch={author:'Ghost',text:'Новое сообщение'};
    row.textContent='Новое сообщение';document.getElementById('dmLog').append(row);
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return document.activeElement===control;
   }),'A new text message must preserve focus in the attachments shelf');
   await photoMessage.click();
   // A role locator stops matching when dialog.close() hides the modal, before its
   // queued close handler removes the DOM node and restores focus. Wait for both.
   await page.locator('.dm-attachment-sheet').waitFor({state:'detached'});
   await page.waitForFunction(()=>document.activeElement?.dataset.id==='501',null,{timeout:3000});
   assert.equal(await page.evaluate(()=>document.activeElement?.dataset.id),'501');
   assert.equal(await composerInput.inputValue(),'Черновик для Ghost');
   await page.evaluate(()=>document.documentElement.dataset.theme='game');
   await ds.getByRole('button',{name:'К последним сообщениям'}).click();
   await ds.getByRole('button',{name:'Закрыть поиск'}).click();
   assert.equal(await ds.count(),0);
   assert(await dm.getByRole('button',{name:'Обои чата'}).isVisible());
   await page.evaluate(()=>openFixtureDm('Raven'));await page.locator('#dm').getByRole('button',{name:'Поиск по переписке'}).click();
   await page.locator('#dm .dm-workspace-search').getByRole('searchbox').fill('Сбор');
   assert.equal(await page.locator('#dm .dm-ws-count').textContent(),'Нет совпадений');
   await page.locator('#dm .dm-workspace-search').getByRole('button',{name:'Вложения переписки',exact:true}).click();
   await page.getByRole('dialog',{name:'Вложения переписки',exact:true}).getByText('В загруженных сообщениях таких вложений нет.',{exact:true}).waitFor();
   await page.evaluate(()=>openFixtureDm('Ghost'));
   assert.equal(await page.locator('.dm-attachment-sheet').count(),0);
   const allianceTheme=width===320?'light':width===390?'dark':'game';
   await page.goto(origin+'/fixture.html?page=home&route=ready&theme='+allianceTheme);
   const alliance=page.locator('#home'),operations=alliance.locator('.out-entry');
   await alliance.getByText('Северный рубеж',{exact:true}).waitFor();
   await alliance.getByText('Ур. 2 · 90 XP до цели',{exact:true}).waitFor();
   assert.match(await alliance.locator('.field-hint').textContent(),/Сигнал в тумане.*Награда доступна/);
   assert.equal(await page.locator('#syndicate-bottom-nav [data-t="adm"]').isHidden(),true);
   assert.equal(await page.locator('#syndicate-bottom-nav button').count(),6);
   assert((await operations.boundingBox()).width<=width);
   assert.equal(await alliance.locator('.tiles button').count(),2);
   const viewport=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth}));
   assert.equal(viewport.scroll,viewport.client);
   if(width===390){
    await page.goto(origin+'/fixture.html?page=home&route=ready&staff=1&theme='+allianceTheme);
    await alliance.getByText('Ур. 2 · 90 XP до цели',{exact:true}).waitFor();
    const nav=page.locator('#syndicate-bottom-nav');
    assert.equal(await nav.locator('button:visible').count(),6);
    assert(await nav.locator('[data-t="adm"] .nav-glyph svg').isVisible());
    const labels=await nav.locator('.nav-label').evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth+1));
    assert(labels,'All six visible navigation labels fit their tap targets');
   }
   if(process.env.ALLIANCE_SCREENSHOTS)await page.screenshot({path:process.env.ALLIANCE_SCREENSHOTS+'/Syndicate-Alliance-'+allianceTheme+'-'+width+'.png'});
   await alliance.locator('.field-progress').click();
   await page.locator('#profile').waitFor({state:'visible'});
   assert.equal(await page.locator('#syndicate-bottom-nav [data-t="profile"]').getAttribute('aria-current'),'page');
   await page.locator('#syndicate-bottom-nav [data-t="home"]').click();
   await alliance.locator('.field-shop').click();
   await page.locator('.out-modal').getByRole('button',{name:'Магазин',exact:true}).waitFor();
   await page.locator('.out-modal').getByRole('button',{name:'Закрыть',exact:true}).click();
   await page.goto(origin+'/fixture.html?page=home');
   await b(/^Открыть операцию «/).click();await page.locator('.out-modal').getByRole('button',{name:'Магазин',exact:true}).click();await b(/Моя коллекция/).click();
   assert.equal(await page.locator('.out-poster').count(),1);
   await b('Посмотреть · Сияние').click();await b('Назад в магазин').click();
   await b('Все предметы').click();assert.equal(await page.locator('.out-poster').count(),3);
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-05-inventory.png'});
   await page.locator('.out-modal').getByRole('button',{name:'Знаки',exact:true}).click();
   assert.equal(await page.locator('.out-badges .out-item').count(),3);
   await page.getByRole('button',{name:'Посмотреть · Лис',exact:true}).click();
   await page.locator('.out-badge-view').waitFor({state:'visible'});
   assert.match(await page.locator('.out-badge-chat').textContent(),/Командир/);
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-06-badge-preview.png'});
   await page.locator('.out-badge-view').getByRole('button',{name:'К покупке · 35 ✦',exact:true}).click();
   await page.locator('.out-confirm').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>fixtureActions.includes('buy')),false);
   await page.locator('.out-confirm').click();
   await page.locator('.out-badges .out-item[data-active=true]').waitFor({state:'visible'});
   assert.equal(await page.evaluate(()=>fixtureActions.filter(a=>a==='buy').length),1);
   await page.locator('.out-modal').getByRole('button',{name:'Все предметы',exact:true}).click();

   await page.locator('.out-modal').getByRole('button',{name:'Закрыть',exact:true}).click();
   assert(await page.locator('#home .tiles [data-tile=dm]').isVisible());
   assert.equal(await page.locator('#sindikasha').count(),0);
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-01-command.png'});
   await page.locator('#outpost .field-guide').click();
   const guide=page.locator('#sindikasha');
   await guide.waitFor({state:'visible'});
   assert.equal(await guide.getAttribute('data-mood'),'welcome');
   await guide.locator('.sg-art[data-engine]').waitFor({state:'visible',timeout:12000});
   const engineMode=await guide.locator('.sg-art').getAttribute('data-engine');
   assert(['webgl','fallback'].includes(engineMode));
   if(engineMode==='webgl'){await page.waitForFunction(()=>Number(document.querySelector('.sg-art')?.dataset.draws)>35)}
   if(engineMode==='webgl'&&width===320){
    await page.setViewportSize({width,height:420});
    const art=guide.locator('.sg-art');
    await guide.evaluate(dialog=>{
     dialog.querySelector('.sg-topics-menu').open=true;
     dialog.scrollTop=dialog.scrollHeight;
     const renderer=dialog.querySelector('canvas').getContext('webgl');
     const clear=renderer.clear.bind(renderer);
     renderer.clear=(...args)=>{window.fixtureRobotFrames=(window.fixtureRobotFrames||0)+1;return clear(...args)};
    });
    const clipped=await art.evaluate(node=>node.getBoundingClientRect().bottom<=node.closest('dialog').getBoundingClientRect().top);
    assert(clipped,'Sindikasha is completely above the dialog viewport');
    await page.waitForTimeout(200);
    const paused=await page.evaluate(()=>window.fixtureRobotFrames||0);
    await page.waitForTimeout(350);
    assert.equal(await page.evaluate(()=>window.fixtureRobotFrames||0),paused,'Offscreen renderer must stop issuing frames');
    await guide.evaluate(dialog=>{dialog.scrollTop=0;dialog.querySelector('.sg-topics-menu').open=false});
    await page.setViewportSize({width,height});
    await page.waitForFunction(count=>(window.fixtureRobotFrames||0)>count,paused);
   }
   if(process.env.FIELD_SCREENSHOTS&&width===390){assert.equal(engineMode,'webgl');await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-02-Sindikasha-3D.png'})}
   assert.match(await guide.locator('.sg-copy').textContent(),/бонус \+20/);
   assert.equal(await guide.getAttribute('data-skin'),'null');
   await guide.locator('.sg-options summary').click();
   await guide.getByRole('button',{name:'Бело-синий',exact:true}).click();
   await guide.locator('.sg-art[data-engine]').waitFor();
   assert.equal(await guide.getAttribute('data-skin'),'white');
   assert.equal(await guide.locator('canvas').count(),engineMode==='webgl'?1:0);
   await guide.locator('.sg-options summary').click();
   await guide.locator('.sg-query input').fill('Какая награда за операцию?');
   await guide.locator('.sg-send').click();
   assert.match(await guide.locator('.sg-copy').textContent(),/бонус \+20/);
   await guide.locator('.sg-query input').fill('Покажи баланс');
   await guide.locator('.sg-send').click();
   assert.match(await guide.locator('.sg-history').textContent(),/Какая награда/);
   await guide.locator('.sg-query input').fill('Какая награда за операцию?');
   await guide.locator('.sg-send').click();
   assert.equal(await page.evaluate(()=>fixtureActions.includes('claim')),false);
   await guide.locator('.sg-action').click();
   await guide.waitFor({state:'detached'});
   const events=page.locator('.out-modal');
   await events.getByRole('button',{name:'Забрать +20 ✦',exact:true}).click();
   await events.locator('.field-earned').waitFor({state:'visible'});
   assert.match(await events.locator('.field-earned').textContent(),/\+20.*185/s);
   assert.equal(await events.locator('.reward-scene').count(),0);
   assert.equal(await page.evaluate(()=>fixtureActions.filter(x=>x==='claim').length),1);
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-03-earned.png'});
   await events.locator('.field-earned-go').click();
   await events.getByRole('button',{name:'Все предметы',exact:true}).waitFor({state:'visible'});
   await events.getByRole('button',{name:'Закрыть',exact:true}).click();
   await page.locator('#outpost .field-guide').click();await guide.waitFor({state:'visible'});
   assert.equal(await guide.getAttribute('data-skin'),'null');
   await guide.locator('.sg-topics-menu summary').click();
   await guide.getByRole('button',{name:'Чаты',exact:true}).click();
   assert.equal(await guide.getAttribute('data-mood'),'help');
   assert.match(await guide.locator('.sg-copy').textContent(),/закладки/);
   await guide.getByRole('button',{name:'Следующая подсказка'}).click();
   assert.equal(await guide.getAttribute('data-mood'),'salute');
   const closeGuide=guide.getByRole('button',{name:'Закрыть',exact:true});
   const guideRect=await guide.boundingBox();
   assert(guideRect.width<=width&&guideRect.y+guideRect.height<=height+1);
   await closeGuide.click();await guide.waitFor({state:'detached'});
   assert(await page.locator('#outpost .field-guide').evaluate(e=>e===e.getRootNode().activeElement));
   const theme=width===320?'light':width===390?'dark':'game';
   await page.goto(origin+'/fixture.html?page=profile&portrait=1&theme='+theme);
   assert.equal(await page.locator('html').getAttribute('data-theme'),theme);
   assert.equal(await page.locator('#pageTitle').textContent(),'Профиль');
   assert.equal(await page.locator('#pageTitle').evaluate(el=>getComputedStyle(el).filter),'none');
   const progression=page.locator('#pmProgression');
   await progression.getByRole('heading',{name:'Уровень 2',exact:true}).waitFor();
   assert.equal(await progression.locator('progress').getAttribute('value'),'10');
   assert.equal(await progression.locator('.pm-trophy-list li').count(),2);
   assert.match(await progression.locator('.pm-trophy-list').innerText(),/Ледяной боец/);
   const frostArt=await progression.locator('.pm-trophy-art.f-frost').evaluate(el=>getComputedStyle(el,'::before').backgroundImage);
   assert(frostArt.includes('/'+ceremonyArt.frost),frostArt);
   assert((await progression.boundingBox()).width<=width);
   await progression.getByRole('button',{name:'К экспедиции дня',exact:true}).click();
   await page.locator('.out-modal').getByRole('button',{name:'Закрыть',exact:true}).click();
   await page.evaluate(()=>{
    window.fixtureProgress={xp:135,level:2,level_xp:35,level_size:100,missions:1,expeditions:5};
    window.dispatchEvent(new Event('syndicate:field-progress'));
    document.querySelector('nav [data-t="profile"]').click();
   });
   await progression.getByText('135 XP всего',{exact:true}).waitFor();
   assert.equal(await progression.locator('progress').getAttribute('value'),'35');
   if(process.env.PROGRESSION_SCREENSHOTS)await page.screenshot({path:process.env.PROGRESSION_SCREENSHOTS+'/progression-'+theme+'.png'});
   const profileClearance=await page.evaluate(()=>{
    window.scrollTo(0,document.documentElement.scrollHeight);
    return document.querySelector('#syndicate-bottom-nav').getBoundingClientRect().top-
      document.querySelector('#profileHome').getBoundingClientRect().bottom;
   });
   assert(profileClearance>=12,'Profile content must clear fixed navigation when scrolled to the end');
   assert.equal(await page.locator('#profileHome .pm-row svg').count(),3);
   assert.equal(await page.locator('#profileHome .pm-row > .ic').count(),0);
   const frameSurfaces=await page.evaluate(ceremonyArt=>{
    const ids=['spark','silver','neon','zombie','frost','gold','royal','prism','moon','storm','undead','tester','legend','aurora','titan','test'];
    const avatar=document.querySelector('#ava');
    const leader=document.querySelector('#hLeaderAvatar');
    const nick=document.querySelector('#hMe');
    const home=document.querySelector('#home'),profile=document.querySelector('#profile');
    home.hidden=false;profile.hidden=true;
    nick.textContent='ДлинныйНикЛидераСоюза';
    const surface=(tag,cls)=>{const el=document.createElement(tag);el.className=cls;document.body.append(el);return el};
    const card=surface('div','frame-item'),collection=document.createElement('button');
    card.append(collection);
    const roster=surface('span','roster-avatar'),chat=surface('span','ava');
    const direct=surface('span','dm-face'),member=surface('span','member-profile-avatar');
    const scan=(node,id)=>getComputedStyle(node,'::before').backgroundImage.includes('/'+(ceremonyArt[id]||'assets/frame-art/'+id+'-v6.webp'));
    const findings=ids.map(id=>{
     for(const [node,cls] of [[avatar,''],[leader,'ava'],[collection,'fr'],[roster,'ava roster-avatar'],[chat,'ava'],[direct,'dm-face'],[member,'member-profile-avatar']]){
      node.className=(cls+' f-'+id).trim();
     }
     const art=getComputedStyle(leader,'::before'),avatarBox=leader.getBoundingClientRect(),nickBox=nick.getBoundingClientRect();
     const artRight=avatarBox.left+parseFloat(art.left)+parseFloat(art.width);
     return {id,all:[avatar,leader,collection,roster,chat,direct,member].every(node=>scan(node,id)),clearance:nickBox.left-artRight};
    });
    [card,roster,chat,direct,member].forEach(el=>el.remove());
    avatar.className='f-legend';home.hidden=true;profile.hidden=false;
    return findings;
   },ceremonyArt);
   for(const entry of frameSurfaces){
    assert(entry.all,'Original art missing for '+entry.id+' in '+theme);
    assert(entry.clearance>=2,'Leader frame overlaps name for '+entry.id+' in '+theme);
   }
   assert.equal(await page.locator('.prism-stage canvas').count(),0);
   assert.equal(await page.locator('#pmStats').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);
   await page.locator('#profileHome .sg-launch').click();
   assert.equal(await page.locator('#sindikasha').getAttribute('data-mood'),'proud');
   await page.locator('#sindikasha .sg-close').click();
   await page.locator('#sindikasha').waitFor({state:'detached'});
   assert.equal(await page.locator('#profile .profile-line-icon svg').count(),3);
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
   const moments=await page.evaluate(()=>{
    const box=document.createElement('div');box.id='achievement-fixture';document.body.append(box);
    const cat=[['msgs','💬','Голос союза','Сообщения',[10,100,1000]]];
    const user='moments-'+innerWidth;
    AchievementMoment.sync(box,user,cat,{msgs:9});
    const baseline=box.children.length;
    AchievementMoment.sync(box,user,cat,{msgs:100});
    const tier=box.querySelector('.ach-moment')?.dataset.tier;
    box.replaceChildren();AchievementMoment.sync(box,user,cat,{msgs:100});
    const duplicate=box.children.length;
    AchievementMoment.sync(box,user,cat,{msgs:2});AchievementMoment.sync(box,user,cat,{msgs:100});
    const repeatAfterDecrease=box.children.length;
    box.remove();return {baseline,tier,duplicate,repeatAfterDecrease,variants:['aurora','titan','test','legend'].map(id=>FrameReveal.describe(id).scene)};
   });
   assert.deepEqual(moments,{baseline:0,tier:'2',duplicate:0,repeatAfterDecrease:0,variants:['aurora','citadel','crown','eclipse']});
   const frame=width===320?'spark':width===390?'gold':'legend';
   await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
   const artFile=ceremonyArt[frame];
   const art=page.waitForResponse(r=>r.url().endsWith('/'+artFile),{timeout:8000});
   await page.goto(origin+'/fixture.html?page=profile&reveal='+frame);
   assert((await art).ok());
   const framePaths=await page.evaluate(id=>{
    const contexts=[['section','profile','ava'],['div','frames','fr'],['div','log','ava'],['div','dmLog','dm-face']];
    return contexts.map(([tag,context,cls])=>{
     const root=document.createElement(tag), item=document.createElement('span');
     root.dataset.frameFixture=context;item.className=cls+' f-'+id;
     root.append(item);document.body.append(root);
     const url=getComputedStyle(item).getPropertyValue('--art');
     root.remove();return url;
    });
   },frame);
   assert(framePaths.every(url=>url.includes(artFile)),framePaths.join(', '));
   const dialog=page.locator('#frameReveal');
   await dialog.waitFor({state:'visible',timeout:8000});
   assert.equal(await dialog.getAttribute('data-scene'),width===320?'forge':width===390?'tide':'eclipse');
   assert.equal(await dialog.locator('.fr-guide').count(),0);
   if(width===390){
    // Gold has a pre-rendered ceremony; keep the overlay and skip assertions on the real movie path.
    assert.equal(await dialog.getAttribute('data-film'),'gold');
    assert(await dialog.locator('canvas:not(.fr-world)').isVisible());
    assert.equal(await dialog.locator('canvas.fr-world').count(),0);
    if(engine===chromium)await dialog.locator('video.fr-film.is-playing').waitFor({state:'visible'});
    if(await dialog.locator('.fr-skip').isVisible())await dialog.locator('.fr-skip').click();
    assert.equal(await dialog.locator('video.fr-film,canvas.fr-world').count(),0);
   }
   if(width===320)assert.equal(await dialog.locator('canvas.fr-world').count(),0);
   await dialog.locator('.fr-close').waitFor({state:'visible',timeout:10000});
   assert.equal(await dialog.locator('.fr-use').count(),0);
   assert.equal(await dialog.locator('.fr-gems i').count(),width===320?1:width===390?2:3);
   const rect=await dialog.locator('.fr-close').boundingBox();
   assert(rect.y+rect.height<=height+1);
   if(process.env.FRAME_SCREENSHOTS&&width===430)await page.screenshot({path:process.env.FRAME_SCREENSHOTS+'/Syndicate-v6-legend-reveal.png'});
   if(width===430){
    await dialog.locator('.fr-repeat').click();
    await dialog.locator('.fr-skip').click();
   }
   await dialog.locator('.fr-close').click();
   await dialog.waitFor({state:'detached'});
   if(width===390){
    // Preserve the original real GPU rendering/cleanup coverage on the reachable non-film fallback.
    await page.evaluate(()=>FrameReveal.preview('legacy-fixture','Рамка','Проверка резервной сцены'));
    await dialog.waitFor({state:'visible'});
    assert.equal(await dialog.getAttribute('data-film'),null);
    const hasGPU=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'));
    if(hasGPU)await dialog.locator('canvas.fr-world').waitFor({state:'visible'});
    assert(await dialog.locator('canvas:not(.fr-world)').isVisible());
    await dialog.locator('.fr-skip').click();
    assert.equal(await dialog.locator('canvas.fr-world').count(),0);
    await dialog.locator('.fr-close').click();
    await dialog.waitFor({state:'detached'});
   }
   if(width===320){
    await page.evaluate(()=>{
     const user='ceremony-fixture', catalog=[['spark','Искра','Первая награда']];
     window.frameEquipCalls=[];
     const bridge={use:async id=>{window.frameEquipCalls.push(id)}};
     window.FrameReveal.sync(user,[],catalog,bridge);
     window.FrameReveal.sync(user,['spark'],catalog,bridge);
     window.FrameReveal.sync(user,['spark'],catalog,bridge);
    });
    await dialog.locator('.fr-use').waitFor({state:'visible'});
    assert.equal(await dialog.getAttribute('data-film'),'spark');
    assert.match(await dialog.innerText(),/Искра/);
    assert.equal(await dialog.locator('video,.fr-world').count(),0);
    await dialog.locator('.fr-use').click();
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>frameEquipCalls),['spark']);
    await page.evaluate(()=>{
     const catalog=[['legend','Легенда союза','500 сообщений в общем чате']];
     const bridge={use:async id=>{window.frameEquipCalls.push(id)}};
     const user='legend-fixture';
     FrameReveal.sync(user,[],catalog,bridge);
     FrameReveal.sync(user,['legend'],catalog,bridge);
     FrameReveal.sync(user,['legend'],catalog,bridge);
    });
    await dialog.locator('.fr-use').waitFor({state:'visible'});
    assert.equal(await dialog.getAttribute('data-legend'),'forged');
    assert.equal(await dialog.locator('video,.fr-world').count(),0,'Reduced motion bypasses video and GPU effects');
    await dialog.locator('.fr-use').click();
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>frameEquipCalls),['spark','legend']);
   }
   if(width===430){
    for(const [id,scene] of [['aurora','aurora'],['titan','citadel'],['test','crown'],['frost','glacier'],['storm','tempest'],['prism','prismatic']]){
     await page.evaluate(id=>FrameReveal.preview(id,'Особая рамка','Проверка сцены'),id);
     await dialog.waitFor({state:'visible'});
     assert.equal(await dialog.getAttribute('data-scene'),scene);
     await dialog.locator('.fr-skip').click();
     if(process.env.FRAME_SCREENSHOTS&&['aurora','frost'].includes(id)){await dialog.locator('.fr-close').waitFor({state:'visible'});await page.screenshot({path:process.env.FRAME_SCREENSHOTS+'/Syndicate-v6-'+id+'-reveal.png'})}
     await dialog.locator('.fr-close').click();await dialog.waitFor({state:'detached'});
    }
   }
   if(width===430){
    await page.goto(origin+'/fixture.html?page=home&catalog=expanded');
    await page.locator('#outpost .out-entry').click();
    await page.locator('.out-modal').getByRole('button',{name:'Магазин',exact:true}).click();
    await page.locator('.out-modal').getByRole('button',{name:'Знаки',exact:true}).click();
    assert.equal(await page.locator('.out-badges .out-item').count(),9);
    await page.getByRole('button',{name:'Посмотреть · Страж',exact:true}).click();
    await page.locator('.out-badge-view').getByRole('button',{name:'К покупке · 90 ✦',exact:true}).click();
    await page.locator('.out-confirm').click();await page.locator('.out-badges .out-item[data-active=true]').waitFor({state:'visible'});
   }
   {
    const theme=width===320?'light':width===390?'dark':'game';
    const cycle=origin+'/fixture.html?page=home&route=cycle&theme='+theme;
    await page.goto(cycle);
    const entry=page.locator('#outpost .out-entry');
    const expedition=page.locator('.expedition');
    await entry.click();
    await expedition.getByRole('button',{name:'Забрать бонус · +20 ✦',exact:true}).click();
    await expedition.getByRole('button',{name:/Медики/}).click();
    for(const sector of [1,2,3]){
     await expedition.getByRole('button',{name:'Сектор '+sector,exact:true}).click();
     if(sector<3)await expedition.getByRole('button',{name:'Сектор '+sector+' · рядом тайников: 1',exact:true}).waitFor();
     if(sector===1){
      await page.reload();
      await entry.click();
      await expedition.getByRole('button',{name:'Сектор 1 · рядом тайников: 1',exact:true}).waitFor();
      if(process.env.EXPEDITION_SCREENSHOTS)await page.screenshot({path:process.env.EXPEDITION_SCREENSHOTS+'/expedition-'+theme+'.png'});
     }
    }
    await expedition.getByRole('button',{name:'Получить +15 ✦',exact:true}).click();
    assert.match(await page.locator('.field-earned').textContent(),/\+15.*245/s);
    assert.equal(await expedition.getByRole('button',{name:'Экспедиция завершена',exact:true}).isDisabled(),true);
    await expedition.getByRole('button',{name:'История наград',exact:true}).click();
    await page.locator('.out-content .out-item').filter({hasText:'Экспедиция'}).waitFor();
    await page.reload();
    await entry.click();
    assert.equal(await expedition.getByRole('button',{name:'Экспедиция завершена',exact:true}).isDisabled(),true);
   }
   if(width===390){
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto(origin+'/fixture.html?page=home&route=ready');
    await page.locator('#outpost .out-entry').click();
    const gpu=await page.evaluate(()=>!!document.createElement('canvas').getContext('webgl'));
    const sceneLoad=page.waitForResponse(r=>r.url().includes('/expedition-reward-scene.js?v=1'));
    await page.locator('.expedition .exp-action').click();
    assert.equal((await sceneLoad).status(),200);
    if(gpu){
     await page.locator('.reward-skip').waitFor();
     await page.waitForFunction(()=>document.querySelector('#outpost').shadowRoot.querySelector('.reward-scene canvas')?.height!==150);
     await page.locator('.reward-skip').click();
    }
    await page.locator('.reward-scene').waitFor({state:'detached'});
    assert.match(await page.locator('.field-earned').textContent(),/\+15.*215/s);
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.getByText('Экспедиция завершена',{exact:true}).waitFor();
    assert.equal(await page.locator('.expedition .exp-action').isDisabled(),true);
    assert.equal(await page.evaluate(()=>fixtureActions.filter(x=>x==='expedition').length),1);
    await page.goto(origin+'/fixture.html?page=roster');
    await page.evaluate(()=>{
     document.querySelector('#rosterList').innerHTML='<div class="roster-leaders"><button class="roster-entry" data-nick="Leader">Leader</button></div><details class="roster-rank" data-rank="3"><summary>R3</summary><button class="roster-entry" data-nick="Ghost" data-online="1">Ghost</button></details><details class="roster-rank" data-rank="2"><summary>R2</summary><button class="roster-entry" data-nick="Raven" data-online="0">Raven</button></details>';
    });
    assert.equal(await page.locator('.pt-roster').count(),0);
    assert.equal(await page.locator('.roster-tools :is(input,select)').count(),3);
    await page.locator('#rosterRank').selectOption('3');
    assert(await page.locator('[data-rank="3"] .roster-entry').isVisible());
    assert(!(await page.locator('[data-rank="2"]').isVisible()));
    await page.locator('#rosterPresence').selectOption('offline');
    assert(await page.locator('#rosterEmpty').isVisible());
    await page.locator('#rosterPresence').selectOption('online');
    await page.locator('#rosterSearch').fill('raven');
    assert(await page.locator('#rosterEmpty').isVisible());
    await page.locator('#rosterSearch').clear();
    assert(await page.locator('[data-rank="3"] .roster-entry').isVisible());
    await page.goto(origin+'/fixture.html?page=news');
    await page.evaluate(()=>{document.querySelector('#newsList').innerHTML='<article class="nx nx-important"><h3>Сбор</h3><p>Сегодня</p><div data-poll="7"></div></article><article class="nx nx-news"><h3>Обновление</h3><p>Завтра</p></article>'});
    assert.equal(await page.locator('.pt-news input[type=search]').count(),0);
    await page.locator('.pt-news select').selectOption('poll');
    assert(await page.locator('#newsList .nx-important').isVisible());
    assert(!(await page.locator('#newsList .nx-news').isVisible()));
    assert.equal(await page.locator('.pt-news output').textContent(),'Найдено · 1');
    await page.goto(origin+'/fixture.html?page=profile');
    await page.evaluate(()=>{document.querySelector('#profileHome').hidden=true;document.querySelector('#framesPage').hidden=false;document.querySelector('#frames').innerHTML='<h4 class="frames-group">Чат</h4><div class="frames-next">Следующая цель</div><div class="frame-item unlocked equipped">Искра</div><div class="frame-item locked">Секрет</div>'});
    await page.locator('.pt-frames select').selectOption('worn');
    assert(await page.locator('#frames .equipped').isVisible());
    assert(!(await page.locator('#frames .locked').isVisible()));
    assert(!(await page.locator('#frames .frames-next').isVisible()));
    await page.locator('.pt-frames select').selectOption('all');
    assert(await page.locator('#frames .frames-next').isVisible());
    await page.evaluate(()=>{document.querySelector('#framesPage').hidden=true;document.querySelector('#settingsPage').hidden=false;document.querySelector('[data-tile="faq"]').onclick=()=>document.body.dataset.faqOpened='yes'});
    await page.locator('.pt-help button').click();assert.equal(await page.locator('body').getAttribute('data-faq-opened'),'yes');
    await page.goto(origin+'/fixture.html?page=adm');
    assert(!(await page.locator('.pt-hq').isVisible()));
    await page.evaluate(()=>document.querySelector('#tools').hidden=false);
    assert(await page.locator('.pt-hq').isVisible());
    await page.locator('.pt-hq button').last().click();
   }
   assert.deepEqual(errors,[]);
   console.log(engine.name()+' '+width+'×'+height+' passed');
   await context.close();
  }
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dest,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
