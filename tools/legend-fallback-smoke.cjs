/* Targeted mobile WebKit check. The fixture has no production services. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {webkit}=require('playwright');

(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'legend-fallback-'));
 (await import('./mobile-fixture.mjs')).buildFixture(dir);
 const media={'.mp4':'video/mp4','.webm':'video/webm'};
 const types={...media,'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp'};
 const server=http.createServer((req,res)=>{
  const filename=path.resolve(dir,'.'+new URL(req.url,'http://localhost').pathname);
  if(!filename.startsWith(dir+path.sep)||!fs.existsSync(filename)||!fs.statSync(filename).isFile()){
   res.writeHead(404).end();return;
  }
  const ext=path.extname(filename);
  if(types[ext])res.setHeader('Content-Type',types[ext]);
  const size=fs.statSync(filename).size;
  const range=/^bytes=(\d+)-(\d*)$/.exec(req.headers.range||'');
  if(media[ext]&&range){
   const start=Number(range[1]),end=range[2]?Math.min(Number(range[2]),size-1):size-1;
   if(start>=size){res.writeHead(416,{'Content-Range':'bytes */'+size}).end();return}
   res.writeHead(206,{'Accept-Ranges':'bytes','Content-Range':'bytes '+start+'-'+end+'/'+size,'Content-Length':end-start+1});
   fs.createReadStream(filename,{start,end}).pipe(res);return;
  }
  res.setHeader('Content-Length',size);
  fs.createReadStream(filename).pipe(res);
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 let browser;
 try{
  browser=await webkit.launch({proxy:{server:'http://127.0.0.1:1',bypass:'127.0.0.1'}});
  for(const mode of ['diagnostic','unsupported','startup-stalled','playing-stalled','skip','reduced']){
   const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:mode==='reduced'?'reduce':'no-preference'});
   const movieRequests=[];
   await context.route('**/*',route=>{
    const url=route.request().url();
    if(!url.startsWith(origin+'/'))return route.abort();
    if(/legend-forged\.(?:mp4|webm)$/.test(url))movieRequests.push(url);
    return route.continue();
   });
   const page=await context.newPage();
   await page.addInitScript(mode=>{
    window.testPlayback=[];
    if(mode==='diagnostic'){
     for(const event of ['playing','waiting','stalled','ended','error','timeupdate']){
      document.addEventListener(event,({target})=>{
       if(target instanceof HTMLVideoElement&&target.classList.contains('fr-film'))window.testPlayback.push([event,target.currentTime,target.readyState]);
      },true);
     }
     return;
    }
    HTMLMediaElement.prototype.canPlayType=function(){return mode==='unsupported'?'':'probably'};
    HTMLMediaElement.prototype.play=function(){
     window.testPlayback.push(['play']);
     if(mode==='playing-stalled')queueMicrotask(()=>this.dispatchEvent(new Event('playing')));
     return new Promise(()=>{});
    };
   },mode);
   await page.goto(origin+'/fixture.html?page=profile&portrait=1&theme=game');
   await page.evaluate(mode=>{
    window.testEquipped=[];
    const catalog=[['legend','Легенда союза','500 сообщений в общем чате']];
    const bridge={use:async id=>{window.testEquipped.push(id)}};
    FrameReveal.sync(mode,[],catalog,bridge);
    FrameReveal.sync(mode,['legend'],catalog,bridge);
    FrameReveal.sync(mode,['legend'],catalog,bridge);
   },mode);
   const dialog=page.locator('#frameReveal[data-legend="forged"]');
   await dialog.waitFor({timeout:3500});
   if(mode==='skip')await dialog.locator('.fr-skip').click({timeout:750});
   const use=dialog.locator('.fr-use');
   await use.waitFor({state:'visible',timeout:6500});
   const events=await page.evaluate(()=>window.testPlayback);
   if(mode==='diagnostic'){
    const highest=Math.max(0,...events.map(event=>event[1]||0));
    const missed=[.67,1.8,2.92,4.1].find(time=>time>highest);
    console.log(JSON.stringify({mode,highest,firstMissingFrame:missed??null,events:[...new Set(events.map(event=>event[0]))]}));
   }else{
    assert.equal(await dialog.locator('video,.fr-world').count(),0,mode+' must show a static final');
    await page.waitForFunction(()=>{
     const canvas=document.querySelector('#frameReveal canvas');
     return canvas?.getContext('2d').getImageData(canvas.width>>1,canvas.height>>1,1,1).data[3]>0;
    },null,{polling:100,timeout:1500});
    if(mode==='unsupported'||mode==='reduced'){
     assert.equal(movieRequests.length,0,mode+' must not request video');
     assert.equal(events.length,0,mode+' must not call play');
    }else assert.equal(events.length,1,mode+' opens one playback attempt');
   }
   await use.click();
   await dialog.waitFor({state:'detached',timeout:3000});
   assert.deepEqual(await page.evaluate(()=>window.testEquipped),['legend']);
   console.log(mode+': one equip call');
   await context.close();
  }
 }finally{
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
  fs.rmSync(dir,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});
