import {readFileSync} from 'node:fs';

// Keep the shell and the browser fixture aligned with the runtime film registry.
export function ceremonyAssets(){
  const runtime=readFileSync('frame-reveal.js','utf8');
  const css=readFileSync('frames-v6.css','utf8');
  const frameArts=new Map([...css.matchAll(/\.f-([\w-]+):not\(#_\)\{--art:url\("([^"]+)"\)/g)]
    .map(([,id,art])=>[id,art]));
  return [...runtime.matchAll(/^\s+(\w+):filmAsset\('([\w-]+)'/gm)].map(([,id,stem])=>{
    const art=frameArts.get(id);
    if(!art)throw Error('Missing ceremony frame artwork for '+id);
    const path='assets/ceremony/'+stem;
    return {id,art,poster:path+'-final.webp',mp4:path+'.mp4',webm:path+'.webm'};
  });
}
