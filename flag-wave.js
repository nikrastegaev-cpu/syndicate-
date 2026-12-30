// Развевающийся флаг на главной (WebGL): верх закреплён, волна усиливается книзу.
(()=>{
  const img=document.querySelector('#home img.flag');
  if(!img||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const start=()=>{
    const w=img.naturalWidth,h=img.naturalHeight,pad=10;
    if(!w)return;
    const c=document.createElement('canvas');
    c.width=w+pad*2;c.height=h+pad*2;
    const gl=c.getContext('webgl',{premultipliedAlpha:true,antialias:false,powerPreference:'low-power'});
    if(!gl)return; // без WebGL остаётся обычная картинка
    const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);gl.attachShader(prog,s)};
    const prog=gl.createProgram();
    shader(gl.VERTEX_SHADER,'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}');
    shader(gl.FRAGMENT_SHADER,`precision mediump float;
      uniform sampler2D tex;uniform vec2 size,flag;uniform float pad,time;
      void main(){
        vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)-pad;
        vec2 uv=p/flag;
        float t=clamp(uv.y,0.,1.);
        float amp=smoothstep(0.,1.,t)*.6+t*.4;
        float a=t*6.4+uv.x*1.6-time*2.6;      // основная волна
        float b=t*11.+uv.x*3.-time*4.1+1.3;   // мелкая рябь
        float wind=.85+.15*sin(time*.7);      // порывы ветра
        p.x-=(sin(a)*6.+sin(b)*1.4)*amp*wind;
        p.y-=sin(uv.x*4.2+t*2.5-time*2.6)*3.*amp*wind;
        vec2 q=p/flag;
        if(q.x<0.||q.x>1.||q.y<0.||q.y>1.){gl_FragColor=vec4(0.);return;}
        vec4 col=texture2D(tex,q);
        float light=(cos(a)+cos(b)*.3)*(.25+.75*t)*wind;
        col.rgb*=1.+min(light,0.)*.16;
        col.rgb+=(vec3(col.a)-col.rgb)*max(light,0.)*.13;
        // блик, который раз в несколько секунд пробегает по полотну
        float d=uv.x+uv.y*.6-(mod(time,4.5)*1.6-1.);
        col.rgb+=(vec3(col.a)-col.rgb)*exp(-d*d*40.)*.28;
        gl_FragColor=col;
      }`);
    gl.linkProgram(prog);
    if(!gl.getProgramParameter(prog,gl.LINK_STATUS))return;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const loc=gl.getAttribLocation(prog,'p');
    gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    for(const k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE);
    for(const k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR);
    try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img)}catch(_){return}
    const u=n=>gl.getUniformLocation(prog,n);
    gl.uniform2f(u('size'),c.width,c.height);gl.uniform2f(u('flag'),w,h);gl.uniform1f(u('pad'),pad);
    const uTime=u('time');
    const draw=ms=>{gl.uniform1f(uTime,(ms/1000)%3600);gl.drawArrays(gl.TRIANGLES,0,3)};
    c.className=img.className;c.setAttribute('role','img');c.setAttribute('aria-label',img.alt);
    let visible=!('IntersectionObserver' in window),id=null,observer,disposed=false;
    const motion=matchMedia('(prefers-reduced-motion: reduce)');
    const loop=ms=>{draw(ms);id=requestAnimationFrame(loop)};
    const sync=()=>{
      if(!disposed&&visible&&!document.hidden&&!motion.matches){
        if(id===null)id=requestAnimationFrame(loop);
      }else if(id!==null){cancelAnimationFrame(id);id=null}
    };
    draw(0);img.replaceWith(c);
    c.addEventListener('webglcontextlost',()=>{
      disposed=true;sync();observer?.disconnect();
      document.removeEventListener('visibilitychange',sync);
      motion.removeEventListener?.('change',sync);
      c.replaceWith(img);
    },{once:true});
    document.addEventListener('visibilitychange',sync);
    motion.addEventListener?.('change',sync);
    if('IntersectionObserver' in window){
      observer=new IntersectionObserver(entries=>{visible=entries.at(-1).isIntersecting;sync()});
      observer.observe(c);
    }
    sync();
  };
  if(img.complete)start();else img.addEventListener('load',start,{once:true});
})();
