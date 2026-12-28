// Развевающийся флаг на главной: верх закреплён, волна усиливается книзу.
(()=>{
  const img=document.querySelector('#home img.flag');
  if(!img||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const start=()=>{
    const w=img.naturalWidth,h=img.naturalHeight,pad=8;
    if(!w)return;
    const c=document.createElement('canvas'),g=c.getContext('2d');
    if(!g)return;
    c.width=w+pad*2;c.height=h+pad*2;
    c.className=img.className;c.setAttribute('role','img');c.setAttribute('aria-label',img.alt);
    let visible=true,last=0;
    const draw=time=>{
      const phase=time/1500*Math.PI*2;
      g.globalCompositeOperation='source-over';
      g.clearRect(0,0,c.width,c.height);
      for(let y=0;y<h;y+=2){
        const t=y/h,wave=t*7.2-phase,sh=Math.min(2,h-y);
        g.drawImage(img,0,y,w,sh,pad+Math.sin(wave)*6*Math.pow(t,1.2),pad+y,w,sh);
      }
      // свет и тень по складкам
      g.globalCompositeOperation='source-atop';
      const shade=g.createLinearGradient(0,pad,0,pad+h);
      for(let i=0;i<=16;i++){
        const t=i/16,l=Math.cos(t*7.2-phase)*(.25+.75*t);
        shade.addColorStop(t,l>0?`rgba(255,255,255,${l*.16})`:`rgba(40,0,30,${-l*.18})`);
      }
      g.fillStyle=shade;g.fillRect(0,0,c.width,c.height);
    };
    const loop=time=>{
      requestAnimationFrame(loop);
      if(!visible||time-last<32)return; // ~30 кадров в секунду
      last=time;draw(time);
    };
    draw(0);img.replaceWith(c);
    if('IntersectionObserver' in window)new IntersectionObserver(e=>{visible=e[e.length-1].isIntersecting}).observe(c);
    requestAnimationFrame(loop);
  };
  if(img.complete)start();else img.addEventListener('load',start,{once:true});
})();
