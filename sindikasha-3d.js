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
const VERT='attribute vec3 p,n;uniform mat4 m,vp;uniform mat3 nm;varying vec3 N,P;void main(){vec4 w=m*vec4(p,1.);N=normalize(nm*n);P=w.xyz;gl_Position=vp*w;}';
const FRAG='precision mediump float;uniform vec3 col;uniform float metal;varying vec3 N,P;void main(){if(metal<0.){gl_FragColor=vec4(col,1.);return;}vec3 normal=normalize(N);vec3 key=normalize(vec3(-.6,.9,1.));vec3 eye=normalize(vec3(2.6,2.85,7.8)-P);float diffuse=max(dot(normal,key),0.);float rim=pow(1.-max(dot(normal,eye),0.),2.5)*max(dot(normal,normalize(vec3(.8,.4,-.7))),0.);float spec=pow(max(dot(normal,normalize(key+eye)),0.),mix(15.,45.,metal));vec3 lit=col*(.38+.72*diffuse)+vec3(.31,.67,1.)*rim*.31+vec3(1.,.78,.53)*spec*(.13+.5*metal);gl_FragColor=vec4(lit,1.);}';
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
function roundBox(){
 const out=[],grid=6,edge=.76;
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
const palette={navy:'#292c31',deep:'#0c0e12',steel:'#526d95',gold:'#797d85',light:'#cbd0d5',cloth:'#202229',skin:'#e6ab83',shade:'#b86e65',white:'#ecf6ff',eye:'#182637',cyan:'#5bf4ff',black:'#101723',screen:'#0a1720',signal:'#ff96af',warm:'#ffb16d',red:'#a53239'};
function start(host,onFallback){
 const canvas=document.createElement('canvas');canvas.className='sg-3d-canvas';canvas.setAttribute('aria-hidden','true');
 const gl=canvas.getContext('webgl',{alpha:true,antialias:true,premultipliedAlpha:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
 if(!gl)return null;
 const shader=(type,source)=>{const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){gl.deleteShader(s);throw Error('shader')}return s};
 let program,shaders=[],meshes={};
 try{shaders=[shader(gl.VERTEX_SHADER,VERT),shader(gl.FRAGMENT_SHADER,FRAG)];program=gl.createProgram();for(const s of shaders)gl.attachShader(program,s);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('link');
  for(const [name,data] of Object.entries({orb:sphere(),label:screenLabel(),box:roundBox(),dome:sphere(20,10,Math.PI*.61),plate:lathe([[-1,0],[-1,.66],[-.78,.92],[.7,1],[1,.7],[1,0]],8),tube:lathe([[-1,0],[-1,.8],[-.78,1],[.78,1],[1,.8],[1,0]],12),disc:lathe([[-1,0],[-1,.94],[-.75,1],[.8,1],[1,.94],[1,0]],28),ring:torus(),gem:lathe([[-1,0],[-.28,.75],[.22,1],[.6,.65],[1,0]],4)})){
   const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);meshes[name]={buffer,count:data.length/6};
  }
 }catch(_){for(const m of Object.values(meshes))gl.deleteBuffer(m.buffer);for(const s of shaders)gl.deleteShader(s);if(program)gl.deleteProgram(program);return null}
 gl.useProgram(program);const p=gl.getAttribLocation(program,'p'),n=gl.getAttribLocation(program,'n'),m=gl.getUniformLocation(program,'m'),vp=gl.getUniformLocation(program,'vp'),nm=gl.getUniformLocation(program,'nm'),col=gl.getUniformLocation(program,'col'),metal=gl.getUniformLocation(program,'metal');
 gl.enable(gl.DEPTH_TEST);gl.enableVertexAttribArray(p);gl.enableVertexAttribArray(n);
 const colorCache={};for(const [k,v] of Object.entries(palette))colorCache[k]=rgb(v);
 let active=true,raf=0,mode='welcome',phase=0,last=-100,angle=0,goalAngle=0,pose=0,prevMood=0,draws=0,w=0,h=0;
 const calm=matchMedia('(prefers-reduced-motion: reduce)');
 const normals=a=>{const cols=[[a[0],a[1],a[2]],[a[4],a[5],a[6]],[a[8],a[9],a[10]]];const x=cross(cols[1],cols[2]),y=cross(cols[2],cols[0]),z=cross(cols[0],cols[1]),d=dot(cols[0],x)||1;return new Float32Array([...x,...y,...z].map(v=>v/d))};
 let bound=null;
 function part(shape,parent,x,y,z,sx,sy,sz,color,rx=0,ry=0,rz=0,shine=.15){
  const k=meshes[shape],a=chain(parent,T(x,y,z),RY(ry),RX(rx),RZ(rz),S(sx,sy,sz));
  if(bound!==k){gl.bindBuffer(gl.ARRAY_BUFFER,k.buffer);gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(n,3,gl.FLOAT,false,24,12);bound=k}
  gl.uniformMatrix4fv(m,false,a);gl.uniformMatrix3fv(nm,false,normals(a));gl.uniform3fv(col,colorCache[color]);gl.uniform1f(metal,shine);gl.drawArrays(gl.TRIANGLES,0,k.count);draws++;
 }
 function render(now){
  if(!active||document.hidden)return;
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
  // Floating ceramic companion with a curved visor and hinged ear pieces.
  const head=chain(T(0,1.59+bob,0),RY(.29+angle+.17*help),RX(-.12-.07*proud),RZ(.11*help+.09*welcome));
  part('orb',head,0,0,0,1.33,1.21,1.15,'white',0,0,0,.53);
  part('orb',head,0,-.02,.52,1.215,.99,.83,'steel',0,0,0,.78);
  part('orb',head,0,-.02,.59,1.18,.95,.81,'screen',0,0,0,.64);
  const blink=calm.matches?1:1-.93*Math.pow(Math.max(0,Math.cos(t*1.72)),100);
  for(const side of [-1,1]){
   const ear=chain(head,T(side*1.25,0,0),RZ(side*Math.PI/2));
   part('disc',ear,0,0,0,.57,.16,.57,'steel',0,0,0,.7);
   part('disc',ear,0,-.145,0,.51,.092,.51,'cyan');
   part('orb',ear,0,-.19,0,.45,.16,.45,'white',0,0,0,.6);
   part('orb',head,side*.4,.09,1.36,.097,.225*blink,.062,'cyan');
   part('orb',head,side*.4,.14*blink,1.4,.046,.09*blink,.02,'white');
   for(let j=0;j<3;j++)part('orb',head,side*(.56+.07*j),-.18,1.27-j*.026,.021,.05,.024,'signal',0,0,-.22);
   for(let j=0;j<7;j++){
    const a=j*.17;
    part('orb',head,side*.19*Math.sin(a),-.25-.14*Math.cos(a),1.344,.036,.035,.038,'cyan')
   }
   part('orb',head,side*.37,-1.28,0,.22,.33,.32,'white',0,0,side*(.54+.34*salute),.42);
  }
  part('orb',head,0,1.24,0,.09,.26,.09,'steel');
  part('orb',head,0,1.5,0,.16,.16,.16,'cyan');
  if(host.dataset.draws!==String(draws))host.dataset.draws=String(draws);if(!calm.matches)raf=requestAnimationFrame(render);
 }
 const wake=()=>{cancelAnimationFrame(raf);if(active&&!document.hidden)raf=requestAnimationFrame(render)};
 const resize=typeof ResizeObserver==='function'?new ResizeObserver(wake):null;resize?.observe(host);
 const visibility=()=>{cancelAnimationFrame(raf);if(!document.hidden)wake()};document.addEventListener('visibilitychange',visibility);
 const motion=()=>wake();calm.addEventListener?.('change',motion);
 let drag=null;
 const down=e=>{drag={x:e.clientX,angle:goalAngle};canvas.setPointerCapture?.(e.pointerId)};
 const move=e=>{if(drag){goalAngle=Math.max(-.8,Math.min(.8,drag.angle+(e.clientX-drag.x)*.012));if(calm.matches)wake()}};
 const up=()=>{drag=null};canvas.addEventListener('pointerdown',down);canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerup',up);canvas.addEventListener('pointercancel',up);
 function dispose(){if(!active)return;active=false;cancelAnimationFrame(raf);resize?.disconnect();document.removeEventListener('visibilitychange',visibility);calm.removeEventListener?.('change',motion);for(const k of Object.values(meshes))gl.deleteBuffer(k.buffer);for(const s of shaders)gl.deleteShader(s);gl.deleteProgram(program);canvas.remove()}
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();dispose();onFallback?.()},{once:true});
 host.append(canvas);host.dataset.engine='webgl';phase=performance.now();wake();
 return {mood(value){mode=value;phase=performance.now();if(calm.matches)wake()},dispose};
}
window.Sindikasha3D={start};
})();
