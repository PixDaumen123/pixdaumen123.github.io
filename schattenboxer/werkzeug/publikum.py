# Publikum: 20 verschiedene Menschen als Modelle, daraus werden später kleine Bilder gerendert. Aufruf: publikum.py zielordner
import sys,random
ziel=sys.argv[1];sys.argv=['publikum.py',ziel]
import baue as B
from baue import *
random.seed(11)
M=[('young_lightskinned_male_diffuse',0,'caucasian'),('young_lightskinned_male_diffuse2',0,'caucasian'),('young_darkskinned_male_diffuse',0,'african'),('middleage_lightskinned_male_diffuse',.4,'caucasian'),('middleage_darkskinned_male_diffuse',.4,'african'),('middleage_lightskinned_male_diffuse2',.4,'asian'),('old_lightskinned_male_diffuse',.85,'caucasian'),('young_lightskinned_male_diffuse3',.1,'asian'),('middleage_lightskinned_male_diffuse',.5,'caucasian'),('old_darkskinned_male_diffuse',.8,'african'),('young_lightskinned_male_diffuse2',.2,'caucasian')]
W_=[('young_lightskinned_female_diffuse',0,'caucasian'),('young_darkskinned_female_diffuse',0,'african'),('middleage_lightskinned_female_diffuse',.4,'caucasian'),('young_lightskinned_female_diffuse2',.1,'asian'),('old_lightskinned_female_diffuse',.8,'caucasian'),('middleage_darkskinned_female_diffuse',.4,'african'),('young_lightskinned_female_diffuse3',.1,'caucasian'),('middleage_lightskinned_female_diffuse2',.5,'asian'),('young_lightskinned_female_diffuse',.2,'caucasian')]
HM=['short01','short02','short04','short03','short04','short01','short02','short04','short01','afro01','short03'];HF=['long01','afro01','bob01','bob02','short02','braid01','ponytail01','bob02','long01']
AM=['male_casualsuit01','male_casualsuit02','male_casualsuit03','male_casualsuit05','male_elegantsuit01','male_casualsuit04','male_worksuit01','male_casualsuit06','male_casualsuit01','male_casualsuit02','male_casualsuit03'];AF=['female_casualsuit01','female_casualsuit02','female_elegantsuit01','female_casualsuit02','female_elegantsuit01','female_casualsuit01','female_casualsuit02','female_casualsuit01','female_elegantsuit01']
F=[(.5,.42,.34),(1.6,1.2,.8),(.45,.4,.38),(.9,.8,.7),(.4,.36,.34),(.6,.5,.45),(1.9,1.85,1.8),(.5,.45,.4),(1.2,.8,.5),(1.3,1.3,1.3),(.8,.6,.45)]
P={}
for i,(h,a,r) in enumerate(M): P[f'p{i:02d}']=dict(g='male',m=dict(muskel=.45+.3*random.random(),gewicht=.45+.3*random.random(),alter=a,rasse={r:1.}),extra=eu([('mouth-corner-puller',.6*random.random())]),haut=h,haar=HM[i],haarfarbe=F[i],anzug=AM[i])
for i,(h,a,r) in enumerate(W_): P[f'p{i+11:02d}']=dict(g='female',m=dict(muskel=.45,gewicht=.42+.25*random.random(),alter=a,rasse={r:1.}),extra=eu([('mouth-corner-puller',.6*random.random())]),haut=h,haar=HF[i],haarfarbe=F[(i*3+1)%11],anzug=AF[i])
for n,f in P.items():
    f.update(haende=True,braue='eyebrow001');baue(n,f);bild(f"{A}skins/textures/{f['haut']}.png",f'haut_{n}.webp',1024);bild(f"{A}skins/textures/{f['haut']}.png",f'haut_{n}_n.webp',8,farbe=(0,0,0))
    Image.new('RGB',(8,8),(128,128,255)).save(Z+f'haut_{n}_n.webp')
    bild(f"{A}eyebrows/eyebrow001/eyebrow001.png",f'braue_{n}.webp',256,alpha=True);q=f"{A}hair/{f['haar']}/";d=[x for x in os.listdir(q) if x.endswith('_diffuse.png')][0];bild(q+d,f'haar_{n}.webp',1024,farbe=f['haarfarbe'],alpha=True)
    q=f"{A}clothes/{f['anzug']}/{f['anzug']}";bild(q+'_diffuse.png',f'anzug_{n}.webp',1024,alpha=False)
    if os.path.exists(q+'_normal.png'): bild(q+'_normal.png',f'anzug_{n}_n.webp',512)
    else: Image.new('RGB',(8,8),(128,128,255)).save(Z+f'anzug_{n}_n.webp')
json.dump({n:f['g'] for n,f in P.items()},open(Z+'publikum.json','w'))
