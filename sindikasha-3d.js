/* Original articulated 3D character. WebGL 1, no engine/assets/network. */
(()=>{
'use strict';
const mul=(a,b)=>{const o=new Float32Array(16);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const I=()=>new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const T=(x,y,z)=>{const m=I();m[12]=x;m[13]=y;m[14]=z;return m};
const S=(x,y,z)=>{const m=I();m[0]=x;m[5]=y;m[10]=z;return m};
const RX=a=>{const c=Math.cos(a),s=Math.sin(a),m=I();m[5]=m[10]=c;m[6]=s;m[9]=-s;return m};
const RY=a=>{const c=Math.cos(a),s=Math.sin(a),m=I();m[0]=m[10]=c;m[2]=-s;m[8]=s;return m};
const RZ=a=>{const c=Math.cos(a),s=Math.sin(a),m=I();m[0]=m[5]=c;m[1]=s;m[4]=-s;return m};
const chain=(...m)=>m.reduce(mul);
const unit=v=>{const n=Math.hypot(...v)||1;return v.map(x=>x/n)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const sub=(a,b)=>a.map((v,i)=>v-b[i]);const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function camera(aspect){
 const eye=[2.6,2.85,7.8],at=[0,1.52,0],z=unit(sub(eye,at)),x=unit(cross([0,1,0],z)),y=cross(z,x);
 const v=new Float32Array([x[0],y[0],z[0],0,x[1],y[1],z[1],0,x[2],y[2],z[2],0,-dot(x,eye),-dot(y,eye),-dot(z,eye),1]);
 const f=1/Math.tan(.23),n=.1,far=40,p=new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0]);
 return mul(p,v);
}
const VERT=`
attribute vec3 p,n;
uniform mat4 m,vp;
uniform mat3 nm;
varying vec3 N,P,L,A;
void main(){
 vec4 w=m*vec4(p,1.);
 N=normalize(nm*n);P=w.xyz;L=p;A=n;
 gl_Position=vp*w;
}`;
const FRAG=`
precision mediump float;
uniform vec3 col,material;
uniform sampler2D grain;
varying vec3 N,P,L,A;

void main(){
 float metallic=material.x;
 if(metallic<0.){gl_FragColor=vec4(col,1.);return;}
 vec3 face=abs(A);
 vec2 uv=face.z>=max(face.x,face.y)?L.xy:face.x>face.y?L.zy:L.xz;
 vec3 sampleGrain=texture2D(grain,uv*1.35).rgb;
 vec3 normal=normalize(N);
 vec3 tangent=abs(normal.y)<.96?normalize(cross(vec3(0.,1.,0.),normal)):normalize(cross(vec3(0.,0.,1.),normal));
 vec3 bitangent=cross(normal,tangent);
 float relief=material.z;
 normal=normalize(normal+(tangent*(sampleGrain.r-.5)+bitangent*(sampleGrain.g-.5))*relief);
 float roughness=clamp(material.y+(sampleGrain.b-.5)*relief*.65,.21,.95);

 vec3 light=normalize(vec3(-.62,.87,1.));
 vec3 view=normalize(vec3(2.6,2.85,7.8)-P);
 vec3 halfway=normalize(light+view);
 float nv=max(dot(normal,view),.02),nl=max(dot(normal,light),0.);
 float nh=max(dot(normal,halfway),0.),vh=max(dot(view,halfway),0.);
 vec3 base=col*col*(1.+(sampleGrain.b-.5)*relief*.65);
 vec3 f0=mix(vec3(.04),base,metallic);
 float edge=1.-vh;
 vec3 fresnel=f0+(1.-f0)*edge*edge*edge*edge*edge;
 float a2=roughness*roughness;
 a2*=a2;
 float d=nh*nh*(a2-1.)+1.;
 float distribution=a2/max(3.14159*d*d,.006);
 float k=(roughness+1.)*(roughness+1.)*.125;
 float visibility=(nv/(nv*(1.-k)+k))*(nl/(nl*(1.-k)+k));
 vec3 diffuse=(1.-fresnel)*(1.-metallic)*base*.3183;
 vec3 lit=(diffuse+distribution*visibility*fresnel/max(4.*nv*nl,.08))*nl*vec3(2.55,2.32,2.12);

 // Analytic studio environment: a broad ceiling bounce and two softboxes.
 vec3 reflected=reflect(-view,normal);
 float ceiling=normal.y*.5+.5;
 vec3 ambient=mix(vec3(.13,.17,.24),vec3(.46,.52,.60),ceiling);
 float spread=mix(19.,4.,roughness);
 float mainBox=pow(max(dot(reflected,normalize(vec3(-.58,.37,.76))),0.),spread);
 float edgeBox=pow(max(dot(reflected,normalize(vec3(.85,.21,-.45))),0.),spread*.6);
 float grazing=1.-nv;
 vec3 reflectance=f0+(max(vec3(1.-roughness),f0)-f0)*grazing*grazing*grazing*grazing*grazing;
 lit+=base*ambient*(1.-metallic)+reflectance*(ambient*.52+mainBox*vec3(.92,.95,1.)+edgeBox*vec3(.30,.63,1.));
 if(relief==0.){
  float band=smoothstep(.09,.18,L.y+L.x*.24)-smoothstep(.26,.49,L.y+L.x*.24);
  lit+=base*.52+band*vec3(.025,.040,.058)*(.28+.72*nv);
 }
 gl_FragColor=vec4(sqrt(clamp(lit,0.,1.)),1.);
}`;

const surfaceMaterials={
 navy:[.24,.54,.25],deep:[.10,.61,.23],steel:[.68,.39,.24],gold:[.66,.38,.19],
 light:[.78,.35,.12],black:[.14,.52,.14],ceramic:[0,.61,.13],porcelain:[0,.51,.10],
 alloy:[.69,.34,.19],seal:[0,.77,.12],screen:[0,.25,0],display:[0,.23,0]
};
function createSurfaceTexture(gl){
 const size=64,data=new Uint8Array(size*size*4),heights=new Float32Array(size*size);
 let seed=4139;
 for(let i=0;i<heights.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;
  heights[i]=seed/4294967296;
 }
 const height=(x,y)=>heights[(y&63)*size+(x&63)];
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const i=(y*size+x)*4;
  data[i]=128+86*(height(x-1,y)-height(x+1,y));
  data[i+1]=128+86*(height(x,y-1)-height(x,y+1));
  data[i+2]=Math.round(255*(height(x,y)*.65+height(x+1,y)*.2+height(x,y+1)*.15));
  data[i+3]=255;
 }
 const texture=gl.createTexture();
 gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,data);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.generateMipmap(gl.TEXTURE_2D);
 return texture;
}

// Every mesh consists of actual vertices and normals, animated in world-space.
function sphere(steps=20,rows=12,top=Math.PI){
 const a=[];const at=(i,j)=>{const t=top*j/rows,u=2*Math.PI*i/steps;return [Math.sin(t)*Math.cos(u),Math.cos(t),Math.sin(t)*Math.sin(u)]};
 for(let j=0;j<rows;j++)for(let i=0;i<steps;i++){
  const p=at(i,j),q=at(i+1,j),r=at(i+1,j+1),s=at(i,j+1);
  for(const v of [p,s,q,q,s,r])a.push(...v,...v);
 }return a;
}
function lathe(points,sides=12){
 const a=[];for(let j=0;j<points.length-1;j++){
  const [y0,r0]=points[j],[y1,r1]=points[j+1],dy=y1-y0,dr=r1-r0;
  const at=(i,y,r)=>{const t=i/sides*Math.PI*2;return [r*Math.cos(t),y,r*Math.sin(t)]};
  for(let i=0;i<sides;i++){
   const p=at(i,y0,r0),q=at(i+1,y0,r0),r=at(i+1,y1,r1),s=at(i,y1,r1);
   const norm=unit([Math.cos((i+.5)/sides*2*Math.PI)*dy,-dr,Math.sin((i+.5)/sides*2*Math.PI)*dy]);
   for(const v of [p,q,s,q,r,s])a.push(...v,...norm);
  }
 }return a;
}
function roundBox(grid=6,edge=.76){
 const out=[];
 for(let axis=0;axis<3;axis++)for(const side of [-1,1]){
  const at=(i,j)=>{const a=[0,0,0];a[axis]=side;a[(axis+1)%3]=i/grid*2-1;a[(axis+2)%3]=j/grid*2-1;
   const core=a.map(v=>Math.max(-edge,Math.min(edge,v))),n=unit(sub(a,core));return [core.map((v,k)=>v+n[k]*(1-edge)),n]};
  for(let i=0;i<grid;i++)for(let j=0;j<grid;j++)for(const [v,n] of [at(i,j),at(i+1,j),at(i,j+1),at(i+1,j),at(i+1,j+1),at(i,j+1)])out.push(...v,...n);
 }return out;
}
function torus(){
 const a=[],at=(i,j)=>{const u=i/24*Math.PI*2,v=j/8*Math.PI*2,c=Math.cos(u),s=Math.sin(u),r=1+.09*Math.cos(v);
 return [[r*c,.09*Math.sin(v),r*s],[Math.cos(v)*c,Math.sin(v),Math.cos(v)*s]]};
 for(let i=0;i<24;i++)for(let j=0;j<8;j++)for(const [p,n] of [at(i,j),at(i,j+1),at(i+1,j),at(i+1,j),at(i,j+1),at(i+1,j+1)])a.push(...p,...n);return a;
}
// Curved luminous strokes follow a short circular arc in the display plane.
function faceArc(){
 const mesh=[],at=(i,j)=>{
  const a=-Math.PI/2+(i/20-.5)*2.28,b=j*Math.PI/4;
  const normal=[Math.cos(a)*Math.cos(b),Math.sin(a)*Math.cos(b),Math.sin(b)];
  return [Math.cos(a)+normal[0]*.13,Math.sin(a)+normal[1]*.13,normal[2]*.13,...normal];
 };
 for(let i=0;i<20;i++)for(let j=0;j<8;j++)
  for(const v of [at(i,j),at(i+1,j),at(i,j+1),at(i+1,j),at(i+1,j+1),at(i,j+1)])mesh.push(...v);
 return mesh;
}
function screenLabel(){
 const font={N:['1001','1101','1011','1001','1001'],U:['1001','1001','1001','1001','0110'],L:['100','100','100','100','111']};
 const word='NULL',data=[],step=.047,total=word.split('').reduce((sum,c)=>sum+font[c][0].length+1,0)-1;
 let x=-total*step/2;
 for(const c of word){const glyph=font[c];for(let j=0;j<5;j++)for(let i=0;i<glyph[j].length;i++)if(glyph[j][i]==='1'){
  const l=x+i*step,r=l+step*.8,t=(2-j)*step,b=t-step*.8;
  for(const p of [[l,b,0],[r,b,0],[r,t,0],[l,b,0],[r,t,0],[l,t,0]])data.push(...p,0,0,1)
 }x+=(glyph[0].length+1)*step}
 return data;
}
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const palette={navy:'#292c31',deep:'#0c0e12',steel:'#3b4046',gold:'#797d85',light:'#cbd0d5',cloth:'#202229',skin:'#e6ab83',shade:'#b86e65',white:'#fdf2d9',eye:'#182637',cyan:'#f46a46',black:'#101723',screen:'#0a1720',signal:'#ff643b',warm:'#ffb16d',red:'#a53239'};
function start(host,onFallback,{skin}={}){
 const white=skin==='white';
 const canvas=document.createElement('canvas');canvas.className='sg-3d-canvas';canvas.setAttribute('aria-hidden','true');
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(!gl)return null;
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader')}return s};
 let program,surfaceTexture,shaders=[],meshes={};
 try{shaders=[shader(gl.VERTEX_SHADER,VERT),shader(gl.FRAGMENT_SHADER,FRAG)];program=gl.createProgram();for(const s of shaders)gl.attachShader(program,s);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');
  surfaceTexture=createSurfaceTexture(gl);
  for(const [name,data] of Object.entries({...(white?{shell:roundBox(12,.54),smile:faceArc()}:{}),orb:sphere(),label:screenLabel(),box:roundBox(),dome:sphere(20,10,Math.PI*.61),plate:lathe([[-1,0],[-1,.66],[-.78,.92],[.7,1],[1,.7],[1,0]],8),tube:lathe([[-1,0],[-1,.8],[-.78,1],[.78,1],[1,.8],[1,0]],12),disc:lathe([[-1,0],[-1,.94],[-.75,1],[.8,1],[1,.94],[1,0]],28),ring:torus(),gem:lathe([[-1,0],[-.28,.75],[.22,1],[.6,.65],[1,0]],4)})){
   const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);meshes[name]={buffer,count:data.length/6};
  }
 }catch(_){for(const m of Object.values(meshes))gl.deleteBuffer(m.buffer);for(const s of shaders)gl.deleteShader(s);if(program)gl.deleteProgram(program);if(surfaceTexture)gl.deleteTexture(surfaceTexture);return null}
 gl.useProgram(program);const p=gl.getAttribLocation(program,'p'),n=gl.getAttribLocation(program,'n'),m=gl.getUniformLocation(program,'m'),vp=gl.getUniformLocation(program,'vp'),nm=gl.getUniformLocation(program,'nm'),col=gl.getUniformLocation(program,'col'),material=gl.getUniformLocation(program,'material');
 gl.enable(gl.DEPTH_TEST);gl.enableVertexAttribArray(p);gl.enableVertexAttribArray(n);
 const colorCache={};for(const [k,v] of Object.entries(white?{...palette,ceramic:'#e6eff4',porcelain:'#f7fbff',alloy:'#91a9bb',seal:'#233e55',display:'#0749ac',ice:'#bdf9ff',blush:'#ffa6bd',azure:'#298aff'}:palette))colorCache[k]=rgb(v);
 const defaultSurface=[0,.49,.12],emissive=[-1,0,0];
 let active=true,raf=0,mode='welcome',phase=0,last=-100,angle=0,goalAngle=0,pose=0,prevMood=0,draws=0,w=0,h=0;
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 const normals=a=>{const cols=[[a[0],a[1],a[2]],[a[4],a[5],a[6]],[a[8],a[9],a[10]]];const x=cross(cols[1],cols[2]),y=cross(cols[2],cols[0]),z=cross(cols[0],cols[1]),d=dot(cols[0],x)||1;return new Float32Array([...x,...y,...z].map(v=>v/d))};
 let bound=null;
 function part(shape,parent,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0,shine=.15){
  const k=meshes[shape],a=chain(parent,T(x,y,z),RY(ry),RX(rx),RZ(rz),S(sx,sy,sz));
  if(bound!==k){gl.bindBuffer(gl.ARRAY_BUFFER,k.buffer);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(n,3,gl.FLOAT,false,24,12);bound=k}
  gl.uniformMatrix4fv(m,false,a);gl.uniformMatrix3fv(nm,false,normals(a));gl.uniform3fv(col,colorCache[color]);gl.uniform3fv(material,shine<0?emissive:surfaceMaterials[color]||defaultSurface);gl.drawArrays(gl.TRIANGLES,0,k.count);draws++;
 }
 function ceramicRobot(root,t,salute,help,proud,celebrate,welcome){
  const hull=(parent,x,y,z,sx,sy,sz,color='ceramic',shine=.36)=>
   part('shell',parent,x,y,z,sx,sy,sz,color,0,0,0,shine);
  for(const side of [-1,1]){
   const x=side*.265;
   part('orb',root,x,.51,0,.14,.24,.15,'seal');
   hull(root,x,.24,.09,.205,.16,.27);
   hull(root,x,.14,.08,.207,.062,.272,'alloy',.65);
  }
  hull(root,0,.94,0,.44,.40,.30);
  hull(root,0,.98,.30,.20,.11,.027,'alloy',.65);
  hull(root,0,.99,.327,.165,.073,.012,'seal');
  for(let i=0;i<3;i++)hull(root,-.09+i*.079,.99,.34,.021,.030,.008,i===0?'ice':'azure',-1);
  part('tube',root,0,1.42,0,.18,.12,.16,'seal');
  for(const side of [-1,1]){
   const lift=side===1?salute*1.42+welcome*.88+celebrate*.84:help*.72+celebrate*.89;
   const arm=chain(root,T(side*.48,1.22,0),RZ(side*(.15+lift)),RX(-.11-help*.20));
   part('orb',arm,0,0,0,.145,.145,.145,'seal');
   hull(arm,0,-.16,.01,.143,.18,.15);
   const wrist=chain(arm,T(0,-.34,0),RX(-.19-(side===1?salute*.78+welcome*.39:help*.55)));
   part('orb',wrist,0,0,0,.12,.12,.12,'alloy',0,0,0,.72);
   hull(wrist,0,-.17,.015,.135,.16,.14,'porcelain');
   part('orb',wrist,-side*.1,-.17,.10,.064,.085,.064,'ceramic');
  }
  const head=chain(root,T(0,1.99,0),RY(Math.sin(t*.85)*.07+help*.17),RZ(-help*.11+proud*.055));
  hull(head,0,0,-.09,.69,.53,.44,'ceramic');
  hull(head,0,0,.145,.682,.518,.232,'alloy',.66);
  hull(head,0,0,.19,.681,.516,.229,'porcelain');
  hull(head,0,.01,.397,.58,.426,.063,'seal',.56);
  hull(head,0,.012,.439,.554,.398,.045,'display',.24);
  for(const side of [-1,1]){
   const x=side*.19,blink=calm.matches?1:Math.min(1,.13+Math.abs(t%4.6-4.37)*10);
   part('orb',head,x,.09,.488,.058,.085*blink,.011,'ice',0,0,side*help*.12,-1);
   part('orb',head,side*.305,-.078,.485,.066,.029,.009,'blush',0,0,side*.12,-1);
   for(let i=0;i<3;i++)hull(head,side*.674,-.10+i*.06,.034,.008,.010,.077,'seal');
  }
  part('smile',head,0,-.036,.487,.145,.105+celebrate*.035,.055,'ice',0,0,0,-1);
  const antenna=chain(head,T(-.30,.49,-.085),RZ(.18+.05*Math.sin(t*1.5)));
  part('tube',antenna,0,.035,0,.081,.043,.081,'alloy',0,0,0,.70);
  part('tube',antenna,0,.17,0,.026,.126,.026,'alloy',0,0,0,.70);
  part('orb',antenna,0,.32,0,.084,.092,.084,'azure',0,0,0,.48);
 }
 let visible=typeof IntersectionObserver!=='function';
 function render(now){
  if(!active||!visible||document.hidden)return;
  if(!calm.matches&&now-last<32){raf=requestAnimationFrame(render);return}
  last=now;const t=calm.matches?0:now/1000;const age=calm.matches?10:(now-phase)/1000;
  const target=mode==='salute'?1:mode==='help'?2:mode==='proud'?3:mode==='celebrate'?4:mode==='welcome'?5:0;
  pose=calm.matches?target:pose+(target-pose)*.16;
  const blend=i=>Math.max(0,1-Math.abs(pose-i)),salute=blend(1),help=blend(2),proud=blend(3),celebrate=blend(4),welcome=blend(5);
  angle=calm.matches?goalAngle:angle+(goalAngle-angle)*.12;
  const rect=host.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,1.5);
  const W=Math.max(1,Math.floor(rect.width*d)),H=Math.max(1,Math.floor(rect.height*d));
  if(W!==w||H!==h){w=canvas.width=W;h=canvas.height=H;gl.viewport(0,0,w,h);gl.uniformMatrix4fv(vp,false,camera(w/h))}
  gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);bound=null;draws=0;
  const base=I(),bob=calm.matches?0:Math.sin(t*2.7)*.035+.08*celebrate*Math.abs(Math.sin(age*5));
  part('disc',base,0,.03,0,1.04,.065,1.04,'deep',0,0,0,.45);part('ring',base,0,.105,0,.9,.16,.9,white?'azure':'cyan',0,0,0,.65);
  part('disc',base,0,.11,0,.75,.045,.75,'navy',0,0,0,.35);
  const root=chain(T(0,.12+bob,0),RY(-.12+angle+(calm.matches?0:Math.sin(t*.8)*.07)),RZ(.02*help));
  if(white){
   ceramicRobot(root,t,salute,help,proud,celebrate,welcome);
  }else{
  for(const side of [-1,1]){
   const x=side*.29;
   part('tube',root,x,.42,0,.16,.36,.19,'deep');part('plate',root,x,.52,.06,.22,.21,.23,'navy');
   part('box',root,x,.16,.13,.255,.145,.32,'black',0,0,0,.5);part('box',root,x,.26,.12,.22,.14,.27,'navy',0,0,0,.5);
   part('box',root,x,.08,.14,.26,.032,.32,'steel',0,0,0,.35);part('box',root,x,.29,.34,.13,.045,.02,'deep');
   part('tube',root,x,.48,.21,.115,.045,.115,'steel',Math.PI/2,0,0,.6);part('tube',root,x,.48,.256,.052,.025,.052,'deep',Math.PI/2);
  }
  part('plate',root,0,.88,0,.49,.28,.31,'deep');part('tube',root,0,1.02,0,.47,.054,.32,'deep',0,0,0,.65);
  part('box',root,0,1.37,0,.51,.39,.34,'navy',0,0,0,.48);
  part('box',root,0,1.38,.315,.43,.305,.09,'deep',0,0,0,.6);part('box',root,0,1.38,.395,.36,.25,.032,'steel',0,0,0,.44);
  for(const side of [-1,1]){part('box',root,side*.44,1.39,.12,.05,.22,.18,'deep');part('box',root,side*.425,1.10,.33,.06,.025,.02,'light')}
  part('box',root,0,1.15,.403,.19,.014,.013,'deep');
  part('ring',root,0,1.4,.445,.145,.13,.145,'light',Math.PI/2,0,0,.35);part('box',root,0,1.4,.455,.021,.19,.015,'light',0,0,.64,.35);
  for(const side of [-1,1])part('plate',root,side*.37,1.19,.25,.10,.12,.12,'deep',0,0,side*.25);
  part('plate',root,0,1.02,.34,.09,.055,.04,'steel',0,0,0,.7);
  // Shoulders and forearms are independent 3D joints, including a real salute.
  for(const side of [-1,1]){
   const right=side===1, raise=right?salute*1.25+welcome*.78+celebrate*.5:celebrate*.75+help*.4;
   const arm=chain(root,T(side*.61,1.61,0),RZ(side*(.15+raise)),RX(right?-.08-salute*.70-welcome*.35:-.10-help*.5));
   part('orb',arm,0,0,0,.22,.20,.21,'steel',0,0,0,.52);part('box',arm,0,.04,.05,.23,.16,.20,'navy',0,0,0,.45);part('box',arm,0,.14,.06,.20,.028,.16,'deep');part('box',arm,0,.025,.242,.11,.025,.012,'deep');
   part('tube',arm,0,-.26,0,.14,.24,.14,'deep');
   const fore=chain(arm,T(0,-.45,0),RX(-.24-(right?salute*1.35+welcome*.65:help*.95)),RZ(side*(right?salute*.48:help*.30)));
   part('orb',fore,0,0,0,.13,.13,.13,'steel',0,0,0,.7);part('box',fore,0,-.17,0,.17,.20,.16,'navy',0,0,0,.4);part('box',fore,0,-.15,.15,.135,.14,.027,'steel',0,0,0,.5);part('tube',fore,0,-.31,0,.16,.035,.16,'deep',0,0,0,.6);
   part('box',fore,0,-.37,.02,.15,.17,.14,'deep',0,0,0,.4);part('plate',fore,0,-.39,.14,.12,.08,.04,'steel');part('orb',fore,-side*.09,-.34,.1,.07,.11,.07,'deep');
  }
  const head=chain(root,T(0,2.16,0),RY((calm.matches?0:Math.sin(t*.9)*.13)+help*.13),RZ(-.07*help+.035*proud));
  // Compact tactical CRT head: original beveled shell, layered glass and a real antenna.
  part('box',head,0,-.08,-.06,.64,.53,.49,'deep',0,0,0,.62);
  part('box',head,0,-.06,.37,.59,.47,.12,'steel',0,0,0,.78);part('box',head,0,-.06,.43,.55,.42,.074,'navy',0,0,0,.6);
  part('box',head,0,-.075,.477,.51,.36,.065,'black',0,0,0,.62);
  part('box',head,0,-.075,.534,.465,.32,.022,'screen',0,0,0,.22);
  part('plate',head,0,.41,-.04,.46,.085,.38,'navy',0,0,0,.55);
  part('box',head,0,.347,.44,.11,.025,.02,'deep',0,0,0,.45);
  for(const side of [-1,1]){
   part('box',head,side*.62,-.09,-.06,.11,.28,.31,'steel',0,0,0,.52);
   part('box',head,side*.716,-.07,-.09,.025,.20,.24,'navy',0,0,0,.6);
   for(let j=0;j<3;j++)part('box',head,side*.741,-.01-j*.08,-.13,.011,.018,.13,'black');
   for(const yy of [-.40,.27])part('orb',head,side*.49,yy,.472,.027,.027,.016,'light',0,0,0,.7);
   part('tube',head,side*.73,-.10,.02,.10,.045,.10,'steel',0,0,Math.PI/2,.75);
   part('box',head,side*.40,-.43,.39,.11,.065,.09,'navy');
  }
  const aerial=chain(head,T(-.38,.42,-.19),RZ(.26+(.04*Math.sin(t*2))*(!calm.matches)));
  part('tube',aerial,0,.09,0,.026,.10,.026,'steel',0,0,0,.7);
  part('tube',aerial,.018,.225,0,.023,.06,.023,'steel',0,0,-.35,.7);
  part('tube',aerial,.062,.30,0,.020,.055,.020,'steel',0,0,-.68,.7);
  part('orb',aerial,.101,.34,0,.047,.047,.047,'signal',0,0,0,-1);
  part('box',head,.42,.40,-.18,.08,.105,.10,'gold',0,0,0,.65);
  const showNull=mode==='idle'||(mode==='welcome'&&(calm.matches||age<1.8));
  if(showNull){
   part('label',head,0,-.075,.566,1.04,1.04,.02,'signal',0,0,0,-1);
  }else{
  const blink=calm.matches?1:Math.max(.09,Math.min(1,Math.abs((t%4.8)-4.5)/.105));
  for(const side of [-1,1]){
   part('box',head,side*.19,-.015,.56,.105,.074*blink,.012,'signal',0,0,side*(help*.12-proud*.08),.1);
   part('box',head,side*.19,-.015,.573,.072,.036*blink,.009,'warm',0,0,side*(help*.12-proud*.08),.1);
   part('box',head,side*.19,.095,.559,.11,.018,.009,'red',0,0,side*(-.15+help*.21));
  }
  const smile=welcome+proud+celebrate,open=.016+.045*celebrate;
  part('box',head,0,-.23,.56,.12,open,.01,'signal');
  if(smile>.3)for(const side of [-1,1])part('box',head,side*.105,-.2,.56,.028,.018,.011,'signal',0,0,side*.34);
  }
  // Tiny status pixels, separate meshes rather than screen text.
  for(let i=0;i<3;i++)part('box',head,-.38+i*.055,-.33,.554,.016,.012,.008,i===0?'cyan':'navy');
  }
  if(host.dataset.draws!==String(draws))host.dataset.draws=String(draws);if(!calm.matches)raf=requestAnimationFrame(render);
 }
 const wake=()=>{cancelAnimationFrame(raf);if(active&&visible&&!document.hidden)raf=requestAnimationFrame(render)};
 const visibleThreshold=.001;
 const intersection=visible?null:new IntersectionObserver(([entry])=>{
  const next=entry.isIntersecting&&entry.intersectionRatio>=visibleThreshold;
  if(next!==visible){visible=next;wake()}
 },{threshold:visibleThreshold});
 intersection?.observe(host);
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(wake):null;resize?.observe(host);
 const visibility=()=>{cancelAnimationFrame(raf);if(!document.hidden)wake()};document.addEventListener('visibilitychange',visibility);
 const motion=()=>wake();calm.addEventListener?.('change',motion);
 let drag=null;
 const down=e=>{drag={x:e.clientX,angle:goalAngle};canvas.setPointerCapture?.(e.pointerId)};
 const move=e=>{if(drag){goalAngle=Math.max(-.8,Math.min(.8,drag.angle+(e.clientX-drag.x)*.012));if(calm.matches)wake()}};
 const up=()=>{drag=null};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
 function dispose(){if(!active)return;active=false;cancelAnimationFrame(raf);resize?.disconnect();intersection?.disconnect();document.removeEventListener('visibilitychange',visibility);calm.removeEventListener?.('change',motion);for(const k of Object.values(meshes))gl.deleteBuffer(k.buffer);for(const s of shaders)gl.deleteShader(s);gl.deleteProgram(program);gl.deleteTexture(surfaceTexture);canvas.remove()}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dispose();onFallback?.()},{once:true});
 host.append(canvas);host.dataset.engine='webgl';phase=performance.now();wake();
 return {mood(value){mode=value;phase=performance.now();if(calm.matches)wake()},dispose};
}
window.Sindikasha3D={start};
})();
