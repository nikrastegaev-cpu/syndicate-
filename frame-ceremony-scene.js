// A transparent atmosphere underneath the authored frame pieces.
const vertex=`
precision mediump float;
attribute vec3 seed;
uniform float time,rise,reveal,aspect,tier,pointScale;
varying vec2 position;
varying float particle,depth;
void main(){
  particle=step(0.,seed.z);
  if(particle<.5){
    position=seed.xy; depth=0.;
    gl_Position=vec4(position,0.,1.);gl_PointSize=1.;return;
  }
  depth=seed.z;
  vec3 world=vec3(seed.xy*(2.5-depth),depth);
  world.x+=.10*sin(time*.27+seed.y*3.)+(.08+.06*tier)*(1.-rise)*(depth-.5);
  world.y+=time*(.023+.038*depth)+reveal*.08;
  vec2 fit=vec2(1./max(1.,aspect),min(1.,aspect));
  position=world.xy*fit/(1.55-depth*.53);
  gl_Position=vec4(position,0.,1.);
  gl_PointSize=pointScale*(1.+depth*2.);
}`;
const fragment=`
precision mediump float;
uniform vec3 highColor,lowColor;
uniform float time,rise,reveal,tier,aspect;
varying vec2 position;
varying float particle,depth;
void main(){
  vec2 uv=position*vec2(max(1.,aspect),1./min(1.,aspect));
  float breathingRoom=smoothstep(.15,.80,length(uv*vec2(1.,.92)));
  if(particle>.5){
    vec2 d=(gl_PointCoord-.5)*2.;
    float glow=max(0.,1.-dot(d,d));
    gl_FragColor=vec4(mix(lowColor,highColor,depth),glow*glow*(.10+.43*depth)*breathingRoom);
    return;
  }
  // Diffuse crossing lights with unequal widths and a quiet centre.
  float drift=.08*sin(time*.31);
  float nearBeam=uv.x+.31*uv.y+.67+drift;
  float farBeam=uv.x-.49*uv.y-.89+.09*rise;
  float warm=exp(-nearBeam*nearBeam*6.)*smoothstep(-1.6,.65,uv.y);
  float cool=exp(-farBeam*farBeam*3.4)*smoothstep(-1.7,.0,uv.y);
  float veil=(warm*.14+cool*.115)*(.80+tier*.10)*(1.+rise*.12-reveal*.16);
  vec3 hue=mix(lowColor,highColor,.23+.52*warm);
  gl_FragColor=vec4(hue,veil*(.18+.82*breathingRoom));
}`;
function geometry(tier) {
  // The first three vertices cover the viewport; the rest are seeded motes.
  const values=[-1,-1,-1,3,-1,-1,-1,3,-1];
  for(let i=1;i<=16*tier;i++){
    values.push(((i*.618034)%1)*2-1,((i*.754878)%1)*2-1,(i*.414214)%1);
  }
  return new Float32Array(values);
}
function rgb(value,fallback){
  let hex=String(value || '').replace(/^#/,'');
  if(hex.length===3) hex=[...hex].map(c=>c+c).join('');
  if(!/^[a-f0-9]{6}$/i.test(hex)) return fallback;
  return [0,2,4].map(i=>parseInt(hex.slice(i,i+2),16)/255);
}
export function mountFrameCeremonyScene(canvas, {tier=1,scene='',hi,lo,duration=2550,hit=1350} = {}) {
  if (!canvas || !canvas.isConnected) return null;
  const gl = canvas.getContext('webgl', { alpha:true, antialias:false, depth:false,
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
    const mesh=geometry(tier);
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    const location=gl.getAttribLocation(program,'seed');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location,3,gl.FLOAT,false,12,0);
    const uniform=name=>gl.getUniformLocation(program,name);
    const time=uniform('time'),rise=uniform('rise'),reveal=uniform('reveal'),aspect=uniform('aspect');
    const pointScale=uniform('pointScale');
    gl.uniform3fv(uniform('highColor'),rgb(hi,[.96,.79,.43]));
    gl.uniform3fv(uniform('lowColor'),rgb(lo,[.21,.36,.48]));
    gl.uniform1f(uniform('tier'),tier);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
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
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(time,elapsed);
        const phase=Math.min(1,elapsed/impact);
        gl.uniform1f(rise,phase*phase*(3-2*phase));
        gl.uniform1f(reveal,Math.min(1,Math.max(0,(elapsed-impact)/(total-impact))));
        gl.uniform1f(pointScale,ratio*1.65);
        gl.uniform1f(aspect,w/h);
        gl.drawArrays(gl.TRIANGLES,0,3);
        gl.drawArrays(gl.POINTS,3,mesh.length/3-3);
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
