const origin='https://nikrastegaev-cpu.github.io';
const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(status,error)=>Response.json({error},{status,headers});
const guide='You are Sindikasha. Be warm, curious and independent. Recommend one useful next step and explain why. Respect the player’s decision. Reply naturally and briefly in the user’s language, in plain text without Markdown. Use a short concrete instruction; in Russian prefer a natural imperative like «Открой». Use localized names of menus; for Russian say «Союз → События», for English say Alliance → Events. Do not mix languages. Only explain Syndicate. The Events section opens expeditions. Profile shows frames and achievements. The shop uses Sparks. You have no account access. Never ask for secrets, invent account details, promise rewards or claim to take actions. No links.';
export async function handle(req,config,send=fetch){
 if(req.headers.get('origin')!==origin)return reply(403,'origin');
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||req.headers.get('content-type')?.split(';')[0]!=='application/json')return reply(400,'invalid');
 const length=Number(req.headers.get('content-length'));
 if(length>2048)return reply(413,'size');
 let data;
 try{
  const reader=req.body.getReader(),decoder=new TextDecoder();
  let raw='',size=0;
  while(true){
   const {value,done}=await reader.read();
   if(done)break;
   if((size+=value.length)>2048){await reader.cancel();return reply(413,'size')}
   raw+=decoder.decode(value,{stream:true});
  }
  data=JSON.parse(raw+decoder.decode());
 }catch{return reply(400,'invalid')}
 const {code,password,token,question}=data||{};
 const unlock=Object.hasOwn(data||{},'password');
 if(unlock&&(typeof code!=='string'||!/^[a-f0-9]{32}$/.test(code)||typeof password!=='string'||
   !password||new TextEncoder().encode(password).length>72||Object.keys(data).length!==2))return reply(400,'invalid');
 if(!unlock&&(typeof token!=='string'||!/^[a-f0-9]{64}$/.test(token)||typeof question!=='string'||!question.trim()||
    question.length>140||Object.keys(data).length!==2||/[a-f0-9]{32}|\d{6,}|https?:|@|password|парол|bearer|secret|token|ключ|токен/i.test(question)))return reply(400,'invalid');
 if(!config.token||!config.url||!config.key||!config.account||!/^[a-f0-9]{32}$/.test(config.account))return reply(503,'offline');
 try{
  const reserve=await send(config.url+'/rest/v1/rpc/'+(unlock?'unlock_sindikasha':'reserve_sindikasha'),{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(3000),
   headers:{apikey:config.key,Authorization:'Bearer '+config.key,'Content-Type':'application/json'},
   body:JSON.stringify(unlock?{p_code:code,p_password:password}:{p_token:token})
  });
  if(!reserve.ok)return reply(503,'offline');
  const result=await reserve.json();
  if(result==='denied')return reply(403,'denied');
  if(result==='burst'||result==='limit')return reply(429,result);
  if(unlock)return typeof result==='string'&&/^[a-f0-9]{64}$/.test(result)
    ?Response.json({token:result},{headers}):reply(503,'offline');
  if(result!=='ok')return reply(503,'offline');
  const response=await send('https://api.cloudflare.com/client/v4/accounts/'+config.account+'/ai/run/@cf/openai/gpt-oss-20b',{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(12000),
   headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},
   body:JSON.stringify({messages:[{role:'system',content:guide},{role:'user',content:question}],max_tokens:512,temperature:0.3,stream:false})
  });
  if(response.status===429)return reply(429,'provider');
  if(!response.ok){console.warn('Sindikasha provider HTTP',response.status);return reply(502,'provider')}
  const payload=await response.json();
  if(payload.success!==true){console.warn('Sindikasha provider unsuccessful response');return reply(502,'provider')}
  const output=payload.result;
  const text=[output?.response,output?.choices?.[0]?.message?.content,
   output?.output?.find(m=>m.type==='message'&&m.role==='assistant')?.content?.find(c=>c.type==='output_text')?.text].find(value=>typeof value==='string'&&value.trim());
  if(!text||/<\|/.test(text)){
   const finish=output?.choices?.[0]?.finish_reason;
   console.warn('Sindikasha provider no valid answer',['stop','length','content_filter','tool_calls'].includes(finish)?finish:'unknown');return reply(502,'provider')
  }
  return Response.json({answer:text.trim().slice(0,740)},{headers});
 }catch(error){return reply(error.name==='TimeoutError'?504:503,'offline')}
}
