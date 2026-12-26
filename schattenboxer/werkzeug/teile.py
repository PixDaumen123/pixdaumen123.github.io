# Handschuh, Kopfschutz, Hose: eigene Formen
import numpy as np
from skimage.measure import marching_cubes
from scipy.ndimage import gaussian_filter, median_filter, map_coordinates
from scipy.spatial import cKDTree
def smin(a,b,k): h=np.clip(.5+.5*(b-a)/k,0,1); return b*(1-h)+a*h-k*h*(1-h)
def smax(a,b,k): return -smin(-a,-b,k)
def ell(P,c,r):
    q=(P-c)/r;k=np.linalg.norm(q,axis=-1);g=np.linalg.norm(q/r,axis=-1);return k*(k-1)/np.maximum(g,1e-6)
def kapsel(P,a,b,ra,rb):
    a=np.array(a);b=np.array(b);d=b-a;t=np.clip(((P-a)@d)/(d@d),0,1);return np.linalg.norm(P-(a+t[...,None]*d),axis=-1)-(ra+(rb-ra)*t)
def rbox(P,c,h,r):
    q=np.abs(P-c)-(np.array(h)-r);return np.linalg.norm(np.maximum(q,0),axis=-1)+np.minimum(q.max(-1),0)-r
def mc(f,lo,hi,s):
    n=[int(round((h-l)/s))+1 for l,h in zip(lo,hi)];ax=[np.linspace(l,l+(m-1)*s,m) for l,m in zip(lo,n)]
    P=np.stack(np.meshgrid(*ax,indexing='ij'),-1);S=np.empty(n)
    for i in range(0,n[0],16): S[i:i+16]=f(P[i:i+16])
    v,t,_,_=marching_cubes(S,0,spacing=(s,)*3);v=v+np.array(lo)
    # Normalen aus dem Abstandsfeld: ganz glatt
    G=np.stack(np.gradient(gaussian_filter(S,.7),s),-1);u=((v-np.array(lo))/s).T;N=np.stack([map_coordinates(G[...,k],u,order=1) for k in range(3)],-1);N/=np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
    a,b,c=v[t[:,0]],v[t[:,1]],v[t[:,2]]
    if (np.einsum('ij,ij->i',np.cross(b-a,c-a),N[t[:,0]])).mean()<0: t=t[:,::-1]
    return v,t,N
def handschuh():
    """linker Handschuh: +z nach vorn, +y Handrücken, Daumen nach -x, Ursprung am Handgelenk"""
    def f(P):
        P=P/1.08;x,y,z=P[...,0],P[...,1],P[...,2]
        a=ell(P,[0,.010,.080],[.056,.049,.074]);a=smin(a,ell(P,[.001,.010,.120],[.0585,.0535,.047]),.018);a=smin(a,ell(P,[.001,-.031,.106],[.050,.031,.042]),.012)
        a=smin(a,rbox(P,[0,-.006,.028],[.043,.034,.040],.024),.022)
        rad=.0415+.010*np.clip((-z-.01)/.09,0,1);man=np.maximum(np.sqrt(x**2+(y/.92)**2)-rad,np.maximum(z-.03,-z-.098));innen=np.sqrt(x**2+(y/.92)**2)-(rad-.007)
        man=smax(man,-np.maximum(innen,z+.06),.004)
        a=smin(a,man,.016)
        d=kapsel(P,[-.044,-.012,.030],[-.0585,-.022,.098],.0235,.0205);d=smin(d,ell(P,[-.040,-.012,.028],[.026,.026,.030]),.015);a=smin(a,d,.0075)
        # Nähte und Falten
        ring=lambda q,t,b:t*np.exp(-(q/b)**2)
        a=a+ring(z-.004,.0022,.0022)+ring(z+.088,.0016,.0018)
        a=a+ring(y-.004+.10*(z-.08)**2/.08,.0013,.0016)*(z>.02)*(np.abs(x)>.03)
        a=a+.0012*np.sin(z*330+x*60)*np.exp(-((y+.052)/.016)**2)*np.clip((z-.03)/.03,0,1)
        return a*1.08
    v,t,N=mc(f,[-.115,-.085,-.112],[.075,.080,.190],.0036)
    z=v[:,2]/1.08;band=((z<-.018)&(z>-.070)).astype(float);w=np.arctan2(v[:,0],v[:,1])
    uv=np.stack([w/(2*np.pi)*3,v[:,2]/.12],1);farbe=np.stack([1-band,band,np.clip(.55+.45*np.clip((v[:,1]+.07)/.09,0,1),0,1)],1)
    return dict(name='handschuh',pos=v,nor=N,uv=uv,idx=t,farbe=farbe)
def kopfschutz(K,N,mitte,gesicht):
    """K: Punkte der Kopfhaut (Meter), mitte: Kopfmitte, gesicht: dict(y0,y1,b) Öffnung vorn"""
    d=K-mitte;r=np.linalg.norm(d,axis=1);d=d/r[:,None];th=np.arccos(np.clip(d[:,1],-1,1));ph=np.arctan2(d[:,0],d[:,2])
    n=(90,180);G=np.zeros(n);T,Ph=np.meshgrid((np.arange(n[0])+.5)/n[0]*np.pi,(np.arange(n[1])+.5)/n[1]*2*np.pi-np.pi,indexing='ij')
    D=np.stack([np.sin(T)*np.sin(Ph),np.cos(T),np.sin(T)*np.cos(Ph)],-1);dist,i=cKDTree(d).query(D.reshape(-1,3),k=6);G=np.median(r[i],1).reshape(n)
    pad=np.concatenate([G[:,-45:],G,G[:,:45]],1);pad=median_filter(pad,(15,21));pad=gaussian_filter(pad,(4,5));G=pad[:,45:-45]
    def radius(P):
        q=P-mitte;l=np.maximum(np.linalg.norm(q,axis=-1),1e-6);t=np.arccos(np.clip(q[...,1]/l,-1,1));p=np.arctan2(q[...,0],q[...,2]);return l,map_coordinates(G,[t/np.pi*n[0]-.5,(p+np.pi)/(2*np.pi)*n[1]-.5],order=1,mode='grid-wrap')
    ym=(gesicht['y0']+gesicht['y1'])/2;hy=(gesicht['y1']-gesicht['y0'])/2;b=gesicht['b']
    def f(P):
        l,R=radius(P);x,y,z=(P[...,k]-mitte[k] for k in range(3));Y=P[...,1]
        dick=.0215+.0045*np.exp(-((Y-gesicht['y1']-.028)/.026)**2)*(z>0)+.004*np.exp(-((Y-ym+.03)/.03)**2)*np.exp(-((np.abs(x)-.062)/.02)**2)*(z>-.02)
        schale=smax(l-R-dick,R+.0015-l,.004)
        # Öffnung fürs Gesicht: Superellipse nach vorn
        g=((np.abs(x)/b)**2.5+(np.abs(Y-ym)/hy)**2.5)**(1/2.5);auf=(1-g)*min(b,hy);auf=np.where(z>-.01,auf,-1);schale=smax(schale,auf,.011)
        # oben offen, mit zwei Bändern
        o=.047-np.sqrt((x/1.0)**2+((z+.022)/1.12)**2);o=np.where(y>0,o,-1);kappe=smax(schale,o,.010)
        band=np.minimum(np.abs(x)-.011,np.abs(z+.022)-.011);baender=smax(smax(l-R-.0065,R+.001-l,.002),band,.003);baender=np.where(y>.03,baender,1.);h=np.minimum(kappe,baender)
        # unten: Kieferlinie, hinten höher
        unten=gesicht['kiefer']+np.clip(-z,0,.1)*.34+np.clip(z,0,.1)*-.10;h=smax(h,(unten-Y)*.96,.010)
        # Polster-Nähte
        h=h+.0016*np.exp(-((np.abs(x)-.040)/.0018)**2)*(Y>gesicht['y1'])*(z>0)+.0016*np.exp(-((Y-gesicht['y1']-.047)/.0018)**2)*(z>0)
        h=h+.0016*np.exp(-((z+.018+(Y-ym)*.15)/.002)**2)*(Y<gesicht['y1']+.045)
        # Kinnriemen
        rk=np.maximum(np.abs(l-R-.003)-.0016,np.abs(z-.018+(Y-gesicht['kiefer'])*.25)-.009);rk=np.where(Y<gesicht['kiefer']+.012,rk,1.);return np.minimum(h,rk)
    lo=[-.13,gesicht['y0']-.06,mitte[2]-.15];hi=[.13,K[:,1].max()+.04,mitte[2]+.15]
    v,t,Nn=mc(f,lo,hi,.0036);w=np.arctan2(v[:,0]-mitte[0],v[:,2]-mitte[2]);uv=np.stack([w/(2*np.pi)*5,v[:,1]/.12],1)
    riemen=((v[:,1]<gesicht['kiefer']+.004)).astype(float);return dict(name='kopfschutz',pos=v,nor=Nn,uv=uv,idx=t,farbe=np.stack([1-riemen,riemen,np.ones(len(v))],1)),radius
def teile_netz(V,F,W,n):
    """Dreiecke n-mal unterteilen und glätten"""
    T=[]
    for f in F:
        for a in range(1,len(f)-1): T.append([f[0],f[a],f[a+1]])
    T=np.array(T);u,inv=np.unique(T,return_inverse=True);V=V[u];W=W[u];T=inv.reshape(-1,3)
    for _ in range(n):
        E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);e,inv=np.unique(E,axis=0,return_inverse=True);inv=inv.reshape(3,-1);m=len(V)
        V=np.vstack([V,(V[e[:,0]]+V[e[:,1]])/2]);W=np.vstack([W,(W[e[:,0]]+W[e[:,1]])/2]);a,b,c=T.T;ab,bc,ca=(inv+m);T=np.vstack([np.stack(q,1) for q in((a,ab,ca),(ab,b,bc),(ca,bc,c),(ab,bc,ca))])
        V=glatt(V,T,2,.5)
    return V,T,W
def rand(T):
    E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);e,c=np.unique(E,axis=0,return_counts=True);return np.unique(e[c==1])
def glatt(V,T,n,k,fest=None):
    from scipy.sparse import coo_matrix
    i=np.concatenate([T[:,0],T[:,1],T[:,2],T[:,1],T[:,2],T[:,0]]);j=np.concatenate([T[:,1],T[:,2],T[:,0],T[:,0],T[:,1],T[:,2]]);A=coo_matrix((np.ones(len(i)),(i,j)),shape=(len(V),)*2).tocsr();A.data[:]=1;g=np.asarray(A.sum(1)).ravel()
    r=rand(T) if fest is None else fest;V=V.copy()
    for _ in range(n): V2=V+(A@V/g[:,None]-V)*k;V2[r]=V[r];V=V2
    return V
def norm(V,T):
    n=np.zeros_like(V);a,b,c=V[T[:,0]],V[T[:,1]],V[T[:,2]];f=np.cross(b-a,c-a)
    for q in range(3): np.add.at(n,T[:,q],f)
    return n/np.maximum(np.linalg.norm(n,axis=1,keepdims=True),1e-9)
def hose(V,F,W,J,oben,unten,saat=3):
    """V in Metern, F: Flächen der eng anliegenden Hülle. Weite Boxhose mit Falten"""
    F=[[v-1 for v,_ in f] for f in F];ym=lambda f:np.mean([V[v][1] for v in f]);F=[f for f in F if unten-.012<ym(f)<oben+.012]
    P,T,G=teile_netz(V,F,W,2);r=np.random.default_rng(saat);R=rand(T)
    for i in R: P[i,1]=oben if P[i,1]>(oben+unten)/2 else unten
    P=glatt(P,T,6,.5);t=np.clip((oben-P[:,1])/(oben-unten),0,1);N=norm(P,T);seite=np.where(P[:,0]>=0,1,-1);c=np.zeros_like(P)
    schritt=J['schenkelL'][1]-.075;k=np.clip((schritt+.03-P[:,1])/.10,0,1);s=(J['schenkelL'][1]-P[:,1])/(J['schenkelL'][1]-J['wadeL'][1]);bx=J['schenkelL'][0]+s*(J['wadeL'][0]-J['schenkelL'][0]);bz=J['schenkelL'][2]+s*(J['wadeL'][2]-J['schenkelL'][2])
    c[:,0]=seite*bx*k;c[:,1]=P[:,1];c[:,2]=bz;d=P-c;d[:,1]=0;l=np.linalg.norm(d,axis=1);d/=np.maximum(l,1e-6)[:,None];phi=np.arctan2(d[:,0]*seite,d[:,2])
    innen=np.clip(-d[:,0]*seite,0,1)*k
    weit=(.004+.052*t**1.25)*(1-.80*innen);fal=np.zeros(len(P))
    for n,a in((6,1.),(9,.8),(14,.55),(21,.3)):
        q=r.uniform(0,6.28,2);fal+=a*np.cos(n*phi+q[0]+2.2*np.sin(3*t+q[1])+seite*q[1])
    fal=np.tanh(fal*.8);amp=(.0015+.0125*t**1.1)*(1-.75*innen)
    P=P+d*(weit+fal*amp)[:,None];P[:,1]-=.006*fal*t*t;P=glatt(P,T,2,.35)
    # Saum glätten: Randpunkte nur entlang des Randes mitteln
    E=np.sort(np.vstack([T[:,[0,1]],T[:,[1,2]],T[:,[2,0]]]),1);e,cn=np.unique(E,axis=0,return_counts=True);e=e[cn==1]
    for _ in range(8): sm=np.zeros_like(P);an=np.zeros(len(P));np.add.at(sm,e[:,0],P[e[:,1]]);np.add.at(sm,e[:,1],P[e[:,0]]);np.add.at(an,e.ravel(),1);j=an>0;P[j]=P[j]*.5+sm[j]/an[j][:,None]*.5
    P=glatt(P,T,2,.4);N=norm(P,T)
    uv=np.stack([phi/(2*np.pi)*4,P[:,1]*6],1);farbe=np.stack([np.clip((t-.93)/.02,0,1),np.clip(.72+.28*(fal*.5+.5),0,1),t],1)
    return dict(name='hose',pos=P,nor=N,uv=uv,idx=T,w=G,farbe=farbe),t,phi
def bund(P,T,W,oben,hoehe=.048):
    """Hosenbund: Ring um die Taille aus den obersten Punkten"""
    r=[i for i in rand(T) if P[i,1]>oben-.03];p=P[r];m=p.mean(0);a=np.arctan2(p[:,0]-m[0],p[:,2]-m[2]);o=np.argsort(a);a=a[o];q=np.linalg.norm(p[o][:,[0,2]]-m[[0,2]],axis=1);w=W[r][o];n=96
    A=np.linspace(-np.pi,np.pi,n+1);Q=np.interp(A,a,q,period=2*np.pi)+.004;Wn=np.stack([np.interp(A,a,w[:,k],period=2*np.pi) for k in range(w.shape[1])],1);pos=[];uv=[];nor=[];ww=[];Y=np.linspace(0,1,7)
    for v in Y:
        aus=.0045*np.sin(np.pi*v)**.6
        for i,x in enumerate(A): pos.append([m[0]+np.sin(x)*(Q[i]+aus),oben-hoehe*.72+hoehe*v,m[2]+np.cos(x)*(Q[i]+aus)]);uv.append([x/(2*np.pi)+.5,v]);nor.append([np.sin(x),(v-.5)*.5,np.cos(x)]);ww.append(Wn[i])
    idx=[]
    for j in range(len(Y)-1):
        for i in range(n): e=j*(n+1)+i;idx+=[[e,e+1,e+n+1],[e+1,e+n+2,e+n+1]]
    nor=np.array(nor);nor/=np.linalg.norm(nor,axis=1,keepdims=True);return dict(name='bund',pos=np.array(pos),nor=nor,uv=np.array(uv),idx=np.array(idx),w=np.array(ww))
