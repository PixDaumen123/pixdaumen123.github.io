import numpy as np, json, re, os
D='/home/claude/mh/makehuman-master/makehuman/data/'; A='/home/claude/mh/deb/usr/share/makehuman/data/'
def lade_obj(p):
    V=[];T=[];F={};g='_'
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': T.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f': F.setdefault(g,[]).append([[int(y) if y else 0 for y in (x.split('/')+['0','0'])[:2]] for x in s[1:]])
    return np.array(V),np.array(T),F
V0,T0,F0=lade_obj(D+'3dobjs/base.obj')
def ziel(p):
    i=[];d=[]
    for l in open(D+'targets/'+p+'.target',encoding='utf8',errors='ignore'):
        if l[0]=='#' or not l.strip(): continue
        s=l.split(); i.append(int(s[0])); d.append([float(x) for x in s[1:4]])
    return np.array(i,int),np.array(d,float).reshape(-1,3)
def forme(rezept):
    V=V0.copy()
    for p,w in rezept:
        i,d=ziel(p); np.add.at(V,i,d*w)
    return V
def makro(g,muskel=.5,gewicht=.5,alter=0.,rasse={'caucasian':1.},hoehe=0.,ideal=0.):
    """muskel/gewicht 0..1 (0.5 = Durchschnitt), alter 0=jung 1=alt, hoehe -1..1"""
    def zwei(x,n): return [(n[0],1-2*x),(n[1],2*x)] if x<.5 else [(n[1],2-2*x),(n[2],2*x-1)]
    M=zwei(muskel,['minmuscle','averagemuscle','maxmuscle']);W=zwei(gewicht,['minweight','averageweight','maxweight']);R=[]
    for a,wa in (('young',1-alter),('old',alter)):
        if wa<=0: continue
        for r,wr in rasse.items(): R.append((f'macrodetails/{r}-{g}-{a}',wa*wr))
        for m,wm in M:
            for w,ww in W:
                k=wa*wm*ww
                if k<=1e-4: continue
                R.append((f'macrodetails/universal-{g}-{a}-{m}-{w}',k))
                if hoehe: R.append((f'macrodetails/height/{g}-{a}-{m}-{w}-{"max" if hoehe>0 else "min"}height',k*abs(hoehe)))
                if ideal:
                    q=f'macrodetails/proportions/{g}-{a}-{m}-{w}-idealproportions'
                    if os.path.exists(D+'targets/'+q+'.target'): R.append((q,k*ideal))
    return R
# --- Skelett ---
rig=json.load(open(D+'rigs/default.mhskel')); wj=json.load(open(D+'rigs/default_weights.mhw'))['weights']
KN=['huefte','bauch','rumpf','brust','hals','kopf']+[n+s for s in 'LR' for n in ('schluessel','oberarm','oberarmB','unterarm','unterarmB','hand','schenkel','wade','fuss')]
ELTERN={'huefte':None,'bauch':'huefte','rumpf':'bauch','brust':'rumpf','hals':'brust','kopf':'hals'}
QUELLE={'huefte':'root','bauch':'spine05','rumpf':'spine03','brust':'spine02','hals':'neck01','kopf':'head'}
for s in 'LR':
    ELTERN|={'schluessel'+s:'brust','oberarm'+s:'schluessel'+s,'oberarmB'+s:'oberarm'+s,'unterarm'+s:'oberarmB'+s,'unterarmB'+s:'unterarm'+s,'hand'+s:'unterarmB'+s,'schenkel'+s:'huefte','wade'+s:'schenkel'+s,'fuss'+s:'wade'+s}
    QUELLE|={'schluessel'+s:'clavicle.'+s,'oberarm'+s:'upperarm01.'+s,'oberarmB'+s:'upperarm02.'+s,'unterarm'+s:'lowerarm01.'+s,'unterarmB'+s:'lowerarm02.'+s,'hand'+s:'wrist.'+s,'schenkel'+s:'upperleg01.'+s,'wade'+s:'lowerleg01.'+s,'fuss'+s:'foot.'+s}
def zu(b):
    s=b[-1] if b[-2]=='.' else ''; n=b[:-2] if s else b
    if n in('root','pelvis'): return 'huefte'
    if n in('spine05','spine04'): return 'bauch'
    if n=='spine03': return 'rumpf'
    if n in('spine02','spine01','breast'): return 'brust'
    if n in('neck01','neck02','neck03'): return 'hals'
    if n in('clavicle','shoulder01'): return 'schluessel'+s
    if n=='upperarm01': return 'oberarm'+s
    if n=='upperarm02': return 'oberarmB'+s
    if n=='lowerarm01': return 'unterarm'+s
    if n=='lowerarm02': return 'unterarmB'+s
    if n=='wrist' or n.startswith(('finger','metacarpal')): return 'hand'+s
    if n.startswith('upperleg'): return 'schenkel'+s
    if n.startswith('lowerleg'): return 'wade'+s
    if n=='foot' or n.startswith('toe'): return 'fuss'+s
    return 'kopf'
W0=np.zeros((len(V0),len(KN)))
for b,l in wj.items():
    a=np.array(l,dtype=float)
    if len(a): np.add.at(W0,(a[:,0].astype(int),KN.index(zu(b))),a[:,1])
W0/=np.maximum(W0.sum(1,keepdims=True),1e-9); W0[W0.sum(1)<.5]=0; W0[W0.sum(1)<.5,KN.index('kopf')]=1
def gelenke(V):
    J=rig['joints'];B=rig['bones'];o={k:V[J[B[QUELLE[k]]['head']]].mean(0) for k in KN}
    o['kopfende']=V[J[B['head']['tail']]].mean(0)
    for s in 'LR': o['handende'+s]=V[J[B['finger3-1.'+s]['head']]].mean(0); o['fussende'+s]=V[J[B['toe1-1.'+s]['head']]].mean(0)
    return o
# --- angepasste Teile (Kleidung, Haare, Augen) ---
def lade_npz(p):
    z=np.load(p);n=z['nfaces'] if 0 else None;F=[]
    for v,t in zip(z['fvert'],z['fuvs']):
        e=[[int(a)+1,int(b)+1] for a,b in zip(v,t)]
        if e[3]==e[0] or e[3]==e[2]: e=e[:3]
        F.append(e)
    return z['coord'].astype(float),z['texco'].astype(float),{'_':F}
def lade_mhclo(p):
    R=[];S={};lies=False;obj=None;loesche=[]
    for l in open(p,encoding='utf8',errors='ignore'):
        s=l.split()
        if not s or s[0]=='#': continue
        if s[0]=='obj_file': obj=s[1]
        elif s[0] in('x_scale','y_scale','z_scale'): S[s[0][0]]=(int(s[1]),int(s[2]),float(s[3]))
        elif s[0]=='verts': lies='v'
        elif s[0]=='delete_verts': lies='d'
        elif lies=='v' and re.match(r'^-?\d+$',s[0]):
            if len(s)==1: R.append([int(s[0])]*3+[1,0,0,0,0,0])
            else: R.append([int(x) for x in s[:3]]+[float(x) for x in s[3:9]])
        elif lies=='d':
            t=l.replace('-',' - ').split();i=0
            while i<len(t):
                if i+2<len(t) and t[i+1]=='-': loesche+=range(int(t[i]),int(t[i+2])+1);i+=3
                else: loesche.append(int(t[i]));i+=1
        else: pass
    R=np.array(R,float); q=os.path.join(os.path.dirname(p),obj); Vo,To,Fo=lade_obj(q) if os.path.exists(q) else lade_npz(q[:-4]+'.npz')
    return dict(i=R[:,:3].astype(int),w=R[:,3:6],d=R[:,6:9],S=S,V=Vo,T=To,F=[f for g in Fo.values() for f in g],loesche=loesche)
def passe(c,V):
    k=np.ones(3)
    for a,n in enumerate('xyz'):
        if n in c['S']: i,j,q=c['S'][n]; k[a]=abs(V[i][a]-V[j][a])/q
    return (V[c['i']]*c['w'][:,:,None]).sum(1)+c['d']*k
def gewichte(c):
    w=(W0[c['i']]*np.clip(c['w'],0,None)[:,:,None]).sum(1); return w/np.maximum(w.sum(1,keepdims=True),1e-9)
# --- Netz mit eigenen Ecken je UV ---
def netz(F,V,T,W=None,morph=()):
    k={};idx=[];ecken=[]
    for f in F:
        e=[]
        for v,t in f:
            q=(v-1,t-1)
            if q not in k: k[q]=len(ecken);ecken.append(q)
            e.append(k[q])
        for a in range(1,len(e)-1): idx.append([e[0],e[a],e[a+1]])
    ecken=np.array(ecken);idx=np.array(idx)
    # Normalen über die ursprünglichen Punkte, damit UV-Nähte nicht sichtbar werden
    def normalen(V):
        n=np.zeros_like(V);tri=ecken[idx][:,:,0];a,b,c=V[tri[:,0]],V[tri[:,1]],V[tri[:,2]];fn=np.cross(b-a,c-a)
        for q in range(3): np.add.at(n,tri[:,q],fn)
        return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
    N=normalen(V)
    m=dict(pos=V[ecken[:,0]],nor=N[ecken[:,0]],uv=T[ecken[:,1]] if len(T) else np.zeros((len(ecken),2)),idx=idx,quell=ecken[:,0])
    if W is not None: m['w']=W[ecken[:,0]]
    return m
def rund4(W):
    i=np.argsort(-W,axis=1)[:,:4];w=np.take_along_axis(W,i,1);w=w/w.sum(1,keepdims=True);q=np.floor(w*255+.5);q[:,0]+=255-q.sum(1);return i.astype(np.uint8),np.clip(q,0,255).astype(np.uint8)
def schreibe(pfad,teile,extra):
    """teile: Liste von dict(name,pos,nor,uv,idx,w?,morph?{name:delta},farbe?)"""
    puffer=b'';kopf=dict(extra);kopf['teile']=[]
    def dazu(a):
        nonlocal puffer
        while len(puffer)%4: puffer+=b'\0'
        o=len(puffer);puffer+=a.tobytes();return [o,a.size,a.dtype.str[1:]]
    for t in teile:
        lo=t['pos'].min(0);hi=t['pos'].max(0);sp=np.maximum(hi-lo,1e-6)
        e=dict(name=t['name'],lo=[round(float(x),6) for x in lo],sp=[round(float(x),6) for x in sp],n=len(t['pos']))
        p=np.round((t['pos']-lo)/sp*65535).astype(np.uint16);e['pos']=dazu(np.hstack([p,np.zeros((len(p),1),np.uint16)]))
        e['nor']=dazu(np.hstack([np.round(t['nor']*127).astype(np.int8),np.zeros((len(p),1),np.int8)]))
        u=t['uv'];ulo=u.min(0);us=np.maximum(u.max(0)-ulo,1e-6);e['ulo']=[float(x) for x in ulo];e['usp']=[float(x) for x in us];e['uv']=dazu(np.round((u-ulo)/us*65535).astype(np.uint16))
        e['idx']=dazu(t['idx'].astype(np.uint16 if len(p)<65536 else np.uint32).ravel())
        if 'w' in t: i,w=rund4(t['w']);e['si']=dazu(i);e['sw']=dazu(w)
        if 'farbe' in t: e['farbe']=dazu(np.round(np.clip(t['farbe'],0,1)*255).astype(np.uint8))
        if t.get('morph'):
            e['morph']={}
            for n,d in t['morph'].items():
                j=np.where(np.abs(d).max(1)>1e-5)[0];mx=float(np.abs(d).max()) or 1;e['morph'][n]=[mx,dazu(j.astype(np.uint16 if len(p)<65536 else np.uint32)),dazu(np.round(d[j]/mx*32767).astype(np.int16))]
        kopf['teile'].append(e)
    j=json.dumps(kopf,separators=(',',':')).encode();j+=b' '*((4-(len(j)+8)%4)%4)
    open(pfad,'wb').write(b'BOX1'+np.uint32(len(j)).tobytes()+j+puffer);return len(j)+len(puffer)+8
