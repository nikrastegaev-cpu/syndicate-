// The reveal host owns the frame artwork, account state, controls and clock.
const TAU=Math.PI*2;
const sets=new Map();
function makeSet(tier,eclipse) {
  const key=tier+(eclipse?4:0);
  if (sets.has(key)) return sets.get(key);
  const data=[];
  function face(a,b,c,material,group) {
    const u=b.map((n,i)=>n-a[i]),v=c.map((n,i)=>n-a[i]);
    const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const length=Math.hypot(...n);
    if(length<1e-8) return;
    for(const p of [a,b,c]) data.push(...p,...n.map(x=>x/length),material,group);
  }
  function quad(a,b,c,d,material,group) {
    face(a,b,c,material,group); face(a,c,d,material,group);
  }
  // Bevelled voussoirs stand in the vertical portal. Each piece moves on its own radial axis.
  function arch(radius,thickness,count,depth,layer) {
    for(let i=0;i<count;i++) {
      const angle=TAU*(i+.5)/count;
      if(tier===1 && Math.sin(angle)>.2) continue;
      if(tier===2 && Math.abs(Math.cos(angle))<.32) continue;
      const span=TAU/count*(layer===2?.32:.47);
      const section=[[radius-thickness,0],[radius-thickness*.75,depth],
        [radius+thickness*.63,depth],[radius+thickness,0],[radius+thickness,-depth],[radius-thickness,-depth]];
      const point=(sign,[r,z])=>[r*Math.cos(angle+sign*span),r*Math.sin(angle+sign*span),z-.30];
      for(let j=0;j<section.length;j++){
        const a=section[j],b=section[(j+1)%section.length];
        quad(point(-1,a),point(1,a),point(1,b),point(-1,b),layer===2?.95:j===1?.43:.18,layer);
      }
      for(const sign of [-1,1]) for(let j=1;j<section.length-1;j++)
        face(point(sign,section[0]),point(sign,section[j]),point(sign,section[j+1]),.22,layer);
    }
  }
  arch(1.03,.095,12+tier*4,.10,1);
  if(tier>1) arch(1.24,.024,24+tier*4,.045,2);
  // A stepped basalt platform, with a bright inset lip around its upper rim.
  const profile=[[1.35,-1.23],[1.35,-1.16],[1.18,-1.12],[1.17,-1.04],[1.12,-1.025],[.01,-1.025]];
  const steps=12+4*tier;
  for(let i=0;i<steps;i++) for(let j=0;j<profile.length-1;j++){
    const point=(k,[r,y])=>[r*Math.cos(TAU*k/steps),y,r*.58*Math.sin(TAU*k/steps)];
    quad(point(i,profile[j]),point(i+1,profile[j]),point(i+1,profile[j+1]),point(i,profile[j+1]),j===3?.9:.11,0);
  }
  if(eclipse) {
    const sphere=(i,j)=>{const a=TAU*i/32,b=Math.PI*j/16;
      return [.84*Math.cos(a)*Math.sin(b),.84*Math.cos(b),.25*Math.sin(a)*Math.sin(b)-.60];};
    for(let i=0;i<32;i++) for(let j=0;j<16;j++)
      quad(sphere(i,j),sphere(i+1,j),sphere(i+1,j+1),sphere(i,j+1),.01,3);
  }
  const solidCount=data.length/8;
  // Particle trajectories are evaluated by the vertex shader from deterministic seeds.
  for(let i=0;i<32*tier;i++) data.push((i*.618034)%1,(i*.754878)%1,(i*.414214)%1,0,1,0,1,4);
  const set={vertices:new Float32Array(data),solidCount};
  sets.set(key,set);return set;
}
const vertex=`
attribute vec3 p,normal;
attribute vec2 part;
uniform float time,rise,reveal,aspect,tier,pointScale;
varying vec3 N,P;
varying float material,group,fade;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
 group=part.y;material=part.x;fade=1.;
 vec3 q=p,n=normal;
 if(group==1. || group==2.){
   float direction=group==1.?1.:-1.;
   q.xy*=1.+(1.-rise)*(.45+.12*tier);
   float twist=direction*(1.-rise)*(.18+.21*tier);
   q.xy=rot(twist)*q.xy;n.xy=rot(twist)*n.xy;
   q.z-=1.1*(1.-rise);
 }
 if(group==3.) q.x+=1.44*(1.-rise)-.34*reveal;
 if(group==4.){
   float age=fract(p.z+time*(.12+.09*p.y));
   float angle=p.x*6.28318+age*(tier>1.5?.71:.13);
   float radius=.91+.60*p.y+.24*age*reveal;
   q=vec3(radius*cos(angle),radius*sin(angle)+.35*age,.54*cos(angle+p.z));
   fade=sin(age*3.14159)*(.35+.65*rise);
 }
 float yaw=(1.-rise)*(.18+.092*tier)-.09;
 q.xz=rot(yaw)*q.xz;n.xz=rot(yaw)*n.xz;
 q.yz=rot(-.16)*q.yz;n.yz=rot(-.16)*n.yz;
 P=q;N=n;
 float w=4.2-q.z+.35*(1.-rise);
 vec2 fit=vec2(1./max(1.,aspect),min(1.,aspect));
 gl_Position=vec4(q.xy*2.65*fit,-q.z*.7,w);
 gl_PointSize=pointScale*(1.+p.y);
}`;
const fragment=`
precision mediump float;
uniform vec3 highColor,lowColor;
varying vec3 N,P;
varying float material,group,fade;
void main(){
 if(group>3.5){
   float d=length(gl_PointCoord-.5)*2.;
   if(d>1.) discard;
   gl_FragColor=vec4(highColor,(1.-d*d)*fade);return;
 }
 vec3 eye=normalize(vec3(0.,0.,4.2)-P);
 vec3 n=faceforward(normalize(N),-eye,normalize(N));
 float rim=pow(1.-max(0.,dot(n,eye)),2.);
 if(group>2.5){
   gl_FragColor=vec4(vec3(.018,.021,.036)+highColor*rim*.69,1.);return;
 }
 vec3 lamp=normalize(vec3(-.6,.8,.93));
 float diffuse=max(0.,dot(n,lamp));
 vec3 base=mix(lowColor*.46,highColor,material);
 float bevel=pow(max(0.,dot(n,normalize(eye+lamp))),24.);
 float sky=smoothstep(.35,.85,reflect(-eye,n).y);
 vec3 color=base*(.35+.7*diffuse)+highColor*(.38*rim+.18*sky)+vec3(.75)*bevel;
 if(material>.8) color+=highColor*.37;
 gl_FragColor=vec4(clamp(color,0.,1.),1.);
}`;

function rgb(value,fallback){
  let hex=String(value || '').replace(/^#/,'');
  if(hex.length===3) hex=[...hex].map(c=>c+c).join('');
  if(!/^[a-f0-9]{6}$/i.test(hex)) return fallback;
  return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);
}
export function mountFrameCeremonyScene(canvas, {tier=1,scene='',hi,lo,duration=2550,hit=1350} = {}) {
  if (!canvas || !canvas.isConnected) return null;
  const gl = canvas.getContext('webgl', { alpha:true, antialias:true, depth:true,
    powerPreference:'low-power', preserveDrawingBuffer:false });
  if (!gl) return null;
  const shaders = [], program = gl.createProgram(), buffer = gl.createBuffer();
  let disposed=false, frame=0, observer, resizer, visible=true;
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  function dispose() {
    if (disposed) return;
    disposed=true;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    resizer?.disconnect();
    document.removeEventListener('visibilitychange',wake);
    window.removeEventListener('resize',wake);
    motion.removeEventListener?.('change',wake);
    canvas.removeEventListener('webglcontextlost',dispose);
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    shaders.forEach(shader=>gl.deleteShader(shader));
  }
  function compile(type, source) {
    const shader=gl.createShader(type);
    shaders.push(shader);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error('Reward shader unavailable');
    gl.attachShader(program,shader);
  }
  tier=Math.min(3,Math.max(1,Math.round(Number(tier)||1)));
  const total=Math.max(.2,(Number(duration)||2550)/1000);
  const impact=Math.max(.1,Math.min(total-.05,(Number(hit)||1350)/1000));
  let scheduleRender;
  let previous=0, elapsed=0, lastDraw=0;
  let density=Math.min(window.devicePixelRatio || 1,1.5);

  try {
    compile(gl.VERTEX_SHADER,vertex);
    compile(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Reward program unavailable');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    const {vertices:mesh,solidCount}=makeSet(tier,scene==='eclipse');
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for (const [name,size,offset] of [['p',3,0],['normal',3,12],['part',2,24]]) {
      const location=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset);
    }
    const uniform=name=>gl.getUniformLocation(program,name);
    const time=uniform('time'),rise=uniform('rise'),reveal=uniform('reveal'),aspect=uniform('aspect');
    const pointScale=uniform('pointScale');
    gl.uniform3fv(uniform('highColor'),rgb(hi,[.96,.79,.43]));
    gl.uniform3fv(uniform('lowColor'),rgb(lo,[.21,.36,.48]));
    gl.uniform1f(uniform('tier'),tier);
    gl.enable(gl.DEPTH_TEST);
    function draw(now) {
      frame=0;
      if (disposed || document.hidden || !visible) return;
      if (!canvas.isConnected) return dispose();
      if (previous && now-previous>70) density=Math.max(.85,density-.12);
      if (previous) elapsed+=Math.min(.08,(now-previous)/1000);
      previous=now;
      if (motion.matches) elapsed=total;
      if (!lastDraw || now-lastDraw>=30 || elapsed>=total) {
        const {width,height}=canvas.getBoundingClientRect();
        if (!width || !height) return;
        const ratio=Math.min(density,800/Math.max(width,height));
        const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio));
        if (canvas.width!==w || canvas.height!==h) {canvas.width=w; canvas.height=h;}
        gl.viewport(0,0,w,h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(time,elapsed);
        const phase=Math.min(1,elapsed/impact);
        gl.uniform1f(rise,phase*phase*(3-2*phase));
        gl.uniform1f(reveal,Math.min(1,Math.max(0,(elapsed-impact)/(total-impact))));
        gl.uniform1f(pointScale,ratio*1.65);
        gl.uniform1f(aspect,w/h);
        gl.drawArrays(gl.TRIANGLES,0,solidCount);
        gl.enable(gl.BLEND);
        gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.drawArrays(gl.POINTS,solidCount,mesh.length/8-solidCount);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
        lastDraw=now;
      }
      if (elapsed<total) frame=requestAnimationFrame(draw);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      previous=0; lastDraw=0;
      if (!disposed && !document.hidden && visible) frame=requestAnimationFrame(draw);
    }
    scheduleRender=schedule;
    if ('IntersectionObserver' in window) {
      observer=new IntersectionObserver(entries=>{visible=entries[0].isIntersecting; wake();});
      observer.observe(canvas);
    }
    if ('ResizeObserver' in window) {
      resizer=new ResizeObserver(wake);
      resizer.observe(canvas);
    }
    window.addEventListener('resize',wake);
    document.addEventListener('visibilitychange',wake);
    canvas.addEventListener('webglcontextlost',dispose);
    motion.addEventListener?.('change',wake);
    wake();
    return dispose;
  } catch {
    dispose();
    return null;
  }
  function wake() { scheduleRender?.(); }
}
