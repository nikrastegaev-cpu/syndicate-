import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const sql=file=>readFileSync(new URL('../db/'+file,import.meta.url),'utf8');
const apply='pending/mascot_rewards_apply.sql',rollback='pending/mascot_rewards_rollback.sql';
const white='mascot_white', alice='test-mascot-account-alice', bob='test-mascot-account-bob';
const db=await PGlite.create();
async function rpc(code,action='load',item='',day=''){
 const result=await db.query('select public.syndicate_rewards($1,$2,$3,$4) as data',[code,action,item,day]);
 return result.rows[0].data;
}
try{
 await db.exec(`
  create role anon; create role authenticated;
  create table public.invites(code text primary key,nick text not null);
  alter table public.invites enable row level security;
  revoke all on public.invites from public,anon,authenticated;
  insert into public.invites values ('${alice}','Alice'),('${bob}','Bob'),('pending-ticket','__pending__Bob');
 `);
 await db.exec(sql('syndicate_rewards.sql'));
 await db.exec(sql('pending/mascot_rewards_baseline.sql'));
 await db.exec(sql(apply));
 await db.exec(sql(rollback)); // a before-sale rollback must restore the exact baseline
 await db.exec(sql(apply));
 await db.exec(`
  insert into syndicate_rewards.wallet (player,balance,skin) values
  ('${alice}',200,'aurora'),('${bob}',50,'northern');
 `);
 const {rows:[meta]}=await db.query(`
  select bool_and(relrowsecurity) as rls
  from pg_class where oid in ('syndicate_rewards.wallet'::regclass,'syndicate_rewards.ledger'::regclass)
 `);
 assert.equal(meta.rls,true);
 for(const role of ['anon','authenticated']){
  await db.exec('set role '+role);
  await assert.rejects(db.query('select * from syndicate_rewards.wallet'),/permission denied/);
  await assert.rejects(db.query('update syndicate_rewards.ledger set amount=0'),/permission denied/);
  await assert.rejects(rpc('Bob','buy',white),/invite/);
  await assert.rejects(rpc('pending-ticket','load'),/invite/);
  await db.exec('reset role');
 }
 await db.exec('set role anon');
 const start=await rpc(alice),other=await rpc(bob);
 assert.equal(start.mascot,null);assert.equal(start.prices[white],120);
 await assert.rejects(rpc(bob,'equip',white,other.day),/not_owned/);
 await assert.rejects(rpc(bob,'buy',white,other.day),/low_balance/);
 await assert.rejects(rpc(alice,'buy',white,'2000-01-01'),/new_day/);
 const attempts=await Promise.allSettled([rpc(alice,'buy',white,start.day),rpc(alice,'buy',white,start.day)]);
 const bought=attempts.find(result=>result.status==='fulfilled')?.value;
 assert.equal(attempts.filter(result=>result.status==='fulfilled').length,1);
 assert.match(attempts.find(result=>result.status==='rejected').reason.message,/already/);
 assert.equal(bought.balance,80);assert.equal(bought.delta,-120);assert.equal(bought.skin,'aurora');
 assert.equal(bought.mascot,white);assert.equal(bought.owned.filter(id=>id===white).length,1);
 assert.equal((await rpc(alice,'remove','mascot',start.day)).mascot,null);
 const equipped=await rpc(alice,'equip',white,start.day);
 assert.equal(equipped.balance,80);assert.equal(equipped.skin,'aurora');
 await db.exec('reset role; set role authenticated');
 const reopened=await rpc(alice);
 assert.equal(reopened.mascot,white);assert.equal(reopened.balance,80);
 assert.equal((await rpc(bob)).mascot,null);assert.equal((await rpc(bob)).skin,'northern');
 await db.exec('reset role');
 const {rows:[entry]}=await db.query("select count(*)::int as count,sum(amount)::int as total from syndicate_rewards.ledger where reason='buy' and period='mascot_white'");
 assert.deepEqual(entry,{count:1,total:-120});
 await assert.rejects(db.exec(sql(rollback)),/Mascot ownership exists/);
 await db.exec('rollback');
 assert.equal((await rpc(alice)).mascot,white);
 if(process.argv.includes('--browser'))await browserCheck();
 console.log('Mascot catalog, purchase, duplicate, isolation, wallpaper, equip, reload and rollback passed.');
}finally{await db.close()}

async function browserCheck(){
 const {chromium}=await import('playwright');
 const {buildFixture}=await import('./mobile-fixture.mjs');
 const {createServer}=await import('node:http');
 const {mkdtempSync,rmSync,createReadStream,statSync}=await import('node:fs');
 const {tmpdir}=await import('node:os');
 const {join,resolve,sep,extname}=await import('node:path');
 const dest=mkdtempSync(join(tmpdir(),'syndicate-mascot-'));
 const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2'};
 const server=createServer((request,response)=>{
  const pathname=new URL(request.url,'http://localhost').pathname;
  const file=resolve(dest,'.'+pathname);
  if(!file.startsWith(dest+sep)||!statSync(file,{throwIfNoEntry:false})?.isFile()){
   response.writeHead(404).end();return;
  }
  response.setHeader('content-type',types[extname(file)]||'application/octet-stream');
  createReadStream(file).pipe(response);
 });
 let browser;
 try{
  await db.exec("insert into public.invites values ('fixture','Browser'); insert into syndicate_rewards.wallet(player,balance,skin) values('fixture',200,'aurora'); set role anon");
  buildFixture(dest);
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const origin='http://127.0.0.1:'+server.address().port;
  browser=await chromium.launch();
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.exposeFunction('fixtureRewardsRpc',async ({p_code,p_action,p_value,p_day})=>{
   assert.equal(p_code,'fixture');
   try{return {data:await rpc(p_code,p_action,p_value,p_day)}}
   catch(error){return {error:{message:error.message}}}
  });
  const modal=page.locator('.out-modal'),guide=page.locator('#sindikasha');
  const shop=()=>page.locator('#outpost .field-routes').getByRole('button',{name:'Магазин'}).click();
  const mascotButton=label=>modal.getByRole('button',{name:'Бело-синий облик · '+label,exact:true});
  const openGuide=()=>page.locator('#outpost .field-guide').click();
  await page.goto(origin+'/fixture.html?page=home');
  await shop();
  await modal.getByRole('button',{name:'Облики Синдикаши',exact:true}).click();
  await mascotButton('120 ✦').click();
  await modal.getByRole('button',{name:'Купить «Бело-синий облик» за 120 ✦',exact:true}).click();
  await mascotButton('Выбрать NULL').waitFor();
  assert.equal((await rpc('fixture')).balance,80);
  assert.equal(await page.locator('#log').getAttribute('data-outpost'),'aurora');
  await page.reload();
  await openGuide();
  await guide.locator('button[aria-pressed=true]').getByText('Бело-синий',{exact:true}).waitFor();
  assert.equal(await guide.getAttribute('data-skin'),'white');
  await guide.getByRole('button',{name:'Закрыть',exact:true}).click();
  await shop();await mascotButton('Выбрать NULL').click();
  await mascotButton('Выбрать').waitFor();
  assert.equal((await rpc('fixture')).mascot,null);
  await mascotButton('Выбрать').click();await mascotButton('Выбрать NULL').waitFor();
  const inventory=await rpc('fixture');
  assert.equal(inventory.mascot,white);assert.equal(inventory.balance,80);assert.equal(inventory.skin,'aurora');
  console.log('Mobile shop purchase, reload, equip NULL and re-equip against migrated PostgreSQL passed.');
 }finally{
  await db.exec('reset role');
  await browser?.close();
  if(server.listening)await new Promise(resolve=>server.close(resolve));
  rmSync(dest,{recursive:true,force:true});
 }
}
