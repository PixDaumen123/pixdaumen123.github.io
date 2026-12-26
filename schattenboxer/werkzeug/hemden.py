# Hemden der Zuschauer: Schriftzüge entfernen und umfärben
import sys,json,numpy as np
from PIL import Image,ImageDraw
from scipy.ndimage import gaussian_filter,binary_closing,binary_dilation
Z=sys.argv[1];A='/home/claude/mh/deb/usr/share/makehuman/data/clothes/'
AM=['male_casualsuit01','male_casualsuit02','male_casualsuit03','male_casualsuit05','male_elegantsuit01','male_casualsuit04','male_worksuit01','male_casualsuit06','male_casualsuit01','male_casualsuit02','male_casualsuit03'];AF=['female_casualsuit01','female_casualsuit02','female_elegantsuit01','female_casualsuit02','female_elegantsuit01','female_casualsuit01','female_casualsuit02','female_casualsuit01','female_elegantsuit01']
F=[(178,40,38),(34,34,38),(214,206,190),(36,86,62),(92,34,58),(196,132,40),(70,78,92),(150,60,96),(40,60,120),(224,224,226)]
k=0
for i,n in enumerate(AM+AF):
    im=Image.open(f'{A}{n}/{n}_diffuse.png').convert('RGB').resize((1024,1024),Image.LANCZOS)
    if n=='male_casualsuit06':
        d=ImageDraw.Draw(im);W=1024
        for x,y,b,h in((.245,.142,.055,.028),(.532,.158,.105,.045),(.745,.166,.02,.02)): d.ellipse([(x-b)*W,(y-h)*W,(x+b)*W,(y+h)*W],fill=(224,224,224))
    a=np.asarray(im).astype(float);r,g,b=a[...,0],a[...,1],a[...,2];satt=(b>r+55)&(b>g+20)&(b>90)
    if n!='male_worksuit01' and satt.mean()>.08:
        zu=binary_closing(np.pad(satt,40),iterations=28)[40:-40,40:-40];loch=binary_dilation(zu&~satt,iterations=2)&zu;gut=(satt&~loch).astype(float)
        w=gaussian_filter(gut,9)+1e-4;fuell=np.stack([gaussian_filter(a[...,c]*gut,9)/w for c in range(3)],-1);a=np.where(loch[...,None],fuell,a)
        l=(a@[.3,.59,.11])[...,None]/85.;c=np.array(F[k%len(F)]);k+=1;m=gaussian_filter(zu.astype(float),.7)[...,None];a=a*(1-m)+np.clip(l,0,1.35)*c*m
    elif 'elegant' in n and n.startswith('fem') or n=='male_casualsuit02':
        t=[(1,1,1),(.7,.9,1.5),(1.2,1.2,1.2),(.8,1.3,.9),(1.5,1.4,1.1)][i%5];oben=np.zeros((1024,1024,1));a=a*np.array(t)
    Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(f'{Z}anzug_p{i:02d}.webp',quality=86)
