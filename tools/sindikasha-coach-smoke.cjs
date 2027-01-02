/* Run with Playwright Chromium. The app fixture and all requests stay on loopback. */
const assert=require('node:assert/strict');
const {mkdtempSync,readFileSync,rmSync}=require('node:fs');
const {createServer}=require('node:http');
const {tmpdir}=require('node:os');
const {join,extname,resolve,sep}=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const fixture=mkdtempSync(join(tmpdir(),'syndicate-coach-'));
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.woff2':'font/woff2'};
 const server=createServer((req,res)=>{
  try{
   const file=resolve(fixture,'.'+new URL(req.url,'http://localhost').pathname);
   if(!file.startsWith(fixture+sep))throw Error();
   res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');
   res.end(readFileSync(file));
  }catch{res.writeHead(404).end()}
 });
 let browser;
 try{
  const {buildFixture}=await import('./mobile-fixture.mjs');
  buildFixture(fixture);
  await new Promise(done=>server.listen(0,'127.0.0.1',done));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch({args:['--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=127.0.0.1']});
  const page=await browser.newPage({viewport:{width:393,height:646},isMobile:true});
  page.setDefaultTimeout(4500);
  await page.route('**/*',r=>r.request().url().startsWith(origin+'/')?r.continue():r.abort());
  await page.goto(origin+'/fixture.html?page=home&route=cycle&theme=dark');
  await page.evaluate(()=>{
   window.aiCalls=0;
   window.hubDb={functions:{invoke:async()=>{aiCalls++;return {error:{}}}}};
   window.dispatchEvent(new Event('syndicate:rewards-state'));
  });
  const coach=page.locator('#sg-coach');
  await coach.locator('button').nth(1).click();
  assert.equal(await coach.count(),0);
  await page.locator('nav [data-t=profile]').click();
  await page.locator('#profileHome .sg-launch').click();
  const dialog=page.locator('#sindikasha');
  const optIn=dialog.locator('.sg-history-tools input');
  assert.equal(await optIn.isChecked(),false);
  await optIn.check();
  await dialog.locator('.sg-unlock input').waitFor();
  await optIn.uncheck();
  await dialog.locator('.sg-unlock input').waitFor({state:'hidden'});
  assert.equal(await page.evaluate(()=>aiCalls),0);
  await dialog.locator('.sg-options summary').click();
  const tips=dialog.locator('.sg-options input');
  assert.equal(await tips.isChecked(),false);
  await tips.check();
  if(process.env.COACH_SCREENSHOT)await page.screenshot({path:process.env.COACH_SCREENSHOT});
  await dialog.locator('.sg-close').click();
  await page.locator('nav [data-t=home]').click();
  const activate=async patch=>{
   await page.evaluate(patch=>{
    const state=JSON.parse(sessionStorage.getItem('fixture-expedition'));
    sessionStorage.setItem('fixture-expedition',JSON.stringify({...state,...patch}));
    for(const key of Object.keys(localStorage).filter(key=>key.endsWith(':coach'))){
     const value=JSON.parse(localStorage.getItem(key));
     localStorage.setItem(key,JSON.stringify({...value,time:Date.now()-3600000}));
    }
   },patch);
   await page.goto(origin+'/fixture.html?page=home&route=cycle&theme=dark');
   await page.evaluate(()=>{window.aiCalls=0;window.hubDb={functions:{invoke:async()=>{aiCalls++}}}});
  };
  await activate({claimed:true,role:''});
  await page.locator('#sg-coach[data-signal=squad] button').first().click();
  await page.locator('.expedition').waitFor();
  await page.locator('.out-modal').getByRole('button',{name:'Закрыть',exact:true}).click();
  await activate({claimed:true,role:'medic',found:3});
  await page.locator('#sg-coach[data-signal=reward]').waitFor();
  assert.equal(await page.evaluate(()=>aiCalls),0);
  console.log('393×646: consent, coach disable/restore, squad action and reward hint passed');
 }finally{
  await browser?.close();
  await new Promise(done=>server.close(done));
  rmSync(fixture,{recursive:true,force:true});
 }
})().catch(error=>{console.error(error);process.exitCode=1});
