import sys;sys.path.insert(0,'.')
from mh import *
from teile import *
from PIL import Image,ImageFilter,ImageDraw
Z=sys.argv[1] if len(sys.argv)>1 else '/home/claude/pixdaumen123.github.io/schattenboxer/figuren/';os.makedirs(Z,exist_ok=True)
C=lambda n:lade_mhclo(f'{A}{n}/{n.split("/")[-1]}.mhclo')
def bild(p,z,g,farbe=None,q=82,alpha=False,entsaettigen=0,hell=1.):
    im=Image.open(p).convert('RGBA' if alpha else 'RGB')
    if im.size[0]!=g: im=im.resize((g,int(im.size[1]*g/im.size[0])),Image.LANCZOS)
    a=np.asarray(im).astype(float);c=a[...,:3]
    if entsaettigen: l=(c@[.3,.59,.11])[...,None];c=c+(l-c)*entsaettigen
    if farbe is not None: c=c*np.array(farbe)
    a[...,:3]=np.clip(c*hell,0,255);im=Image.fromarray(a.astype(np.uint8));im.save(Z+z,quality=q,method=6);return z
def haut(p,z,g=2048):
    """Hautbild plus Feinrelief (Poren, Falten) aus dem Bild selbst"""
    im=Image.open(p).convert('RGB');d=ImageDraw.Draw(im);w=im.size[0];d.rectangle([int(w*.955),int(w*.80),w,w],fill=im.getpixel((int(w*.93),int(w*.98))));im.resize((g,g),Image.LANCZOS).save(Z+z+'.webp',quality=84,method=6)
    l=np.asarray(im.convert('L').resize((1024,1024),Image.LANCZOS)).astype(float);h=l-gaussian_filter(l,7);h=np.clip(h,-14,14);h=gaussian_filter(h,.6);gx,gy=np.gradient(h,axis=1),np.gradient(h,axis=0);n=np.stack([-gx*.07,gy*.07,np.ones_like(l)],-1);n/=np.linalg.norm(n,axis=-1,keepdims=True)
    Image.fromarray(np.round(n*127.5+127.5).astype(np.uint8)).save(Z+z+'_n.webp',quality=80,method=6)
AUSDRUCK={'lid':[('eye-left-closure',1),('eye-right-closure',1)],'schmerz':[('eye-left-closure',.62),('eye-right-closure',.62),('eyebrows-left-down',.9),('eyebrows-right-down',.9),('mouth-retraction',.7),('mouth-part-later',.5),('nose-compression',.7)],'auf':[('mouth-open',.75)]}
eu=lambda l,k=1:[('expression/units/caucasian/'+n,w*k) for n,w in l]
FIG={
 'kalle':dict(g='male',m=dict(muskel=.62,gewicht=.60,alter=.10,hoehe=.05,ideal=.3),extra=[('head/head-round',.5)]+eu([('mouth-corner-puller',.45),('eyebrows-left-up',.3),('eyebrows-right-up',.3)]),haut='young_lightskinned_male_diffuse2',auge='blue',haar='short04',braue='eyebrow003',haarfarbe=(2.5,1.75,1.15)),
 'rosa':dict(g='female',m=dict(muskel=.72,gewicht=.50,alter=.05,rasse={'african':.8,'caucasian':.2},ideal=.6),extra=eu([('eyebrows-left-down',.35),('eyebrows-right-down',.35),('mouth-compression',.4)]),haut='young_darkskinned_female_diffuse',auge='brown',haar='ponytail01',braue='eyebrow006',haarfarbe=(.30,.27,.28),oben='female_sportsuit01'),
 'don':dict(g='male',m=dict(muskel=1.,gewicht=.52,alter=.25,hoehe=.22,ideal=.5),extra=[('head/head-square',.7)]+eu([('eyebrows-left-down',.8),('eyebrows-right-down',.8),('mouth-depression',.35),('nose-compression',.3)]),haut='middleage_lightskinned_male_diffuse',auge='grey',braue='eyebrow009'),
 'trainer':dict(g='male',m=dict(muskel=.6,gewicht=.62,alter=.45,rasse={'african':1.}),extra=eu([('mouth-corner-puller',.5)]),haut='middleage_darkskinned_male_diffuse',auge='brown',braue='eyebrow012',anzug='male_casualsuit04'),
 'mann':dict(g='male',m=dict(muskel=.72,gewicht=.52,alter=.05,ideal=.3),extra=[],haut='young_lightskinned_male_diffuse3',auge='brown',braue='eyebrow001',schutz=True,oben='male_casualsuit06'),
 'frau':dict(g='female',m=dict(muskel=.66,gewicht=.50,alter=.05,ideal=.4),extra=[],haut='young_lightskinned_female_diffuse',auge='brown',braue='eyebrow006',schutz=True,oben='male_casualsuit06'),
}
def baue(name,f):
    R=makro(f['g'],**f['m'])+f['extra'];V=forme(R);morph={k:forme(R+eu(l))-V for k,l in AUSDRUCK.items()}
    kv=np.unique([v-1 for q in F0['body'] for v,_ in q]);boden=V[kv,1].min();M=lambda X:(X-[0,boden,0])/10;P=M(V);J={k:(v-[0,boden,0])/10 for k,v in gelenke(V).items()}
    weg=np.zeros(len(V),bool);T=[];gross=P[kv,1].max()
    k_=lambda n:W0[:,[KN.index(x) for x in n]].sum(1)
    if not f.get('haende'): weg|=(k_(['handL','handR'])>.55)
    def teil(n,c,sieb=None,starr=False,mo=False,**e):
        p=M(passe(c,V));w=gewichte(c);F=c['F'] if sieb is None else [q for q in c['F'] if sieb(p[[v-1 for v,_ in q]],w[[v-1 for v,_ in q]])]
        m=netz(F,p,c['T'],w);m.update(name=n,**e)
        if mo: m['morph']={k:((passe(c,V+d)-passe(c,V))/10)[m['quell']] for k,d in morph.items()}
        T.append(m);return m
    # Kleidung
    arme=[KN.index(x+s) for s in 'LR' for x in('oberarm','oberarmB','unterarm','unterarmB','hand')];oben=J['huefte'][1]+.045 if f['g']=='male' else J['huefte'][1]+.055
    if 'anzug' in f:
        c=C('clothes/'+f['anzug']);teil('anzug',c);weg[c['loesche']]=True
    else:
        unten=J['wadeL'][1]+.075;h,t,phi=hose(P,F0['helper-tights'],W0,J,oben,unten);T.append(h);T.append(bund(h['pos'],h['idx'],h['w'],oben))
        bein=k_(['huefte','schenkelL','schenkelR','bauch','wadeL','wadeR'])>.6;weg|=bein&(P[:,1]<oben-.035)&(P[:,1]>unten+.05)
    if 'oben' in f:
        c=C('clothes/'+f['oben'])
        aermel=lambda q:(lambda u:u[0]>.70 and u[1]<.44 if f['oben'].startswith('female_sport') else u[0]>.70)(np.mean([c['T'][t-1] for _,t in q],0))
        c['F']=[q for q in c['F'] if not aermel(q)]
        if f['oben'].startswith('female_sport'): s=lambda p,w:p[:,1].mean()>J['bauch'][1]+.02
        else: s=lambda p,w:p[:,1].mean()>oben-.10 and w[:,[KN.index('schenkelL'),KN.index('schenkelR')]].sum(1).mean()<.30
        m=teil('oberteil',c,s)
        if not f['oben'].startswith('female_sport'):     # Hemd in die Hose, etwas enger als das T-Shirt
            y=m['pos'][:,1];nah,i=cKDTree(P[kv]).query(m['pos']);k=np.clip((oben+.05-y)/.07,0,1)[:,None]*.85;ziel_=P[kv][i];n=m['nor'];m['pos']=m['pos']*(1-k)+(ziel_+n*.004)*k
        d=cKDTree(m['pos']).query(P)[0];kante=cKDTree(m['pos'][rand(np.unique(m['quell'],return_inverse=True)[1][m['idx']])] if 0 else m['pos'][np.isin(np.unique(m['quell'],return_inverse=True)[1],rand(np.unique(m['quell'],return_inverse=True)[1][m['idx']]))]).query(P)[0];weg|=(d<.022)&(kante>.045)&(k_(['brust','rumpf','bauch','huefte'])>.75)&(P[:,1]<J['schluesselL'][1]-.02)
    c=C('clothes/shoes06');teil('schuhe',c);weg[c['loesche']]=True
    # Kopf
    for n,p in(('augen','eyes/high-poly'),('brauen','eyebrows/'+f['braue']),('wimpern','eyelashes/eyelashes02')): teil(n,C(p),mo=n!='augen')
    if 'haar' in f: c=C('hair/'+f['haar']);teil('haar',c)
    info=dict(name=name,gelenke={k:[round(float(x),5) for x in v] for k,v in J.items()},eltern=ELTERN,knochen=KN,groesse=float(gross),schutz=bool(f.get('schutz')))
    auge=(P[[v-1 for q in F0['helper-l-eye'] for v,_ in q]].mean(0));info['auge']=[float(x) for x in auge]
    if f.get('schutz'):
        kopf=kv[(W0[kv,KN.index('kopf')]>.6)];ye=auge[1];Hm=.188;g=dict(y1=ye+.335*Hm,y0=ye-.508*Hm,b=.0625,kiefer=ye-.100)
        mitte=np.array([0,ye+.035,P[kopf][:,2].mean()-.004]);ks,rad=kopfschutz(P[kopf],None,mitte,g);T.append(ks)
        l,Rr=rad(P[kopf]);ohr=kopf[(l>Rr+.0025)&(np.abs(P[kopf][:,0])>.055)&(P[kopf][:,2]<auge[2]-.03)];weg[ohr]=True
        info['foto']=dict(b=2*g['b']/.862,h=Hm,oben=ye+.431*Hm,z=float(auge[2]))
    F=[q for q in F0['body'] if not any(weg[v-1] for v,_ in q)]
    m=netz(F,P,T0,W0);m['name']='haut';m['morph']={k:(d/10)[m['quell']] for k,d in morph.items()};T.insert(0,m)
    if f.get('schutz'):
        # Glatte Gesichtsfläche für ein eigenes Foto: Nase und Lippen des Modells sollen nicht durch das Foto stechen
        ft=info['foto'];Q=m['pos'];tri=Q[m['idx']];N=220;x0,x1=-.075,.075;y1=ft['oben']+.01;y0=y1-ft['h']-.03;H_=np.full((N,N),-9.);gx=lambda x:(x-x0)/(x1-x0)*(N-1);gy=lambda y:(y-y0)/(y1-y0)*(N-1)
        for u in np.linspace(0,1,7):
            for v in np.linspace(0,1-u,7):
                q=tri[:,0]*(1-u-v)+tri[:,1]*u+tri[:,2]*v;i,j=np.round(gx(q[:,0])).astype(int),np.round(gy(q[:,1])).astype(int);ok=(i>=0)&(i<N)&(j>=0)&(j<N)&(q[:,2]>ft['z']-.09);np.maximum.at(H_,(i[ok],j[ok]),q[ok,2])
        da=(H_>-5).astype(float);w=gaussian_filter(da,11)+1e-6;G_=gaussian_filter(np.where(da>0,H_,0),11)/w
        i,j=np.clip(np.round(gx(Q[:,0])),0,N-1).astype(int),np.clip(np.round(gy(Q[:,1])),0,N-1).astype(int);h=G_[i,j]-.001
        e=np.hypot(Q[:,0]/(ft['b']*.5),(Q[:,1]-(ft['oben']-ft['h']*.51))/(ft['h']*.5));k=1-np.clip((e-.78)/.24,0,1);k=k*k*(3-2*k)*(Q[:,2]>h-.055)
        d=np.zeros_like(Q);d[:,2]=(h-Q[:,2])*k;m['morph']['glatt']=d
    # Unterarme für die eigene Sicht
    if f.get('schutz'):
        ar=k_(['unterarmL','unterarmBL','handL'])>.5;H=[q for q in F0['body'] if all(ar[v-1] for v,_ in q) and not any(k_(['handL'])[v-1]>.55 for v,_ in q)];u=netz(H,P,T0)
        # nur der linke Arm, Ursprung am Handgelenk, +z zur Faust, +y Handrücken: für die eigene Sicht
        if name=='mann':
            h_=J['handL'];z=h_-J['unterarmL'];z=z/np.linalg.norm(z);y=np.array([0,.3,-1.]);y-=z*(y@z);y/=np.linalg.norm(y);x=np.cross(y,z);R=np.stack([x,y,z]);schreibe(Z+'arm.box',[dict(name='arm',pos=(u['pos']-h_)@R.T,nor=u['nor']@R.T,uv=u['uv'],idx=u['idx'])],{})
    n=schreibe(Z+name+'.box',T,info);print(name,f'{gross:.2f} m',n//1024,'KB',{t['name']:len(t['idx']) for t in T})
if __name__=='__main__':
    FIG['testm']=dict(g='male',m=dict(muskel=.5,gewicht=.62,alter=.3),extra=[],haut='middleage_lightskinned_male_diffuse',auge='brown',haar='short04',braue='eyebrow001',haarfarbe=(1.3,1,.8),anzug='male_casualsuit04',haende=True)
    FIG['testf']=dict(g='female',m=dict(muskel=.45,gewicht=.5,alter=.1),extra=[],haut='young_lightskinned_female_diffuse',auge='brown',haar='ponytail01',braue='eyebrow006',haarfarbe=(.8,.7,.6),anzug='female_casualsuit01',haende=True)
    nur=[a for a in sys.argv[2:] if a[0]!='-'] or [n for n in FIG if not n.startswith('test')]
    for n in nur: baue(n,FIG[n])
    h=handschuh();schreibe(Z+'handschuh.box',[h],{})
    if '--ohnebilder' in sys.argv: sys.exit()
    for n in nur: haut(f"{A}skins/textures/{FIG[n]['haut']}.png",'haut_'+n)
    K=A+'clothes/'
    for a in('blue','brown','grey'): bild(f'{A}eyes/materials/{a}_eye.png',f'auge_{a}.webp',512,alpha=True)
    for n in nur:
        f=FIG[n];bild(f"{A}eyebrows/{f['braue']}/{f['braue']}.png",f'braue_{n}.webp',512,alpha=True)
        if 'haar' in f: q=f"{A}hair/{f['haar']}/";d=[x for x in os.listdir(q) if x.endswith('_diffuse.png')][0];bild(q+d,f'haar_{n}.webp',1024,farbe=f['haarfarbe'],alpha=True)
    bild(A+'eyelashes/eyelashes02/eyelashes02.png','wimpern.webp',512,alpha=True)
    bild(K+'shoes06/shoes06_diffuse.png','schuhe.webp',1024,entsaettigen=.95,hell=.55)
    def flicken(im,z,q,r,feder=14):
        m=Image.new('L',im.size,0);ImageDraw.Draw(m).ellipse([z[0]-r[0],z[1]-r[1],z[0]+r[0],z[1]+r[1]],fill=255);m=m.filter(ImageFilter.GaussianBlur(feder));v=im.transform(im.size,Image.AFFINE,(1,0,q[0]-z[0],0,1,q[1]-z[1]));im.paste(v,(0,0),m)
    h=Image.open(K+'male_casualsuit06/male_casualsuit06_diffuse.png').convert('RGB');W=2048;d=ImageDraw.Draw(h)
    for x,y,b,k in((.245,.142,.055,.028),(.532,.158,.105,.045),(.745,.166,.02,.02)): d.ellipse([(x-b)*W,(y-k)*W,(x+b)*W,(y+k)*W],fill=(224,224,224))
    ao=np.asarray(Image.open(K+'male_casualsuit06/male_casualsuit06_ao.png').convert('L').resize((W,W))).astype(float)/255;Image.fromarray(np.clip(np.asarray(h).astype(float)*1.08*(.45+.55*ao)[...,None],0,255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS).save(Z+'hemd.webp',quality=84,method=6)
    h=Image.open(K+'male_casualsuit04/male_casualsuit04_diffuse.png').convert('RGB');flicken(h,(.558*W,.166*W),(.165*W,.180*W),(.068*W,.068*W))
    a=np.asarray(h).astype(float);oben_=np.zeros((W,W,1));oben_[:int(W*.40)]=1;l=(a@[.3,.59,.11])[...,None];blau=(a[...,2:3]>a[...,0:1]+25);a=np.where((oben_>0)&blau,l*.42+6,a);a=np.where((oben_>0)&~blau,l*1.0+20,a);h=Image.fromarray(np.clip(a,0,255).astype(np.uint8))
    from PIL import ImageFont
    d=ImageDraw.Draw(h);fo=ImageFont.truetype('/home/claude/bau/modell/bowlby.ttf',92);d.text((.558*W,.150*W),'TRAINER',font=fo,fill=(228,226,218),anchor='mm');ao=np.asarray(Image.open(K+'male_casualsuit04/male_casualsuit04_ao.png').convert('L').resize((W,W))).astype(float)/255;Image.fromarray(np.clip(np.asarray(h).astype(float)*(.5+.5*ao)[...,None],0,255).astype(np.uint8)).resize((1024,1024),Image.LANCZOS).save(Z+'anzug.webp',quality=84,method=6)
    bild(K+'male_casualsuit06/male_casualsuit06_normal.png','hemd_n.webp',1024)
    bild(K+'male_casualsuit04/male_casualsuit04_normal.png','anzug_n.webp',1024)
    bild(K+'female_sportsuit01/female_sportsuit01_diffuse.png','sport.webp',1024,entsaettigen=1,hell=2.0);bild(K+'female_sportsuit01/female_sportsuit01_normal.png','sport_n.webp',1024)
