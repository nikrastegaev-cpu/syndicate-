// A survey gyroscope unfolds around the expedition's recovered signal.
const TAU = Math.PI * 2;
let cachedMesh;

function geometry() {
  if (cachedMesh) return cachedMesh;
  const vertices = [];
  function triangle(a, b, c, group, metal) {
    const u = b.map((x, i) => x - a[i]);
    const v = c.map((x, i) => x - a[i]);
    const n = [u[1]*v[2]-u[2]*v[1], u[2]*v[0]-u[0]*v[2], u[0]*v[1]-u[1]*v[0]];
    const length = Math.hypot(...n);
    for (const point of [a,b,c]) vertices.push(...point, ...n.map(x => x/length), group, metal);
  }
  function ring(radius, width, depth, group, segments) {
    const section = [[-width, -depth/2],[-width*.65,-depth],[width*.65,-depth],
      [width,-depth/2],[width,depth/2],[width*.65,depth],[-width*.65,depth],[-width,depth/2]];
    const point = (angle, [dr,z]) => [Math.cos(angle)*(radius+dr), Math.sin(angle)*(radius+dr), z];
    for (let i=0; i<segments; i++) {
      const start = TAU*i/segments, end = TAU*(i+1)/segments;
      for (let j=0; j<section.length; j++) {
        const s = section[j], t = section[(j+1)%section.length];
        const a = point(start,s), b = point(end,s), c = point(end,t), d = point(start,t);
        const metal = j===5 && i%4===0 ? 1 : .16 + .10*(j%3);
        triangle(a,b,c,group,metal);
        triangle(a,c,d,group,metal);
      }
    }
  }
  ring(1.02,.054,.056,1,48);
  ring(.78,.037,.042,2,40);
  ring(.56,.025,.034,3,32);
  for (let i=0; i<6; i++) {
    const point = j => [.30*Math.cos(TAU*j/6),.04,.30*Math.sin(TAU*j/6)];
    triangle(point(i),point(i+1),[0,.53,0],4,.8);
    triangle(point(i+1),point(i),[0,-.43,0],4,.65);
  }
  cachedMesh = new Float32Array(vertices);
  return cachedMesh;
}

const vertex = `
attribute vec3 p, normal;
attribute vec2 part;
uniform float time, finish, aspect, rank;
varying vec3 N, P;
varying float material;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
void main(){
  vec3 q=p,n=normal;
  float unfold=smoothstep(.15,2.1,time);
  float group=part.x;
  float tilt=group==1.?-.48:group==2.?.94:group==3.?1.62:0.;
  float twist=(1.-unfold)*2.1 + (group-2.)*.44;
  q.yz=rot(tilt*unfold)*q.yz;
  n.yz=rot(tilt*unfold)*n.yz;
  q.xz=rot(twist)*q.xz;
  n.xz=rot(twist)*n.xz;
  q.y+=(group-2.)*(1.-unfold)*.55;
  float camera=-.34 + .44*(1.-finish) + .09*rank*finish;
  q.xz=rot(camera)*q.xz; n.xz=rot(camera)*n.xz;
  q.yz=rot(-.17)*q.yz; n.yz=rot(-.17)*n.yz;
  N=n; P=q; material=part.y;
  float w=3.45-q.z+(1.-finish)*.65;
  vec2 scale=vec2(1./max(1.,aspect),min(1.,aspect));
  gl_Position=vec4(q.xy*2.50*scale,q.z*-.65,w);
}`;
const fragment = `
precision mediump float;
varying vec3 N,P;
varying float material;
uniform vec3 accent;
void main(){
  vec3 eye=normalize(vec3(0.,0.,3.45)-P);
  vec3 n=faceforward(normalize(N),-eye,normalize(N));
  vec3 key=normalize(vec3(-.5,.9,1.));
  float facing=max(dot(n,eye),0.);
  vec3 reflected=reflect(-eye,n);
  float strip=smoothstep(.84,.98,dot(reflected,normalize(vec3(-.6,.4,.7))));
  float spec=pow(max(dot(n,normalize(key+eye)),0.),36.);
  vec3 alloy=mix(vec3(.10,.15,.23),accent,material);
  vec3 light=alloy*(.34+.85*max(dot(key,n),0.))+
    (.09+.54*material)*accent*pow(1.-facing,2.)+
    vec3(.76,.85,1.)*(strip*.62+spec*.72);
  gl_FragColor=vec4(pow(clamp(light,0.,1.),vec3(.82)),1.);
}`;

export function mountExpeditionRewardScene(canvas, { rarity } = {}) {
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
  const grades = {
    common:[0,.38,.80,.88], rare:[1,.22,.59,1],
    epic:[2,.74,.40,1], legendary:[3,1,.62,.22]
  };
  const [rank,...color]=Object.prototype.hasOwnProperty.call(grades,rarity) ? grades[rarity] : grades.common;
  let scheduleRender;
  let previous=0, elapsed=0, lastDraw=0;
  let density=Math.min(window.devicePixelRatio || 1,1.5);
  const duration=2.35+rank*.28;
  try {
    compile(gl.VERTEX_SHADER,vertex);
    compile(gl.FRAGMENT_SHADER,fragment);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error('Reward program unavailable');
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    const mesh=geometry();
    gl.bufferData(gl.ARRAY_BUFFER,mesh,gl.STATIC_DRAW);
    for (const [name,size,offset] of [['p',3,0],['normal',3,12],['part',2,24]]) {
      const location=gl.getAttribLocation(program,name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location,size,gl.FLOAT,false,32,offset);
    }
    const uniform=name=>gl.getUniformLocation(program,name);
    const time=uniform('time'), finish=uniform('finish'), aspect=uniform('aspect');
    gl.uniform3fv(uniform('accent'),color);
    gl.uniform1f(uniform('rank'),rank);
    gl.enable(gl.DEPTH_TEST);
    function draw(now) {
      frame=0;
      if (disposed || document.hidden || !visible) return;
      if (!canvas.isConnected) return dispose();
      if (previous && now-previous>70) density=Math.max(.85,density-.12);
      if (previous) elapsed+=Math.min(.08,(now-previous)/1000);
      previous=now;
      if (motion.matches) elapsed=duration;
      if (!lastDraw || now-lastDraw>=30 || elapsed>=duration) {
        const {width,height}=canvas.getBoundingClientRect();
        if (!width || !height) return;
        const ratio=Math.min(density,800/Math.max(width,height));
        const w=Math.max(1,Math.round(width*ratio)), h=Math.max(1,Math.round(height*ratio));
        if (canvas.width!==w || canvas.height!==h) {canvas.width=w; canvas.height=h;}
        gl.viewport(0,0,w,h);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(time,elapsed);
        gl.uniform1f(finish,Math.min(1,elapsed/duration));
        gl.uniform1f(aspect,w/h);
        gl.drawArrays(gl.TRIANGLES,0,mesh.length/8);
        lastDraw=now;
      }
      if (elapsed<duration) frame=requestAnimationFrame(draw);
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
