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
 let server,browser;
 try{
  buildFixture(dest);
  const types={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.woff2':'font/woff2'};
  server=http.createServer((request,response)=>{
   const pathname=new URL(request.url,'http://localhost').pathname;
   const file=path.resolve(dest,'.'+pathname);
   if(!file.startsWith(dest+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){response.writeHead(404).end();return}
   response.setHeader('content-type',types[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(response);
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  const engine=process.env.MOBILE_ENGINE==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(engine===chromium?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}:{}),...(process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{})});
  for(const [width,height] of [[320,568],[390,844],[430,932]]){
   const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
   await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
   const page=await context.newPage(),errors=[];
   page.on('pageerror',err=>errors.push(err.message));
   const b=name=>page.getByRole('button',{name,exact:typeof name==='string'});
   await page.goto(origin+'/fixture.html?page=chat');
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
   await award.locator('.aw-hail').click();
   assert.match(await page.locator('#cf [name=body]').inputValue(),/@Ghost/);
   for(const cls of ['is-promotion','is-demotion']){
     const rank=page.locator('#log .rk.'+cls);
     assert.equal(await rank.locator('.rk-ava').count(),1);
     const rect=await rank.boundingBox();assert(rect.width<=width);
   }
   await page.goto(origin+'/fixture.html?page=home');
   await b(/Центр союза/).click();await page.locator('.out-modal').getByRole('button',{name:'Магазин',exact:true}).click();await b(/Моя коллекция/).click();
   assert.equal(await page.locator('.out-poster').count(),1);
   await b('Посмотреть · Сияние').click();await b('Назад в магазин').click();
   await b('Все предметы').click();assert.equal(await page.locator('.out-poster').count(),3);
   await b('Закрыть').click();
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
   if(process.env.FIELD_SCREENSHOTS&&width===390){assert.equal(engineMode,'webgl');await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-02-Sindikasha-3D.png'})}
   assert.match(await guide.locator('.sg-copy').textContent(),/бонус \+20/);
   await guide.locator('.sg-query input').fill('Какая награда за операцию?');
   await guide.locator('.sg-send').click();
   assert.match(await guide.locator('.sg-copy').textContent(),/бонус \+20/);
   assert.equal(await page.evaluate(()=>fixtureActions.includes('claim')),false);
   await guide.locator('.sg-action').click();
   await guide.waitFor({state:'detached'});
   const events=page.locator('.out-modal');
   await events.getByRole('button',{name:'Забрать +20 ✦',exact:true}).click();
   await events.locator('.field-earned').waitFor({state:'visible'});
   assert.match(await events.locator('.field-earned').textContent(),/\+20.*220/s);
   assert.equal(await page.evaluate(()=>fixtureActions.filter(x=>x==='claim').length),1);
   if(process.env.FIELD_SCREENSHOTS&&width===390)await page.screenshot({path:process.env.FIELD_SCREENSHOTS+'/Syndicate-03-earned.png'});
   await events.locator('.field-earned-go').click();
   await events.getByRole('button',{name:'Все предметы',exact:true}).waitFor({state:'visible'});
   await events.getByRole('button',{name:'Закрыть',exact:true}).click();
   await page.locator('#outpost .field-guide').click();await guide.waitFor({state:'visible'});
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
   await page.goto(origin+'/fixture.html?page=profile');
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
   const art=page.waitForResponse(r=>r.url().endsWith('/'+frame+'-v6.webp'),{timeout:8000});
   await page.goto(origin+'/fixture.html?page=profile&reveal='+frame);
   assert((await art).ok());
   const dialog=page.locator('#frameReveal');
   await dialog.waitFor({state:'visible',timeout:8000});
   assert.equal(await dialog.getAttribute('data-scene'),width===320?'forge':width===390?'tide':'eclipse');
   assert.equal(await dialog.locator('.fr-guide').count(),0);
   if(width===390)await dialog.locator('.fr-skip').click();
   await dialog.locator('.fr-close').waitFor({state:'visible',timeout:10000});
   assert.equal(await dialog.locator('.fr-use').count(),0);
   assert.equal(await dialog.locator('.fr-gems i').count(),width===320?1:width===390?2:3);
   const rect=await dialog.locator('.fr-close').boundingBox();
   assert(rect.y+rect.height<=height+1);
   if(width===430){
    await dialog.locator('.fr-repeat').click();
    await dialog.locator('.fr-skip').click();
   }
   await dialog.locator('.fr-close').click();
   await dialog.waitFor({state:'detached'});
   if(width===320){
    const ceremony=page.evaluate(()=>{
     const user='ceremony-fixture', catalog=[['spark','Искра','Первая награда']];
     window.FrameReveal.sync(user,[],catalog,{});
     return new Promise(resolve=>window.FrameReveal.sync(user,['spark'],catalog,{use:resolve}));
    });
    await dialog.locator('.fr-guide').waitFor({state:'visible'});
    assert.match(await dialog.locator('.fr-guide').textContent(),/Синдикаша/);
    await dialog.locator('.fr-use').click();
    assert.equal(await ceremony,'spark');
    await dialog.waitFor({state:'detached'});
   }
   if(width===430){
    for(const [id,scene] of [['aurora','aurora'],['titan','citadel'],['test','crown']]){
     await page.evaluate(id=>FrameReveal.preview(id,'Особая рамка','Проверка сцены'),id);
     await dialog.waitFor({state:'visible'});
     assert.equal(await dialog.getAttribute('data-scene'),scene);
     await dialog.locator('.fr-skip').click();
     await dialog.locator('.fr-close').click();await dialog.waitFor({state:'detached'});
    }
   }
   assert.deepEqual(errors,[]);
   console.log(engine.name()+' '+width+'×'+height+' passed');
   await context.close();
  }
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dest,{recursive:true,force:true})}
})().catch(err=>{console.error(err);process.exitCode=1});
