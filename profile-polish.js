/* Profile controls share the same stroke icons as the chat and shop. */
(()=>{
 const I=window.SyndicateIcon;
 if(!I)return;
 for(const [id,name] of [['myAch','Medal'],['openFrames','Trophy'],['settingsOpen','Settings']]){
  const button=document.getElementById(id);if(!button)continue;
  const box=document.createElement('span');box.className='profile-line-icon';box.setAttribute('aria-hidden','true');box.append(I(name));
  for(const node of [...button.childNodes])if(node.nodeType===3)node.remove();
  button.querySelectorAll(':scope > .ic,:scope > .profile-line-icon').forEach(n=>n.remove());
  button.prepend(box);
 }
 const label=document.querySelector('#pfPhoto .file');
 if(label){for(const node of [...label.childNodes])if(node.nodeType===3)node.remove();label.prepend(I('Camera',20))}
})();

(()=>{
 const avatar=document.getElementById('ava'),profile=document.getElementById('profileHome');
 if(!avatar||!profile||!window.FrameMesh)return;
 const viewport=document.createElement('div'),canvas=document.createElement('canvas');
 viewport.className='prism-stage';canvas.className="prism-model";canvas.width=canvas.height=420;canvas.setAttribute('aria-hidden','true');
 avatar.before(viewport);viewport.append(canvas,avatar);
 const ctx=canvas.getContext('2d'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 if(!ctx)return;
 let active=false,raf=0,start=0,drag=null,spin=0,peak=0,block=false,palette,level,frameId='';
 function paint(now){
   if(!active||document.hidden)return;
   const t=reduced.matches?1:Math.min(1,(now-start)/1900);
   const yaw=drag?spin:peak*(1-t)**3,tilt=drag ? .16 : .26*Math.sin(Math.PI*t);
   avatar.style.setProperty('--turn',yaw*.84+'rad');
   avatar.style.setProperty('--lean',-tilt+'rad');
   const size=canvas.width;ctx.setTransform(1,0,0,1,size/2,size/2);ctx.clearRect(-size/2,-size/2,size,size);
   // Keep the original legend WebP and avatar pose; omit only its added angular mesh.
   if(frameId!=='legend')FrameMesh.draw(ctx,size*.92,level,yaw,tilt,.45*(1-t)**3,palette[0],palette[1],t*5+spin);
   if(t<1&&!drag)raf=requestAnimationFrame(paint)
 }
 function show(angle=1.2){
  cancelAnimationFrame(raf);
  const css=getComputedStyle(avatar);
  frameId=Array.from(avatar.classList).find(s=>s.startsWith('f-'))?.slice(2)||'';
  level=frameId?window.FrameReveal?.describe(frameId)?.tier||1:1;
  palette=[css.getPropertyValue('--glint').trim()||css.getPropertyValue('--acc').trim(),css.getPropertyValue('--acc').trim()];
  start=performance.now();peak=angle;raf=requestAnimationFrame(paint);
 }
 const observe=new IntersectionObserver(([e])=>{active=e.isIntersecting;if(active)show();else cancelAnimationFrame(raf)});
 observe.observe(viewport);
 new MutationObserver(([r])=>{if(active&&r.oldValue!==avatar.className)show()}).observe(avatar,{attributes:true,attributeOldValue:true,attributeFilter:['class']});
 new MutationObserver(()=>{if(active)show(0)}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&active)show(0)});
 viewport.addEventListener('pointerdown',e=>{block=false;if(e.isPrimary&&e.button===0&&!reduced.matches){spin=0;drag={x:e.clientX,id:e.pointerId}}});
 viewport.addEventListener('pointermove',e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x;if(!block&&Math.abs(dx)<7)return;
  block=true;viewport.setPointerCapture(e.pointerId);spin=Math.max(-1.26,Math.min(1.26,dx/84));
  cancelAnimationFrame(raf);raf=requestAnimationFrame(paint)
 });
 const end=e=>{if(drag?.id!==e.pointerId)return;drag=null;show(block?spin:0);spin=0};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])window.addEventListener(event,end);
 viewport.addEventListener('click',e=>{if(block){e.stopPropagation();block=false}},true);
})();
