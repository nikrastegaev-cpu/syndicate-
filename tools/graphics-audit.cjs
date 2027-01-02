/* Run with Playwright installed. Uses only synthetic data and a loopback server. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {chromium,webkit}=require('playwright');
(async()=>{
 const dest=fs.mkdtempSync(path.join(os.tmpdir(),'syndicate-mobile-'));
 const {buildFixture}=await import(require('node:url').pathToFileURL(path.resolve('tools/mobile-fixture.mjs')));
 const {ceremonyAssets}=await import(require('node:url').pathToFileURL(path.resolve('tools/ceremony-assets.mjs')));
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
  const out=process.env.AUDIT_DIR;
  if(out)fs.mkdirSync(out,{recursive:true});
  const scenes=ceremonyAssets(),ids=scenes.map(scene=>scene.id);
  assert.equal(new Set(ids).size,16);
  const app=fs.readFileSync('app-4.js','utf8');
  const paintDm=app.slice(app.indexOf('paintDm=()=>{const n=dmTotal()'),app.indexOf('const dmCall='));
  const findings=[],metrics=[];
  let rendered=0,staticFinals=0;
  const shot=(page,name,options={})=>out?page.screenshot({path:path.join(out,name+'.png'),...options}):Promise.resolve();
  for(const width of [320,390,430])for(const theme of ['light','dark','game']){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
    const external=[],movies=[];
    await context.route('**/*',route=>{
      const url=route.request().url();
      if(!url.startsWith(origin+'/')){external.push(url);return route.abort()}
      if(/\.(mp4|webm)$/.test(url))movies.push(url);
      return route.continue();
    });
    const page=await context.newPage();page.setDefaultTimeout(6500);
    const fixture=route=>origin+'/fixture.html?page='+route+'&theme='+theme+'&people&portrait&editorial&hq=5&insignia&wallpapers';
    await page.goto(fixture('home'));
    const samples=await page.evaluate(async scenes=>{
      const $=selector=>document.querySelector(selector);
      const nodes={
        profile:$('#ava'), leader:$('#hLeaderAvatar'),
        roster:$('.roster-person .roster-avatar'), chat:$('#log .ava')
      };
      const name=$('#hMe');name.textContent='АлександраВишневскаяСеверногоРубежа';
      const collection=document.createElement('article');collection.className='frame-item';
      const thumb=document.createElement('button');thumb.className='fr';collection.append(thumb);$('#profileHome').append(collection);nodes.collection=thumb;

      const member=document.createElement('div');member.className='member-profile-avatar';document.body.append(member);nodes.member=member;
      const dm=document.createElement('div');dm.id='dm';dm.innerHTML='<div class="dm-head"><div class="dm-peer-avatar">К</div><h3>ДругойУчебныйСобеседник</h3></div><div id="dmLog"><div class="dm-list"><button class="dm-row"><span class="dm-avatar">К</span><span class="dm-info">УчебныйСобеседник</span></button></div><div class="dm-message"><div class="dm-face">К</div></div></div>';
      document.body.append(dm);nodes.dmHeader=dm.querySelector('.dm-peer-avatar');nodes.dmList=dm.querySelector('.dm-avatar');nodes.dmMessage=dm.querySelector('.dm-face');
      const baseClasses=Object.fromEntries(Object.entries(nodes).map(([key,value])=>[key,[...value.classList].filter(c=>!c.startsWith('f-')).join(' ')]));
      const findings=[],metrics={};
      for(const [name,node] of Object.entries(nodes)){
        const section=node.closest('main>section');
        if(section)section.hidden=false;
        node.className=baseClasses[name];
        const base=node.getBoundingClientRect();
        for(const scene of scenes){
          node.className=(baseClasses[name]+' f-'+scene.id).trim();
          const style=getComputedStyle(node,'::before'),bounds=node.getBoundingClientRect();
          const actual=style.backgroundImage.includes('/'+scene.art);
          const shift=Math.max(Math.abs(bounds.width-base.width),Math.abs(bounds.height-base.height));
          const next=name==='leader'?$('#hMe'):name==='dmHeader'?dm.querySelector('h3'):null;
          const overlap=next?next.getBoundingClientRect().left-(bounds.left+parseFloat(style.left)+parseFloat(style.width)):null;
          metrics[name]={w:bounds.width,h:bounds.height,artW:parseFloat(style.width),artH:parseFloat(style.height),left:parseFloat(style.left),top:parseFloat(style.top)};
          if(!actual||Math.abs(shift)>1||overlap!==null&&overlap<2)findings.push({surface:name,id:scene.id,actual,shift,overlap});
        }
        if(section&&section.id!=='home')section.hidden=true;
      }
      dm.remove();member.remove();collection.remove();
      const images=[];
      for(const scene of scenes){
        const image=new Image();image.src=scene.art;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
        const paint=canvas.getContext('2d');paint.drawImage(image,0,0);
        if(paint.getImageData(image.width>>1,image.height>>1,1,1).data[3]!==0)throw Error('Opaque center: '+scene.id);
        images.push(scene.id);
      }
      return {findings,images,metrics};
    },scenes);
    metrics.push({width,theme,surfaces:samples.metrics});
    findings.push(...samples.findings.map(f=>({width,theme,...f})));
    rendered+=samples.images.length;
    await page.goto(fixture('chat'));
    const labels=await page.evaluate(source=>{
      const $=s=>document.querySelector(s),dmTotal=()=>1,t=x=>x,chatN=0;
      const before=$('#dmTab svg')!==null;
      let paintDm;eval(source);paintDm();
      return {before,after:$('#dmTab svg')!==null,label:$('#dmTab').textContent.trim(),composer:$('#cf').getBoundingClientRect().width};
    },paintDm);
    if(!labels.after)findings.push({width,theme,surface:'dmTab',issue:'vector icon lost on unread refresh'});
    assert.equal(labels.label,'Личные');
    assert(labels.composer>0);
    if(width===390)await shot(page,'chat-'+theme);
    await page.goto(fixture('news'));
    assert.equal(await page.locator('#news input[type=search]').count(),0);
    if(width===390&&!process.env.AUDIT_LAYOUT_ONLY){
      await page.goto(fixture('home'));
      assert.equal(await page.locator('nav [data-t]:visible svg').count(),6);
      await shot(page,'home-'+theme);
      await page.locator('#outpost .field-shop').click();
      const modal=page.locator('.out-modal');
      await modal.getByRole('button',{name:'Все предметы',exact:true}).click();
      assert.equal(await modal.locator('.out-item').count(),17);
      const shopImages=modal.locator('.out-poster img');
      assert.equal(await shopImages.count(),5);
      for(const img of await shopImages.all())await img.evaluate(async node=>{node.loading='eager';await node.decode()});
      const posterSamples=await modal.locator('.out-poster img').evaluateAll(nodes=>nodes.map(node=>node.currentSrc));
      for(const src of posterSamples){
        const full=src.replace('-small.webp','.webp');
        await page.evaluate(async url=>{const img=new Image();img.src=url;await img.decode()},full);
      }
      if(out)await modal.screenshot({path:path.join(out,'shop-'+theme+'.png')});
      await modal.getByRole('button',{name:'Закрыть',exact:true}).click();
      await page.locator('#outpost .field-guide').click();
      const guide=page.locator('#sindikasha');
      for(const [i,draws] of [92,45].entries()){
        if(i)await guide.locator('.sg-skins button').nth(i).click();
        await guide.locator('.sg-art[data-draws="'+draws+'"]').waitFor();
        if(out)await guide.screenshot({path:path.join(out,'mascot-'+theme+'-'+i+'.png')});
      }
    }
    if(width===320&&theme==='dark'&&!process.env.AUDIT_LAYOUT_ONLY){
      await page.goto(fixture('profile'));
      for(const id of process.env.AUDIT_STATIC==='sample'?ids.slice(0,2):ids){
        await page.evaluate(id=>{
          window.FrameReveal.preview(id,id,'Проверка статичного финала');
        },id);
        const frame=page.locator('#frameReveal[data-film="'+id+'"]');
        await frame.locator('.fr-close').waitFor();
        assert.equal(await frame.locator('.fr-use').count(),0);
        await page.waitForFunction(()=>{
          const canvas=document.querySelector('#frameReveal canvas');
          return canvas?.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data[3]>0;
        },null,{timeout:3000});
        staticFinals++;
        if(out)await frame.screenshot({path:path.join(out,'final-'+id+'.png')});
        await frame.locator('.fr-close').click();
        await frame.waitFor({state:'detached'});
      }
    }
    if(width===390&&theme==='dark'&&out){
      await page.goto(fixture('profile'));await shot(page,'profile-dark');
      await page.goto(fixture('roster'));await shot(page,'roster-dark');
      await page.goto(fixture('chat'));await page.evaluate(()=>{
        const box=document.createElement('div');
        box.className='rank-event-card';box.innerHTML='<strong class="rank-event-player">Александра Северного рубежа</strong><span class="rank-event-from">Р3</span><span class="rank-event-to">Р4</span>';
        document.getElementById('log').prepend(box);
        const face=document.createElement('div');face.className='ava f-silver';face.textContent='А';
        RankCard(box,{id:'audit-rank',promoted:true,face});
      });
      await shot(page,'rank-dark');
      await page.evaluate(()=>openFixtureDm('УчебныйСобеседникСДлиннымИменем'));
      await page.locator('#dm .dm-peer-avatar').evaluate(node=>node.classList.add('f-neon'));
      await shot(page,'dm-dark');
    }
    assert.equal(movies.length,0);
    assert.equal(external.length,0);
    await context.close();
  }
  const summary={engine:engine.name(),rendered,staticFinals,findings,metrics};
  if(out)fs.writeFileSync(path.join(out,'findings.json'),JSON.stringify(summary,null,2));
  console.log(JSON.stringify({engine:summary.engine,rendered,staticFinals,findings:findings.slice(0,10),findingCount:findings.length}));
  if(findings.length)process.exitCode=1;
 }finally{if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));fs.rmSync(dest,{recursive:true,force:true})}
})().catch(error=>{console.error(error);process.exitCode=1});
