#!/usr/bin/env python3
"""Original procedural vector artwork. Inkscape -> RGBA WebP. No network or source assets."""
from pathlib import Path
import math, random, subprocess, tempfile
from PIL import Image, ImageDraw, ImageFont
import argparse

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'assets/frame-art'
C=(256,240)
NAMES=[
('spark','Искра',1,'#24151b','#84371d','#eb8a40','#ffdeb0','#ff6834'),
('silver','Серебряный знак',1,'#17212b','#526b83','#b6c7d7','#f4faff','#89c7ec'),
('neon','Неоновый импульс',1,'#180f2e','#5e3a9d','#a880f5','#f6d5ff','#5df4ee'),
('zombie','Зомби-режим',1,'#172416','#486b35','#a0b76a','#e5f4bc','#8fff42'),
('frost','Ледяной боец',1,'#122b3e','#3979a3','#96dbea','#e7fdff','#56d9ff'),
('gold','Золотая корона',2,'#2d1d1b','#a6682e','#e7bb67','#fff0bc','#ffbf4a'),
('royal','Королевская печать',2,'#321523','#934246','#e4ae59','#ffedb3','#fa666e'),
('prism','Призма',2,'#1c1738','#6b4db2','#a3acfa','#fff1ff','#8dfff0'),
('moon','Ночной дозор',2,'#111a31','#364d77','#9baacb','#eeeef8','#a5baff'),
('storm','Гроза событий',2,'#12253a','#375eaf','#87acff','#e1efff','#4baeff'),
('undead','Повелитель нежити',2,'#201528','#65436d','#c1afba','#efe4d5','#ba8cff'),
('tester','Лучшему тестировщику',2,'#20202b','#786044','#d4b96e','#fff0c1','#c4a4ff'),
('legend','Легенда союза',3,'#211731','#825b40','#f0c470','#fff5d5','#ffbd68'),
('aurora','Северное сияние',3,'#122f35','#356e7c','#93e0ca','#e8fded','#a9fef2'),
('titan','Титан союза',3,'#20232b','#67686c','#b9bec5','#fff1dc','#ff9957'),
('test','Божественная',3,'#231530','#744f96','#d4b8ff','#fff2dd','#ffcf7e')
]
def P(a,r):
 t=math.radians(a-90);return (C[0]+math.cos(t)*r,C[1]+math.sin(t)*r)
def f(x):return f'{x:.2f}'
def xy(p):return f(p[0])+','+f(p[1])
def pts(points):return ' '.join(xy(p) for p in points)
def loc(a,r,offset):
 p=P(a,r);q=math.radians(a);return (p[0]+math.cos(q)*offset,p[1]+math.sin(q)*offset)
def chain(points):return 'M'+' L'.join(xy(p) for p in points)
def loop(points):return chain(points)+'Z'
def rgb(h):return tuple(int(h[i:i+2],16) for i in (1,3,5))
def mix(a,b,t):
 return '#'+''.join(f'{round(x+(y-x)*t):02x}' for x,y in zip(rgb(a),rgb(b)))
def arc(a,b,r):
 p,q=P(a,r),P(b,r);return f'M{xy(p)} A{r},{r} 0 {int(b-a>180)} 1 {xy(q)}'
class Frame:
 def __init__(self,id,tier,d,m,l,h,c):
  self.id=id;self.tier=tier;self.d=d;self.m=m;self.l=l;self.h=h;self.c=c;self.elements=[];self.rng=random.Random(id);self.alt='#a57bdf' if id in ['legend','test','prism','tester'] else '#62a9cb'
 def add(self,s):self.elements.append(s)
 def poly(self,p,fill='url(#metal)',stroke=None,w=1.2,opacity=1):
  self.add(f'<polygon points="{pts(p)}" fill="{fill}" stroke="{stroke or self.d}" stroke-width="{w}" stroke-linejoin="round" opacity="{opacity}"/>')
 def path(self,p,fill='none',stroke=None,w=2,opacity=1,extra=''):
  self.add(f'<path d="{p}" fill="{fill}" stroke="{stroke or self.h}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="{opacity}" {extra}/>')
 def line(self,p,stroke=None,w=2,opacity=1):self.path(chain(p),'none',stroke,w,opacity)
 def circle(self,p,r,fill='url(#core)',Stroke=None,w=1):
  self.add(f'<circle cx="{f(p[0])}" cy="{f(p[1])}" r="{r}" fill="{fill}" stroke="{Stroke or self.d}" stroke-width="{w}"/>')
 def arc(self,a,b,r,c,w,op=1):self.path(arc(a,b,r),'none',c,w,op)
 def crystal(self,a,base,tip,width,lean=0,fill='url(#glass)', accent=None):
  # Six-plane asymmetric gemstone: skin edges and one bright specular ridge.
  root1=loc(a,base,-width*.30);root2=loc(a,base,width*.30)
  L=loc(a,base+(tip-base)*.45,-width*.55);R=loc(a,base+(tip-base)*.37,width*.53)
  apex=loc(a,tip,lean);ridge=loc(a,base+(tip-base)*.55,lean*.32)
  self.poly([root1,L,apex,R,root2],fill,self.d,2.1)
  self.poly([root1,L,apex,ridge],'url(#lightPlane)',self.h,.75)
  self.poly([ridge,apex,R,root2],'url(#shadowPlane)',self.m,.85)
  self.poly([root1,ridge,root2],'url(#facet)',self.d,.8)
  self.line([L,apex,ridge],accent or self.h,1.3,.82);self.line([root1,ridge],self.h,.7,.5)
 def plate(self,a,base,tip,width,lean=0):
  p=[loc(a,base,-width*.43),loc(a,base+10,-width*.55),loc(a,tip-12,-width*.30),loc(a,tip,lean),loc(a,tip-7,width*.34),loc(a,base+8,width*.52),loc(a,base,width*.37)]
  self.poly(p,'url(#metal)',self.d,3)
  self.poly([p[1],p[2],p[3],loc(a,tip-18,lean*.5),loc(a,base+16,-width*.18)],'url(#lightPlane)',self.l,1)
  self.poly([p[3],p[4],p[5],loc(a,base+12,width*.2),loc(a,tip-18,lean*.5)],'url(#shadowPlane)',self.d,1)
  self.line([p[1],p[2],p[3]],self.h,1.4,.74)
 def feather(self,a,base,tip,w,lean):
  A=loc(a,base,-w*.22);B=loc(a,base+20,-w*.46);D=loc(a,tip,lean);E=loc(a,base+(tip-base)*.48,w*.52);F=loc(a,base,w*.24)
  self.path(f'M{xy(A)} Q{xy(B)} {xy(D)} Q{xy(E)} {xy(F)}Z','url(#metal)',self.d,2)
  self.path(f'M{xy(A)} Q{xy(loc(a,base+(tip-base)*.56,lean*.2))} {xy(D)}','none',self.h,1.6,.9)
  for k in (.30,.52,.70):
   r=base+(tip-base)*k
   self.line([loc(a,r,lean*k),loc(a,r-9,lean*k-w*.25)],self.d,1.4,.9)
 def bolt(self,a,r,size=6):
  p=P(a,r);self.circle(p,size+1,self.d,self.m,1);self.circle(p,size,'url(#metal)',self.d,1)
  self.line([(p[0]-size*.56,p[1]+size*.30),(p[0]+size*.56,p[1]-size*.30)],self.d,1.5)
 def diamond(self,a,r,size=10,color=None):
  p=P(a,r);points=[(p[0],p[1]-size),(p[0]+size*.76,p[1]),(p[0],p[1]+size),(p[0]-size*.76,p[1])]
  self.poly(points,color or 'url(#glass)',self.d,1.6);self.poly([points[0],points[3],p,points[1]],'url(#lightPlane)',self.h,.7);self.line([points[0],p,points[2]],self.h,.7,.6)
 def crest(self,kind):
  # Bottom insignia stays outside avatar aperture; actual icon is geometry, not a font/emoji.
  x,y=256,442 if self.tier==1 else 452
  points=[(x-27,y-18),(x,y-33),(x+27,y-18),(x+25,y+12),(x,y+34),(x-25,y+12)]
  self.poly([(a+2,b+4) for a,b in points],self.d,self.d,3)
  self.poly(points,'url(#metal)',self.d,3)
  self.poly([(x-22,y-15),(x,y-26),(x+22,y-15),(x+19,y+10),(x,y+27),(x-19,y+10)],self.d,self.h,1.6)
  self.add(f'<g transform="translate({x} {y})">')
  S=self.h;A=self.c
  if kind=='flame':
   self.path('M-3 -18C-15 -4 -14 10 0 16C13 13 16 1 4 -14Q8 -1 0 2Z','url(#core)',S,1)
  elif kind=='star':
   self.poly([(0,-17),(4,-4),(15,0),(4,4),(0,17),(-4,4),(-15,0),(-4,-4)],'url(#glass)',S,1)
  elif kind=='crown':
   self.poly([(-16,-11),(-7,-3),(0,-15),(8,-3),(16,-11),(12,11),(-12,11)],'url(#metal)',S,1.6)
   self.line([(-11,5),(11,5)],self.d,1.6)
  elif kind=='lightning':
   self.poly([(4,-18),(-12,3),(-1,3),(-5,17),(14,-6),(3,-6)],'url(#core)',S,1)
  elif kind=='snow':
   for j in range(6):
    q=math.radians(j*60); v=(math.cos(q),math.sin(q));self.line([(0,0),(v[0]*15,v[1]*15)],S,2)
   self.circle((0,0),4,A,S,1)
  elif kind=='hazard':
   self.circle((0,0),4,A,S,1)
   for j in range(3):
    q=math.radians(j*120-90);p=(math.cos(q)*9,math.sin(q)*9);self.circle(p,6,'none',A,2.8)
  elif kind=='moon':
   self.path('M5 -17A17 17 0 1 0 15 11A14 14 0 0 1 5 -17Z','url(#metal)',S,1)
  elif kind=='gem':
   self.poly([(0,-17),(12,-4),(8,9),(0,18),(-8,9),(-12,-4)],'url(#glass)',S,1)
   self.line([(0,-17),(0,18)],S,1.1);self.line([(-12,-4),(12,-4)],S,1.1)
  elif kind=='shield':
   self.path('M0 -16L14 -9V0Q12 10 0 17Q-12 10 -14 0V-9Z','url(#metal)',S,1)
   self.line([(0,-11),(0,10)],self.d,2)
  elif kind=='bug':
   self.circle((0,0),8,'url(#metal)',S,1);self.line([(0,-14),(0,10)],self.d,2)
   for j in (-7,0,7):
    self.line([(-7,j),(-14,j-3)],S,2);self.line([(7,j),(14,j-3)],S,2)
  elif kind=='eye':
   self.path('M-17 0Q0 -17 17 0Q0 17 -17 0Z','none',S,2);self.circle((0,0),5,'url(#core)',S,1)
  elif kind=='sun':
   for j in range(8):
    q=math.radians(j*45);self.line([(8*math.cos(q),8*math.sin(q)),(16*math.cos(q),16*math.sin(q))],S,2.4)
   self.circle((0,0),7,'url(#core)',S,1.2)
  self.add('</g>')
 def shell(self,n,rad=187,shape=0,segments=12):
  # Closed dark silhouette with a precisely shared circular aperture.
  def r(a):
   t=math.radians(a)
   if shape==1:return rad+8*math.cos(t*4)+4*math.cos(t*8)
   if shape==2:return rad+10*math.cos(t*6)+3*math.sin(t*3)
   if shape==3:return rad+11*math.cos(t*3)+5*math.sin(t*7)
   if shape==4:return rad+4*math.cos(t*2)+7*math.sin(t*5)
   return rad+4*math.cos(t*n)
  outer=[P(a,r(a)) for a in range(0,360,3)]
  inner=[P(a,132) for a in range(359,-1,-3)]
  self.path(loop(outer)+loop(inner),self.d,self.d,5,1,'fill-rule="evenodd"')
  self.path(loop(outer)+loop(inner),'url(#metal)',self.m,1.4,1,'fill-rule="evenodd"')
  # Different edge profiles per segment plus three machined radial bevel planes.
  step=360/segments
  for i in range(segments):
   a=i*step+1.6;b=(i+1)*step-1.6;c=(a+b)/2
   p=[P(a,139),P(a,r(a)-8),P(c,r(c)-3),P(b,r(b)-8),P(b,139),P(c,136)]
   self.poly(p,'url(#facet)' if i%2 else 'url(#metal)',self.d,1.9)
   self.poly([p[0],p[1],p[2],P(c,151)],'url(#lightPlane)',self.l,.6)
   self.poly([p[2],p[3],p[4],P(c,151)],'url(#shadowPlane)',self.d,.75)
   self.line([p[1],p[2],p[3]],self.h,1.3,.9)
   self.arc(a+3,b-3,146,self.h,1.4,.75)
   # engraving: parallel etched lines and dark notch, visible at high resolution.
   if i%2==0:
    self.line([P(c-4,156),P(c,161),P(c+4,156)],self.d,1.8,.85)
    self.line([P(c-3,163),P(c,167),P(c+3,163)],self.h,1,.6)
  # Thick inset rim with shadow, narrow reflected white edge, and dark center.
  for radius,weight,col,opacity in [(139,7,self.d,1),(136,5,self.m,1),(134,2,self.h,.97),(141,1,self.l,.85)]:
   self.add(f'<circle cx="256" cy="240" r="{radius}" fill="none" stroke="{col}" stroke-width="{weight}" opacity="{opacity}"/>')
  self.arc(295,425,136,self.h,2.5,.9);self.arc(110,220,140,self.c,1.7,.65)
 def ornament_arc(self,a,b,r):
  for i in range(2):
   self.arc(a+i*3,b-i*3,r+i*6,self.h if i==0 else self.c,1.6 if i==0 else 1,.75)
 def build(self):
  id=self.id
  # Atmosphere outside metal: sparing, static and original. No opaque canvas.
  for a in range(0,360,30):
   self.arc(a+2,a+20,202+self.tier*4,self.c,1.5,.27)
  if id=='spark':
   for i,a in enumerate([20,62,107,153,206,253,300,340]):self.crystal(a,173,225 if i%2 else 240,30,(-1)**i*15)
   self.shell(8,178,3,10)
   for a in [8,98,188,278]:
    self.path(chain([P(a,175),loc(a,195,-10),loc(a,190,4),P(a+8,218)]),'none',self.c,4,.9)
   self.crest('flame')
  elif id=='silver':
   for a in [305,325,345,15,35,55,115,135,225,245]:self.feather(a,166,224,29,-10 if a>180 else 10)
   self.shell(8,176,1,8)
   for a in [45,135,225,315]:self.bolt(a,168,5)
   self.crystal(0,171,228,27);self.crest('star')
  elif id=='neon':
   for a in range(0,360,60):
    self.plate(a,171,220,28,8);self.line([P(a+6,200),P(a+15,226),P(a+38,226)],self.c,3,.9);self.circle(P(a+38,226),3,self.h,self.c)
    self.arc(a+23,a+46,211,self.alt,3,.8)
   self.shell(6,178,2,12)
   for a in [30,90,150,210,270,330]:self.diamond(a,170,7,self.c)
   self.crest('lightning')
  elif id=='zombie':
   for a in [30,78,130,220,280,333]:
    self.crystal(a,174,230,30,-12)
    self.circle(P(a+9,195),9,'url(#glass)',self.d,2);self.circle(P(a+9,195),4,self.c,self.h)
   self.shell(5,178,4,10)
   for a in range(0,360,45):
    p=P(a,160);self.circle(p,4,self.d,self.c,1.5);self.line([P(a,166),P(a+5,175),P(a+8,169)],self.c,1.6)
   self.crest('hazard')
  elif id=='frost':
   for i,a in enumerate([0,31,66,100,145,225,264,298,331]):
    self.crystal(a,170,235 if i%2==0 else 215,29,(-1)**i*9)
    self.crystal(a+8,176,215,16,6)
   self.shell(8,177,1,12)
   for a in [0,90,180,270]:
    self.line([P(a,166),P(a,201)],self.h,2);self.line([P(a-7,189),P(a,201),P(a+7,189)],self.h,1.7)
   self.crest('snow')
  elif id=='gold':
   for a in [285,307,329,31,53,75,105,125,235,255]:self.feather(a,169,224,32,12 if a<180 else -12)
   self.shell(8,183,1,10)
   for a in [-36,-18,0,18,36]:self.crystal(a,177,228 if a else 239,32,0)
   for a in [60,120,240,300]:self.diamond(a,170,10)
   self.crest('crown')
  elif id=='royal':
   for a in [55,105,255,305]:
    self.plate(a,175,227,35,12 if a<180 else -12)
    self.ornament_arc(a-16,a+16,207)
   self.shell(8,185,3,12)
   for a in [0,90,270]:self.diamond(a,174,13,self.c)
   for a in range(30,360,60):
    p=P(a,160);self.path(f'M{xy(P(a-8,157))} Q{xy(P(a+9,189))} {xy(P(a+8,157))}','none',self.h,2.2,.95);self.circle(p,3,self.c,self.h)
   self.crest('shield')
  elif id=='prism':
   for i,a in enumerate(range(8,360,36)):
    col=['#c5a5ff','#90feed','#fca9fa','#95baff'][i%4]
    self.crystal(a,172,226+(i%3)*7,34,(-1)**i*12,'url(#glass)',col)
    self.crystal(a+11,177,216,17,5,'url(#spectrum)',col)
   self.shell(10,184,2,14)
   for a in range(0,360,45):self.diamond(a,170,12,'url(#spectrum)')
   self.crest('gem')
  elif id=='moon':
   for a in [300,326,350,10,34,60,134,226]:self.plate(a,176,224,26,10 if a<180 else -10)
   self.ornament_arc(230,325,216);self.ornament_arc(35,130,222)
   self.shell(8,182,1,10)
   for a in [25,75,120,240,285,335]:self.diamond(a,171,7)
   self.add('<g transform="translate(256 47)">');self.path('M-5 -26A26 26 0 1 0 22 17A22 22 0 0 1 -5 -26Z','url(#metal)',self.h,1.6);self.add('</g>')
   self.crest('moon')
  elif id=='storm':
   for i,a in enumerate([0,50,100,147,213,260,307]):
    self.plate(a,178,232,33,(-1)**i*10)
    path=[loc(a,177,-13),loc(a,203,-7),loc(a,193,6),loc(a,233,10)]
    self.line(path,self.c,7,.25);self.line(path,self.h,2,.95)
   self.shell(8,183,2,12)
   for a in range(0,360,60):self.diamond(a,170,10,self.c)
   self.crest('lightning')
  elif id=='undead':
   for a in [15,45,95,137,223,265,315,345]:
    self.feather(a,171,229,26,-15 if a>180 else 15)
    self.crystal(a+5,180,218,16,-7)
   self.shell(8,183,3,10)
   for a in range(0,360,45):
    self.path(chain([P(a-5,158),P(a,171),P(a+5,159),P(a,153)]),'none',self.c,2.4,.8)
   self.crest('hazard')
  elif id=='tester':
   for a in range(0,360,45):
    self.plate(a,173,211,39);self.bolt(a,210,7)
    self.arc(a+12,a+30,212,self.c,2.0,.8)
   self.shell(8,184,1,8)
   for a in [0,90,180,270]:self.diamond(a,168,13,self.c)
   self.crest('bug')
  elif id=='legend':
   for i,a in enumerate([294,309,324,339,354,6,21,36,51,66,114,132,228,246]):
    self.feather(a,171,237 if i%3==0 else 224,36,-15 if a>180 else 15)
   self.shell(10,191,1,14)
   for a in [-29,-14,0,14,29]:self.crystal(a,184,239 if a==0 else 226,27)
   for a in [60,120,240,300]:self.diamond(a,177,13,'url(#spectrum)')
   self.ornament_arc(252,330,225);self.ornament_arc(30,108,225)
   self.crest('sun')
  elif id=='aurora':
   for i,a in enumerate([18,48,80,112,148,212,248,280,312,342]):
    self.crystal(a,174,227+(i%3)*6,36,(-1)**i*13,'url(#spectrum)',self.h)
   for a in [45,125,225,305]:
    self.path(f'M{xy(P(a-28,207))} Q{xy(P(a,248))} {xy(P(a+33,199))}','none',self.c,6,.45)
    self.path(f'M{xy(P(a-28,212))} Q{xy(P(a,253))} {xy(P(a+33,204))}','none',self.h,1.6,.85)
   self.shell(8,189,4,12)
   for a in range(0,360,30):self.diamond(a,172,8,'url(#spectrum)')
   self.crest('sun')
  elif id=='titan':
   for a in range(0,360,45):
    self.plate(a,178,234,43,0);self.bolt(a,222,9)
   self.shell(8,192,1,8)
   for a in range(0,360,45):
    self.bolt(a+11,170,8);self.bolt(a-11,170,8)
    for k in (-8,-1,6):self.line([loc(a+k,178,-3),loc(a+k,188,3)],self.c,4,.95)
   self.crest('shield')
  elif id=='test':
   for i,a in enumerate([278,300,322,344,16,38,60,82,120,240]):
    self.feather(a,176,236,36,(-1)**i*13);self.crystal(a+7,179,222,22,-9,'url(#spectrum)')
   self.shell(10,193,2,14)
   for a in [-35,-18,0,18,35]:self.crystal(a,182,245 if a==0 else 231,37,0,'url(#spectrum)')
   for a in range(45,360,45):self.diamond(a,175,13,'url(#spectrum)')
   self.ornament_arc(235,325,230);self.ornament_arc(35,125,230)
   self.crest('eye')
  # Static pinpoints: visual depth without runtime GPU filters.
  for j in range(18+self.tier*8):
   a=self.rng.uniform(0,360);r=self.rng.uniform(152,215);p=P(a,r)
   if not (10<p[0]<502 and 8<p[1]<490):continue
   self.circle(p,self.rng.choice([.65,.85,1.15]),self.h,'none',0)
  return self.svg()
 def svg(self):
  def grad(id,stops,xy1=('0%','0%'),xy2=('80%','100%')):
   return f'<linearGradient id="{id}" x1="{xy1[0]}" y1="{xy1[1]}" x2="{xy2[0]}" y2="{xy2[1]}">'+''.join(f'<stop offset="{o}" stop-color="{c}"/>' for o,c in stops)+'</linearGradient>'
  defs=''.join([
   grad('metal',[('0%',self.d),('12%',self.m),('28%',self.h),('39%',self.l),('50%',self.d),('61%',self.m),('81%',self.l),('91%',self.h),('100%',self.d)]),
   grad('facet',[('0%',self.h),('20%',self.l),('44%',self.m),('48%',self.d),('70%',self.l),('100%',self.m)],('0%','0%'),('100%','40%')),
   grad('lightPlane',[('0%',self.h),('20%',mix(self.h,self.l,.35)),('61%',self.l),('91%',self.m),('100%',self.d)]),
   grad('shadowPlane',[('0%',self.l),('25%',self.m),('68%',self.d),('90%',self.m),('100%',self.d)]),
   grad('glass',[('0%',self.h),('15%',self.c),('40%',self.l),('42%',self.h),('62%',self.m),('88%',self.c),('100%',self.d)],('0%','0%'),('100%','70%')),
   grad('spectrum',[('0%',self.h),('22%',self.c),('43%',self.alt),('55%',self.l),('68%',self.h),('83%',self.m),('100%',self.c)]),
   f'<radialGradient id="core" cx="30%" cy="24%"><stop stop-color="{self.h}"/><stop offset=".3" stop-color="{self.c}"/><stop offset=".75" stop-color="{self.m}"/><stop offset="1" stop-color="{self.d}"/></radialGradient>',
   '<mask id="opening"><rect width="512" height="512" fill="white"/><circle cx="256" cy="240" r="130.5" fill="black"/></mask>'
  ])
  return '<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><defs>'+defs+'</defs><g mask="url(#opening)">'+''.join(self.elements)+'</g></svg>'
def generate(preview=None):
 OUT.mkdir(exist_ok=True,parents=True)
 with tempfile.TemporaryDirectory() as td:
  for id,label,tier,d,m,l,h,c in NAMES:
   vector=Path(td)/f'{id}.svg';png=Path(td)/f'{id}.png'
   vector.write_text(Frame(id,tier,d,m,l,h,c).build(),encoding='utf8')
   subprocess.run(['inkscape',str(vector),'--export-filename='+str(png),'--export-width=768','--export-height=768'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
   im=Image.open(png).convert('RGBA');im.save(OUT/f'{id}-v7.webp','WEBP',quality=91,method=6,alpha_quality=100)
 if preview:
  W,H=1200,1328;canvas=Image.new('RGB',(W,H),'#111823');draw=ImageDraw.Draw(canvas)
  title=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',28)
  font=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',17)
  draw.text((W/2,22),'SYNDICATE  /  FRAME COLLECTION  ·  VII',font=title,fill='#e8d8c8',anchor='mm')
  for i,(id,label,tier,*_) in enumerate(NAMES):
   x=i%4*300;y=i//4*320+48
   draw.rounded_rectangle((x+7,y+6,x+293,y+312),radius=15,fill='#19232f',outline='#354350',width=1)
   im=Image.open(OUT/f'{id}-v7.webp').convert('RGBA');im.thumbnail((265,265));px=x+(300-im.width)//2;py=y+8
   # Avatar aperture left empty to show actual transparency.
   canvas.paste(im,(px,py),im)
   draw.text((x+150,y+278),label,font=font,fill='#f2e9df',anchor='mm')
   draw.text((x+150,y+298),['','ОБЫЧНАЯ','РЕДКАЯ','ЛЕГЕНДАРНАЯ'][tier],font=font,fill='#9ab4c5',anchor='mm')
  canvas.save(preview)
if __name__=='__main__':
 p=argparse.ArgumentParser();p.add_argument('--preview');a=p.parse_args();generate(a.preview)
