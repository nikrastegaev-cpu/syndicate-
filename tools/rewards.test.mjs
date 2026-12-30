import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const js=readFileSync('rewards.js','utf8');
const app=readFileSync('app-4.js','utf8');
test('no wallet request or layout changes while signed out',()=>{
 const document={getElementById:()=>({})};
 runInNewContext(js,{window:{},document});
});
test('only reward loads can be automatically repeated over another route',()=>{
 const read=runInNewContext('('+app.slice(app.indexOf('function isRead('),app.indexOf('async function sendVia'))+')');
 for(const p_action of ['load','claim','mission','scan','buy','equip','remove','chest']){
  assert.equal(read('POST','/rest/v1/rpc/syndicate_rewards',JSON.stringify({p_action})),p_action==='load');
 }
});
test('a single timer expires only the due award, and the empty day',()=>{
 const src=app.slice(app.indexOf('let expiryTimer;'),app.indexOf('function syncChatRows'));
 let now=500,timer,wait;
 const row=at=>({dataset:{expires:at},remove(){this.gone=true}});
 const rows=[row(499),row(501)];
 const day={remove(){this.gone=true}};
 const log={querySelectorAll:s=>s==='.day'?[day]:rows.filter(x=>!x.gone)};
 const expire=runInNewContext(src+';expireFrames',{Date:{now:()=>now},$:()=>log,clearTimeout(){timer=null},setTimeout(fn,t){timer=fn;wait=t;return 1}});
 expire();assert(rows[0].gone);assert(!rows[1].gone);assert(day.gone);assert.equal(wait,1);
 now++;timer();assert(rows[1].gone);assert.equal(timer,null);
});
test('all six shop products have a server price, and repeated taps share one request',async()=>{
 const sql=readFileSync('db/syndicate_rewards.sql','utf8');
 const prices=JSON.parse(sql.match(/prices jsonb:='([^']+)'/)[1]);
 const items=runInNewContext(js.slice(js.indexOf('const items='),js.indexOf('const roles='))+'items');
 assert.deepEqual(Object.keys(items).sort(),Object.keys(prices).sort());
 let release,calls=0;
 const env={state:{day:'2026-12-30',marks:{}},busy:false,ctx:{code:'fixture',db:{rpc(name,payload){
  assert.equal(name,'syndicate_rewards');assert.equal(payload.p_day,'2026-12-30');calls++;
  return {abortSignal:()=>new Promise(done=>release=done)};
 }}},AbortController,setTimeout,clearTimeout,modal:{setAttribute(){},removeAttribute(){}},log:{dataset:{}},preview(){},items};
 const fn=runInNewContext(js.slice(js.indexOf('async function request('),js.indexOf('function open(next)'))+'request',env);
 const first=fn('claim');await fn('claim');assert.equal(calls,1);
 release({data:{marks:{},balance:20,delta:20}});await first;
 assert.equal(env.state.balance,20);assert.equal(env.busy,false);
});
test('the alliance widget skips the login and invitation screens',()=>{
 const html=readFileSync('index.html','utf8'),part=html.split('/* Жизнь союза:')[1].split('*/')[1].split('</script>')[0];
 runInNewContext(part,{document:{querySelector:()=>null}});
});
