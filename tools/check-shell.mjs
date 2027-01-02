// Run from the repository root with Node 20+.
import {createHash} from "node:crypto";
import {readFileSync, statSync, writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
import {ceremonyAssets} from './ceremony-assets.mjs';
const read=file=>readFileSync(file,'utf8');
const html=read('index.html');
const assets=new Set(['./index.html']);
for(const [,url] of html.matchAll(/(?:src|href)="([\w./-]+\.(?:css|js)(?:\?[^"]*)?)"/g)){
  assets.add('./'+url.replace(/^\.\//,''));
}
const hash=createHash("sha256");
for(const url of assets){
  const file=url.split('?')[0], source=read(file);
  assert(source.length,file);
  hash.update(file).update(source.replaceAll("\r\n","\n"));
  if(file.endsWith('.js'))new Script(source,{filename:file});
}
for(const [,attrs,source] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/gi)){
  if(!/\bsrc=|\btype=/.test(attrs))new Script(source,{filename:'index.html'});
}
const manifest=html.match(/rel="manifest" href="([^"]+)"/)[1];
const icons=JSON.parse(read(manifest.split('?')[0])).icons.map(icon=>'./'+icon.src);
// Only stills are installed. Films are streamed by the browser on demand.
const ceremonyStills=ceremonyAssets().flatMap(({art,poster,mp4,webm})=>{
  for(const url of [art,poster,mp4,webm])assert(statSync(url).size>0,url);
  return ['./'+art,'./'+poster];
});
assert(ceremonyStills.length>=4,'Missing runtime ceremony registry');
const optional=['./outpost.webp?v=1','./'+manifest,'./flag.png',...icons,'./'+html.match(/href="(syndicate-splash\.jpg[^"]*)"/)[1],'./fonts/Rubik-Variable.woff2',...ceremonyStills];
const original=read('sw.js');
const block='const APP='+JSON.stringify([...assets],null,2)+';\nconst OPTIONAL='+JSON.stringify(optional,null,2)+';';
const updated=original.replace(/shell-digest: [a-f0-9]+/, 'shell-digest: '+hash.digest('hex').slice(0,16)).replace(/const APP=\[[\s\S]*?const OPTIONAL=\[[\s\S]*?\];/,block);
assert(updated.includes(block),'Missing APP/OPTIONAL block');
new Script(updated);
if(process.argv.includes('--sync')){
  if(updated!==original)writeFileSync('sw.js',updated.replace(/syndicate-shell-v(\d+)/,(_,v)=>'syndicate-shell-v'+(Number(v)+1)));
}else assert(original===updated,'Run node tools/check-shell.mjs --sync');
console.log(assets.size+' required assets, '+optional.length+' optional assets. Syntax OK.');
