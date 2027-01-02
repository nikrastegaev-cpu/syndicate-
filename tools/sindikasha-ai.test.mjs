import test from 'node:test';
import assert from 'node:assert/strict';
import {handle} from '../supabase/functions/sindikasha-ai/handler.mjs';
const origin='https://nikrastegaev-cpu.github.io';
const request=(body,source=origin)=>new Request('https://example.invalid',{method:'POST',headers:{origin:source,'Content-Type':'application/json'},body:JSON.stringify(body)});
const body={token:'a'.repeat(64),question:'Как получить рамку?'};
const config={account:'b'.repeat(32),token:'mock',url:'https://db.invalid',key:'mock'};
test('only validated and reserved questions reach the model',async()=>{
 let calls=0;
 const deny=async()=>{calls++;return Response.json('denied')};
 for(const bad of [{...body,token:'25121335'},{...body,question:' '},{...body,question:body.token},{...body,history:[]}]){
  assert.equal((await handle(request(bad),config,deny)).status,400);
 }
 assert.equal((await handle(request(body,'https://example.org'),config,deny)).status,403);
 assert.equal(calls,0);
 assert.equal((await handle(request(body),config,deny)).status,403);
 assert.equal(calls,1);
});
test('one provider attempt, no credentials or history in model input',async()=>{
 for(const [result,status] of [[{response:'Ответ'},200],[{choices:[{message:{content:'Ответ'},finish_reason:'stop'}]},200],[{choices:[{message:{content:''},finish_reason:'length'}]},502],[{output:[{type:'message',role:'assistant',content:[{type:'output_text',text:'Ответ'}]}]},200],[{},502],[429,429],['timeout',504]]){
  let calls=0;
  const response=await handle(request(body),config,async(url,options)=>{
   if(url.startsWith(config.url))return Response.json('ok');
   calls++;
   assert(!options.body.includes(body.token));
   assert.equal(JSON.parse(options.body).messages[1].content,body.question);
   assert.equal(JSON.parse(options.body).max_tokens,512,'bounded headroom for reasoning and final answer');
   if(result===429)return new Response(null,{status:429});
   if(result==='timeout')throw new DOMException('timeout','TimeoutError');
   return Response.json({success:true,result});
  });
  assert.equal(response.status,status);assert.equal(calls,1);
  if(status===200)assert.equal((await response.json()).answer,'Ответ');
 }
});

test('unlock routes password only to the server RPC and rejects leaked code alone',async()=>{
 const code='b'.repeat(32),password='synthetic-password',token='c'.repeat(64);
 let calls=0;
 const backend=async(url,options)=>{
  calls++;assert.equal(url,config.url+'/rest/v1/rpc/unlock_sindikasha');
  assert.deepEqual(JSON.parse(options.body),{p_code:code,p_password:password});
  return Response.json(token);
 };
 assert.equal((await handle(request({code,question:body.question}),config,backend)).status,400);
 assert.deepEqual(await (await handle(request({code,password}),config,backend)).json(),{token});
 assert.equal(calls,1);
});
