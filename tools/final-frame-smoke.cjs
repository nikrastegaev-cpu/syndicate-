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
  for(const [id,name,goal] of [['aurora','Северное сияние','50 отправленных изображений'],['tester','Лучшему тестировщику','Лучшему тестировщику'],['test','Божественная','Только для владельца']]){
   const modes=engine===chromium?[[390,'film'],[320,'unsupported']]:[[390,'skip'],[430,'reduced']];
   for(const [width,mode] of modes){
    const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,reducedMotion:mode==='reduced'?'reduce':'no-preference'});
    const movies=[];
    await context.route('**/*',route=>{
     const url=route.request().url();if(!url.startsWith(origin+'/'))return route.abort();
     if(/\.(mp4|webm)$/.test(url))movies.push(url);
     return route.continue();
    });
    const page=await context.newPage();page.setDefaultTimeout(8500);
    if(['skip','unsupported'].includes(mode))await page.addInitScript(mode=>{
     HTMLMediaElement.prototype.canPlayType=()=>mode==='unsupported'?'':'probably';
     HTMLMediaElement.prototype.play=()=>new Promise(()=>{});
    },mode);
    const user=id==='test'?'&user=25121335':'';
    await page.goto(origin+'/fixture.html?page=profile&portrait&theme='+(width===320?'light':width===390?'dark':'game')+user);
    assert.equal(movies.length,0);
    const images=await page.evaluate(async({id,art})=>{
     const avatar=document.getElementById('ava');avatar.className='f-'+id;
     const photo=new Image();photo.src='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><rect width="100" height="100" fill="#17354c"/><path d="M8 100V85q13-24 42-24t42 24v15" fill="#a1c5d6"/><path d="M25 53V32q0-16 25-16t25 16v21L63 72H37Z" fill="#c1d4db"/><path d="M23 44h54L68 58H32z" fill="#286880"/></svg>');
     await photo.decode();avatar.replaceChildren(photo);
     const chat=document.querySelector('#log .ava');chat.classList.add('f-'+id);
     const card=document.createElement('article');card.className='frame-item';
     const thumb=document.createElement('button');thumb.className='fr f-'+id;
     card.append(thumb);document.getElementById('profileHome').append(card);
     const urls=[avatar,chat,thumb].map(node=>getComputedStyle(node,'::before').backgroundImage);
     const image=new Image();image.src=art;await image.decode();
     const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
     const g=canvas.getContext('2d');g.drawImage(image,0,0);
     return {urls,alpha:g.getImageData(image.width>>1,image.height>>1,1,1).data[3]};
    },{id,art:ceremonyArt[id]});
    assert(images.urls.every(url=>url.includes(ceremonyArt[id])));
    assert.equal(images.alpha,0);
    const dialog=page.locator('#frameReveal[data-film='+id+']');
    await page.evaluate(([id,name,goal])=>{
     window.catalog=[[id,name,goal]];window.equips=[];
     window.bridge={use:async id=>equips.push(id)};
     FrameReveal.sync('final-fixture',[],catalog,bridge);
    },[id,name,goal]);
    assert.equal(await dialog.count(),0);
    await page.evaluate(id=>{
     FrameReveal.sync('final-fixture',[id],catalog,bridge);
     FrameReveal.sync('final-fixture',[id],catalog,bridge);
    },id);
    await dialog.waitFor();
    if(mode==='film'){
     await dialog.locator('.fr-film.is-playing').waitFor();
     for(const [i,sec] of [.55,1.43,2.28].entries()){
      await page.waitForFunction(sec=>document.querySelector('.fr-film')?.currentTime>=sec,sec);
      if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+id+'-scene-'+i+'.png'});
     }
    }else if(mode==='skip'){const skip=dialog.locator('.fr-skip');assert(await skip.isVisible());await skip.evaluate(button=>button.click());}
    const use=dialog.locator('.fr-use');await use.waitFor();
    await page.waitForFunction(()=>{
     const c=document.querySelector('#frameReveal canvas');
     return c?.getContext('2d').getImageData(c.width>>1,c.height>>1,1,1).data[3]>0;
    });
    if(mode==='film'){
     assert.equal(new Set(movies).size,1);
     if(process.env.SHOT_DIR)await page.screenshot({path:process.env.SHOT_DIR+'/'+id+'-scene-final.png'});
    }
    if(['reduced','unsupported'].includes(mode))assert.equal(movies.length,0);
    await use.click();await dialog.waitFor({state:'detached'});
    assert.deepEqual(await page.evaluate(()=>equips),[id]);
    console.log(engine.name(),width,id,mode,'art surfaces, lazy movie and one equip passed');
    await context.close();
   }
  }
 }finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));fs.rmSync(dest,{recursive:true,force:true})}
})().catch(e=>{console.error(e);process.exitCode=1});
