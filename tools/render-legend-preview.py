from PIL import Image,ImageDraw,ImageFilter
import numpy as np, math as m, random, subprocess,sys
from pathlib import Path
D=Path.cwd()
A=Image.open(Path(__file__).resolve().parents[1]/'assets/frame-art/legend-v6.webp').convert('RGBA').resize((352,352),Image.Resampling.LANCZOS)
W,H=432,768;CX,CY=216,376
y,x=np.mgrid[-1.78:1.78:H*1j,-1:1:W*1j]
def ease(x):
 x=max(0,min(1,x));return x*x*(3-2*x)
rng_cloud=np.random.default_rng(122)
cloud=np.zeros((H,W))
for size,weight in [(5,.55),(12,.27),(26,.13),(64,.05)]:
 layer=Image.fromarray(rng_cloud.integers(0,255,(2*size,size),dtype='uint8')).resize((W,H),Image.Resampling.BICUBIC)
 cloud+=np.asarray(layer)/255*weight
# The original frame stays whole. Two uneven illumination fronts reveal its ornament.
source=np.asarray(A,dtype=np.float32)/255
edge_distance=np.minimum(np.arange(352),np.arange(351,-1,-1))
soft_edge=np.clip(edge_distance/16,0,1)
alpha=source[:,:,3]*soft_edge[:,None]*soft_edge[None,:]
rgb=source[:,:,:3]
fy,fx=np.mgrid[-1:1:352j,-1:1:352j]
front=np.minimum(np.hypot(.92*(fx+.67),1.1*(fy+.52)),
                 np.hypot(1.08*(fx-.63),.96*(fy-.61)))
front+=.065*np.sin(9*fx+2*fy)+.045*np.sin(16*fy-7*fx)
luma=(rgb@np.array([.22,.71,.07])).astype(np.float32)
normal_y,normal_x=np.gradient(luma)

def ornament(t):
 arrival=ease((t-1.12)/1.85)
 distance=arrival*1.24-.14-front
 reveal=np.clip((distance+.20)/.31,0,1)
 reveal=reveal*reveal*(3-2*reveal)
 reveal+=(1-reveal)*ease((t-2.92)/.16)
 edge=np.exp(-(distance/.085)**2)*reveal
 flare=m.exp(-((t-2.62)/.28)**2)
 sweep=np.exp(-((fx+.49*fy-(t-2.45)*2.6)/.23)**2)*flare
 bevel=np.clip(normal_x*2.1-normal_y*2.9,0,.65)
 gain=.69+.31*arrival+.46*edge+.32*sweep
 lit=rgb*gain[:,:,None]+(edge*.22+sweep*(.27+bevel*.68))[:,:,None]*[1,.69,.34]
 rgba=np.dstack([np.clip(lit,0,1),alpha*reveal])
 layer=Image.fromarray(np.uint8(rgba*255))
 size=round(352*(.88+.12*ease((t-1.06)/2.02)))
 return layer.resize((size,size),Image.Resampling.LANCZOS)

def frame(t):
 fog=np.exp(-((y+.6*x+.28+.19*np.sin(3*x+t*.13))/.55)**2)
 fog*=np.maximum(0,cloud*2.3-.70)**1.6
 b=np.stack([4+20*fog,9+78*fog,20+144*fog],axis=2)
 im=Image.fromarray(np.clip(b,0,255).astype('uint8'));rng=random.Random(98);d=ImageDraw.Draw(im)
 for i in range(370):
  a,c=rng.randrange(W),rng.randrange(H);v=rng.randrange(30,116);d.point((a,c),fill=(v,v+10,v+38))
 light=Image.new('RGB',im.size);g=ImageDraw.Draw(light)
 k=ease((t-.46)/2.25)
 for side in [-1,1]:
  for n in range(11):
   pts=[]
   for j in range(64):
    u=k-(j/63)*.41
    if u<0:continue
    a=side*(u*1.80-.82);px=CX+a*280+6*m.sin(17*u+n*.30)
    py=CY+(107*m.sin(u*5.7+n*.045)+22*m.sin(u*10+n*.11))+n*2.9-19
    pts.append((px,py))
   power=(1-ease((t-2.21)/1.10))*(.45+.55*(n==5))
   if len(pts)>1:g.line(pts,fill=tuple(int(q*power) for q in (244,153+n*4,59)),width=2 if n==5 else 1)
 im=Image.fromarray(np.minimum(255,np.asarray(im,dtype=float)+np.asarray(light)+np.asarray(light.filter(ImageFilter.GaussianBlur(5)),dtype=float)*2.3).astype('uint8')).convert('RGBA')
 crest=ornament(t)
 px,py=CX-crest.width//2,CY-crest.height//2
 halo=Image.new('L',(crest.width+72,crest.height+72))
 halo.paste(crest.getchannel('A'),(36,36))
 halo=halo.filter(ImageFilter.GaussianBlur(11))
 flare=m.exp(-((t-2.62)/.29)**2)
 halo=halo.point(lambda value:int(value*(.10+.24*flare)))
 aura=Image.new('RGBA',halo.size,(255,155,69,0))
 aura.putalpha(halo)
 im.alpha_composite(aura,(px-36,py-36))
 im.alpha_composite(crest,(px,py))
 return im.convert('RGB')
if '--peak' in sys.argv:
 frame(2.62).save(D/'Legend-climax-check.png')
elif '--clip' not in sys.argv:
 sheet=Image.new('RGB',(864,384))
 for i,t in enumerate([.32,1.55,2.50,3.70]):
  img=frame(t);img.save(D/f'legend-art-{i}.png');sheet.paste(img.resize((216,384)),(i*216,0))
 sheet.save(D/'legend-art-sheet.png')
else:
 p=subprocess.Popen(['ffmpeg','-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','432x768','-r','24','-i','-','-c:v','libx264','-profile:v','baseline','-crf','19','-pix_fmt','yuv420p','-movflags','+faststart','-an',str(D/'legend-art.mp4')],stdin=subprocess.PIPE)
 for i in range(108):p.stdin.write(frame(i/24).tobytes())
 p.stdin.close();assert p.wait()==0
