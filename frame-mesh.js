/* Indexed triangles. Two bevels, inner wall, crystal girdles and raised crowns.
   Painter's order is sufficient for these separated convex facets. */
(()=>{
'use strict';
const tau=2*Math.PI;
function mesh(level){
 const vertices=[],faces=[];
 const point=(r,a,z)=>vertices.push([r*Math.cos(a),r*Math.sin(a),z])-1;
 const quad=(a,b,c,d,metal)=>faces.push([a,b,c,metal],[a,c,d,metal]);
 const n=48;
 const bands=[[.374,-.031],[.374,.012],[.391,.039],[.42,.039],[.443,.01],[.443,-.031]];
 for(const [r,z] of bands)for(let i=0;i<n;i++)point(r,tau*i/n,z);
 for(let j=0;j<bands.length;j++)for(let i=0;i<n;i++){
   const a=j*n,b=((j+1)%bands.length)*n,k=(i+1)%n;
   quad(a+i,b+i,b+k,a+k,j===2?1:0);
 }
 const count=[0,8,12,16][level];
 for(let i=0;i<count;i++){
   const a=tau*i/count,large=i%(count/4)===0,w=large?.068:.044;
   const corners=[point(.389,a,.044),point(.425,a+w,.044),point(large?.53:.466,a,.032),point(.425,a-w,.044)];
   const peak=point(.429,a,large?.123:.081);
   for(let j=0;j<4;j++)faces.push([corners[j],corners[(j+1)%4],peak,2])
 }
 return {vertices,faces};
}
const shapes=new Map();
function draw(ctx,size,level,yaw,pitch,roll,glow,base,light){
 if(!shapes.has(level))shapes.set(level,mesh(level));
 const {vertices,faces}=shapes.get(level);
 const cy=Math.cos(yaw),sy=Math.sin(yaw),cx=Math.cos(pitch),sx=Math.sin(pitch),cz=Math.cos(roll),sz=Math.sin(roll);
 const coords=vertices.map(([x,y,z])=>{
  const u=x*cz-y*sz,v=x*sz+y*cz,A=u*cy+z*sy,B=z*cy-u*sy,C=B*cx+v*sx;
  const scale=size*2.7/(2.7-C);
  return [A,v*cx-B*sx,C,A*scale,(v*cx-B*sx)*scale]
 });
 const sorted=faces.map(([i,j,k,m])=>{
  const a=coords[i],b=coords[j],c=coords[k];
  return [a[2]+b[2]+c[2],a,b,c,m]
 }).sort((a,b)=>a[0]-b[0]);
 const lx=.6*Math.sin(light),ly=-.61,lz=.52+.19*Math.cos(light);
 ctx.save();ctx.globalCompositeOperation='source-over';ctx.lineJoin='round';ctx.lineWidth=.48;
 for(const [,a,b,c,m] of sorted){
   const u=b[0]-a[0],v=b[1]-a[1],w=b[2]-a[2],p=c[0]-a[0],q=c[1]-a[1],r=c[2]-a[2];
   const x=v*r-w*q,y=w*p-u*r,z=u*q-v*p;
   const len=Math.hypot(x,y,z)||1;
   const d=Math.min(1,Math.abs((x*lx+y*ly+z*lz)/len));
   const spec=Math.pow(Math.abs((x*lx+y*ly+z*(lz+1))/(len*Math.hypot(lx,ly,lz+1))),18);
   ctx.beginPath();ctx.moveTo(a[3],a[4]);ctx.lineTo(b[3],b[4]);ctx.lineTo(c[3],c[4]);ctx.closePath();
   ctx.fillStyle=ctx.strokeStyle=m===2?glow:m===1?base:'#b4c5d5';ctx.fill();ctx.stroke();
   const bright=.19+d*.69+spec*.8;
   ctx.fillStyle=bright>.78?'rgba(255,255,255,'+Math.min(.94,bright-.78)+')':'rgba(3,9,24,'+(.78-bright)+')';ctx.fill()
 }
 ctx.restore()
}
window.FrameMesh={draw};
})();
