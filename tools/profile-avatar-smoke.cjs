/* Regression: a framed initial and photo use the same centered portrait box, without a second border. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),http=require('node:http');
const {chromium,webkit}=require('playwright');
(async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'avatar-geometry-'));
 const {buildFixture}=await import('./mobile-fixture.mjs');buildFixture(dir);
 const mime={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
 const server=http.createServer((req,res)=>{const file=path.resolve(dir,'.'+new URL(req.url,'http://127.0.0.1').pathname);if(!file.startsWith(dir+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}res.setHeader('content-type',mime[path.extname(file)]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 let browser;
 try {
  const engine=process.env.MOBILE_ENGINE==='webkit'?webkit:chromium;
  browser=await engine.launch({headless:true,...(process.env.CHROMIUM_PATH&&engine===chromium?{executablePath:process.env.CHROMIUM_PATH}:{}),...(engine===chromium?{args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']}: {})});
  const context=await browser.newContext({viewport:{width:393,height:646},isMobile:true,hasTouch:true,reducedMotion:'reduce'}),origin='http://127.0.0.1:'+server.address().port;
  await context.route('**/*',r=>r.request().url().startsWith(origin+'/')||r.request().url().startsWith('data:')?r.continue():r.abort());
  const page=await context.newPage();await page.goto(origin+'/fixture.html?page=profile&portrait=1&theme=dark');
  for(const [w,h] of [[320,568],[393,646],[430,932]]) {
    await page.setViewportSize({width:w,height:h});
    const rows=await page.locator('#ava').evaluate(ava=>{
      const ids=['spark','silver','neon','zombie','frost','gold','royal','prism','moon','storm','undead','tester','legend','aurora','titan','test'],initial=ava.querySelector('i'),out=[];
      const photo=document.createElement('img');photo.alt='Fixture';
      const metric=(node,outer)=>{const b=node.getBoundingClientRect(),s=getComputedStyle(node);return {dx:b.x+b.width/2-outer.x-outer.width/2,dy:b.y+b.height/2-outer.y-outer.height/2,w:b.width,h:b.height,border:s.borderWidth,shadow:s.boxShadow};};
      for(const id of ids){ava.className='f-'+id;const a=ava.getBoundingClientRect(),letter=metric(initial,a);initial.replaceWith(photo);const image=metric(photo,ava.getBoundingClientRect());photo.replaceWith(initial);out.push({id,letter,image,art:getComputedStyle(ava,'::before').backgroundImage.includes('.webp')});}
      return out;
    });
    for(const row of rows){const a=row.letter,b=row.image;assert(Math.abs(a.dx)<1&&Math.abs(a.dy)<1&&Math.abs(a.w-a.h)<1&&a.border==='0px'&&a.shadow==='none'&&Math.abs(a.w-b.w)<1&&Math.abs(a.h-b.h)<1&&Math.abs(a.dx-b.dx)<1&&Math.abs(a.dy-b.dy)<1&&row.art,JSON.stringify(row));}
    console.log(w+': '+rows.length+' framed initials match photo geometry');
  }
 } finally{await browser?.close();server.close();fs.rmSync(dir,{recursive:true,force:true})}
})().catch(e=>{console.error(e.message);process.exitCode=1});
