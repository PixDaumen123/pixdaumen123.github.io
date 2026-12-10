/* Gemeinsame Helfer für alle Themenseiten (Herr Yilmaz) */
(()=>{
const L=window.L={};
const NS='http://www.w3.org/2000/svg';
L.$=(s,r=document)=>r.querySelector(s);
L.$$=(s,r=document)=>[...r.querySelectorAll(s)];
L.gcd=(a,b)=>{a=Math.abs(a);b=Math.abs(b);while(b){[a,b]=[b,a%b]}return a};
L.lcm=(a,b)=>a/L.gcd(a,b)*b;
L.rnd=(a,b)=>a+Math.floor(Math.random()*(b-a+1));
L.rndNZ=(a,b)=>{let v;do v=L.rnd(a,b);while(v===0);return v};
L.pick=a=>a[Math.floor(Math.random()*a.length)];
L.shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
L.round=(x,d=2)=>Math.round(x*10**d)/10**d;
/* Zahl deutsch formatieren: Komma, echtes Minus, schmale Tausenderlücke */
L.fmt=(x,d=2)=>{
  if(!isFinite(x))return '–';
  let v=L.round(x,d);if(Object.is(v,-0)||Math.abs(v)<1e-12)v=0;
  let s=Math.abs(v).toFixed(d);
  if(s.includes('.'))s=s.replace(/0+$/,'').replace(/\.$/,'');
  let [i,f]=s.split('.');
  if(i.length>4)i=i.replace(/\B(?=(\d{3})+(?!\d))/g,' ');
  return (v<0?'−':'')+i+(f?','+f:'');
};
L.sg=x=>x<0?'− '+L.fmt(-x):'+ '+L.fmt(x);  /* für Terme: "+ 3" / "− 3" */
L.fr=(n,d)=>`<span class="fr"><b>${n}</b><b>${d}</b></span>`;
L.frs=(n,d)=>{if(d<0){n=-n;d=-d}const g=L.gcd(n,d)||1;n/=g;d/=g;if(d===1)return L.fmt(n);return (n<0?'−':'')+L.fr(Math.abs(n),d)};
L.mixed=(n,d)=>{const w=Math.floor(n/d),r=n%d;if(!r)return String(w);return (w?w+' ':'')+L.fr(r,d)};
/* Eingabe der Lernenden lesen: 3,5 · 3.5 · −2 · 3/4 · 1 3/4 · 1.234.567 */
L.num=str=>{
  let s=String(str).trim().replace(/[−–]/g,'-').replace(/[  ]/g,' ');
  s=s.replace(/[a-zA-ZäöüÄÖÜß²³°%€\s]+$/,'').replace(/^[=\s]+/,'');
  let m=s.match(/^(-?)(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if(m){const v=+m[2]+ +m[3]/ +m[4];return m[1]?-v:v}
  s=s.replace(/\s+/g,'');
  if(/^-?\d{1,3}(\.\d{3}){2,}$/.test(s))s=s.replace(/\./g,'');
  s=s.replace(',','.');
  m=s.match(/^(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if(m)return +m[2]===0?NaN:+m[1]/ +m[2];
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s)?+s:NaN;
};
L.isReducedFrac=str=>{const m=String(str).replace(/\s/g,'').match(/(\d+)\/(\d+)$/);return !m||L.gcd(+m[1],+m[2])===1};

/* Reiter aus <section data-tab> bauen, mit #hash */
L.tabs=()=>{
  const views=L.$$('section[data-tab]'),nav=L.$('.tabs');if(!nav||!views.length)return;
  nav.innerHTML=views.map(v=>`<button role="tab" data-id="${v.id}">${v.dataset.tab}</button>`).join('');
  const show=id=>{if(!views.some(v=>v.id===id))id=views[0].id;
    views.forEach(v=>{v.hidden=v.id!==id});
    L.$$('button',nav).forEach(b=>b.setAttribute('aria-selected',b.dataset.id===id))};
  nav.onclick=e=>{const b=e.target.closest('button');if(!b)return;history.replaceState(null,'','#'+b.dataset.id);show(b.dataset.id)};
  addEventListener('hashchange',()=>show(location.hash.slice(1)));
  show(location.hash.slice(1));
};

/* Regler verbinden: ids -> Ausgabe aktualisieren + draw() */
L.val=id=>+L.$('#'+id).value;
L.bind=(ids,fn,fmt)=>{ids.forEach(id=>{const el=L.$('#'+id);if(!el)return;
  const o=L.$(`output[for="${id}"]`);
  const up=()=>{if(o)o.textContent=fmt&&fmt[id]?fmt[id](+el.value):L.fmt(+el.value);fn()};
  el.addEventListener('input',up);if(o)o.textContent=fmt&&fmt[id]?fmt[id](+el.value):L.fmt(+el.value)});fn()};

/* Koordinatensystem in echter Pixelgröße */
L.path=(f,X,Y,a,b,W,H,steps)=>{let d='',pen=false,prev=null;const n=steps||Math.max(200,W);
  for(let i=0;i<=n;i++){const x=a+(b-a)*i/n,y=f(x),py=Y(y);
    if(!isFinite(py)||Math.abs(py)>H*4||(prev!==null&&Math.abs(py-prev)>H*1.5)){pen=false;prev=isFinite(py)?py:null;continue}
    d+=(pen?'L':'M')+X(x).toFixed(1)+' '+py.toFixed(1);pen=true;prev=py}
  return d};
L.plot=(el,get)=>{
  const svg=document.createElementNS(NS,'svg');el.appendChild(svg);
  const draw=()=>{const W=el.clientWidth,H=el.clientHeight;if(!W||!H)return;const o=get();
    let [x0,x1]=o.x,[y0,y1]=o.y;
    if(o.equal!==false){const s=Math.min(W/(x1-x0),H/(y1-y0)),cx=(x0+x1)/2,cy=(y0+y1)/2;
      x0=cx-W/s/2;x1=cx+W/s/2;y0=cy-H/s/2;y1=cy+H/s/2}
    const X=x=>(x-x0)/(x1-x0)*W,Y=y=>H-(y-y0)/(y1-y0)*H;
    const step=(r,px)=>{const raw=r/(px/(W<480?46:58)),p=10**Math.floor(Math.log10(raw));return [1,2,5,10].map(m=>m*p).find(v=>v>=raw*0.999)};
    const sx=o.sx||step(x1-x0,W),sy=o.sy||step(y1-y0,H);
    let g='',lb='';
    const ax=Math.min(Math.max(Y(0),0),H),ay=Math.min(Math.max(X(0),0),W);
    const lx=Math.min(Math.max(ax+17,15),H-5),ly=Math.min(Math.max(ay-6,30),W);
    for(let k=Math.ceil(x0/sx);k*sx<=x1;k++){const v=k*sx,px=X(v);g+=`<line class="gl" x1="${px}" y1="0" x2="${px}" y2="${H}"/>`;
      if(k&&px>14&&px<W-14)lb+=`<text class="tk" x="${px}" y="${lx}" text-anchor="middle">${o.xl?o.xl(v):L.fmt(v,3)}</text>`}
    for(let k=Math.ceil(y0/sy);k*sy<=y1;k++){const v=k*sy,py=Y(v);g+=`<line class="gl" x1="0" y1="${py}" x2="${W}" y2="${py}"/>`;
      if(k&&py>12&&py<H-12)lb+=`<text class="tk" x="${ly}" y="${py+4}" text-anchor="end">${o.yl?o.yl(v):L.fmt(v,3)}</text>`}
    g+=`<line class="ax" x1="0" y1="${ax}" x2="${W}" y2="${ax}"/><line class="ax" x1="${ay}" y1="0" x2="${ay}" y2="${H}"/>`;
    g+=`<path class="f-i" d="M${W} ${ax}l-10 -5v10z"/><path class="f-i" d="M${ay} 0l-5 10h10z"/>`;
    g+=`<text x="${W-8}" y="${ax-8}" text-anchor="end" font-weight="800">${o.xn||'x'}</text><text x="${ay+9}" y="16" font-weight="800">${o.yn||'y'}</text>`;
    let fs='';(o.fns||[]).forEach(F=>{fs+=`<path d="${L.path(F.f,X,Y,F.from??x0,F.to??x1,W,H)}" class="f-n ${F.c||'s-b'} ${F.dash?'dash':''}" stroke-width="${F.w||3}" stroke-linejoin="round" stroke-linecap="round" ${F.op?`opacity="${F.op}"`:''}/>`});
    const P={X,Y,W,H,x0,x1,y0,y1};
    svg.setAttribute('viewBox',`0 0 ${W} ${H}`);
    svg.innerHTML=g+lb+(o.under?o.under(P):'')+fs+(o.extra?o.extra(P):'');
    el._P=P};
  new ResizeObserver(draw).observe(el);draw();return {draw,svg,el};
};

/* Freie Zeichnung in echter Pixelgröße: draw(W,H) liefert SVG-Inhalt */
L.fig=(el,draw)=>{const svg=document.createElementNS(NS,'svg');el.appendChild(svg);
  const f=()=>{const W=el.clientWidth,H=el.clientHeight;if(!W||!H)return;svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.innerHTML=draw(W,H)};
  new ResizeObserver(f).observe(el);f();return {draw:f,svg,el}};

/* Ziehen in SVG (Maus und Finger) */
L.pt=(svg,e)=>{const p=svg.createSVGPoint();p.x=e.clientX;p.y=e.clientY;return p.matrixTransform(svg.getScreenCTM().inverse())};
L.drag=(svg,move,end)=>{let id=null;
  svg.addEventListener('pointerdown',e=>{const t=e.target.closest('[data-drag]');if(!t)return;id=t.dataset.drag;
    try{svg.setPointerCapture(e.pointerId)}catch(_){}e.preventDefault();const q=L.pt(svg,e);move(id,q.x,q.y)});
  svg.addEventListener('pointermove',e=>{if(id===null)return;e.preventDefault();const q=L.pt(svg,e);move(id,q.x,q.y)});
  const up=()=>{if(id!==null){id=null;end&&end()}};
  svg.addEventListener('pointerup',up);svg.addEventListener('pointercancel',up)};
L.knob=(id,x,y,cls='f-r',r=13)=>`<circle cx="${x}" cy="${y}" r="${r+12}" class="f-i" fill-opacity="0" data-drag="${id}" style="cursor:grab"/><circle cx="${x}" cy="${y}" r="${r}" class="${cls} s-p drag" stroke-width="3" data-drag="${id}"/>`;
L.arc=(cx,cy,r,a1,a2)=>{/* Winkel in Grad, mathematisch positiv, y nach unten */
  const p=a=>[cx+r*Math.cos(a*Math.PI/180),cy-r*Math.sin(a*Math.PI/180)];let d=((a2-a1)%360+360)%360;
  const [x1,y1]=p(a1),[x2,y2]=p(a1+d);return `M${cx} ${cy}L${x1} ${y1}A${r} ${r} 0 ${d>180?1:0} 0 ${x2} ${y2}Z`};
L.ang=(cx,cy,x,y)=>((Math.atan2(cy-y,x-cx)*180/Math.PI)+360)%360;

/* Kraftpfeil in SVG: Linie mit Spitze, Farbe über s-Klasse (s-r, s-b, ...) */
L.arrow=(x1,y1,x2,y2,cls='s-r',w=4)=>{const dx=x2-x1,dy=y2-y1,l=Math.hypot(dx,dy);if(l<2)return '';
  const ux=dx/l,uy=dy/l,h=Math.min(12+w,l*.7),b=h*.5,bx=x2-ux*h,by=y2-uy*h;
  return `<line x1="${x1}" y1="${y1}" x2="${bx}" y2="${by}" class="${cls}" stroke-width="${w}" stroke-linecap="round"/><path d="M${x2} ${y2}L${bx-uy*b} ${by+ux*b}L${bx+uy*b} ${by-ux*b}Z" class="${cls.replace('s-','f-')}"/>`};

/* Animationsschleife: step(dt in Sekunden); gibt step false zurück, endet sie */
L.loop=step=>{let id=0,last=0;
  const f=t=>{const dt=Math.min(.05,Math.max(0,(t-last)/1000));last=t;if(step(dt)===false){id=0;return}id=requestAnimationFrame(f)};
  return {start(){if(id)return;last=performance.now();id=requestAnimationFrame(f)},stop(){cancelAnimationFrame(id);id=0},get on(){return !!id}}};
/* Messreihe als Linie in L.plot (extra: P=>L.poly(P,[[t,v],...])) */
L.poly=(P,pts,cls='s-b',w=3)=>pts.length<2?'':`<polyline points="${pts.map(p=>P.X(p[0]).toFixed(1)+','+P.Y(p[1]).toFixed(1)).join(' ')}" class="f-n ${cls}" stroke-width="${w}" stroke-linejoin="round" stroke-linecap="round"/>`;
L.TIP_PH='Gib nur die Zahl ein. Komma ist erlaubt, runde sinnvoll.';

/* Rechenweg mit Pfeilen: L.chain([[2,3],{m:'·',k:4},[8,12]])
   Bögen über den Zählern und unter den Nennern zeigen, womit gerechnet wird. */
L.chain=(parts,big)=>{
  const arc=`<svg class="ch-ar" viewBox="0 0 84 20" aria-hidden="true"><path class="ch-p" d="M6 18Q42 -6 78 18"/><path class="ch-h" d="M78 18l-4.4 -8.9M78 18l-9.9 -.6"/></svg>`;
  return `<span class="chain${big?' big':''}">`+parts.map(p=>{
    if(Array.isArray(p))return `<span class="ch-fr">${L.fr(p[0],p[1])}</span>`;
    const t=(p.m===':'?':':'·')+' '+p.k,c=p.m===':'?'kuerz':'erw';
    return `<span class="ch-st ${c}" role="img" aria-label="Zähler und Nenner ${p.m===':'?'geteilt durch':'mal'} ${p.k}"><span class="ch-lb">${t}</span>${arc}<span class="ch-eq">=</span>${arc.replace('ch-ar','ch-ar dn')}<span class="ch-lb">${t}</span></span>`}).join('')+'</span>'};

/* Schulnote aus dem Anteil richtiger Aufgaben (Grenzen in Prozent, hier anpassbar) */
L.SCALE=[[90,1],[75,2],[60,3],[45,4],[20,5],[0,6]];
L.note=(ok,tot)=>{if(!tot)return null;const p=ok/tot*100;return L.SCALE.find(([g])=>p>=g-1e-9)[1]};
L.scoreHTML=(ok,tot)=>{const n=L.note(ok,tot),p=tot?Math.round(ok/tot*100):0;
  return `<span class="sc-t">Richtig: <b>${ok}</b> von <b class="tot">${tot}</b>${tot?` <span class="pc">(${p} %)</span>`:''}</span>`+
    `<span class="grade g${n||0}" title="Notenschlüssel: ${L.SCALE.slice(0,-1).map(([g,x])=>`${x} ab ${g} %`).join(', ')}, sonst 6">Note <b>${n||'–'}</b></span>`+
    `<span class="pbar" aria-hidden="true"><i style="width:${p}%"></i></span>`};

/* Übungsbereich mit zufälligen Aufgaben */
L.practice=(sel,gens)=>{
  const box=typeof sel==='string'?L.$(sel):sel;const list=[].concat(gens);let ok=0,tot=0,cur,done=false,last=-1;
  box.innerHTML=`<div class="ptop"><span class="info">Jede Aufgabe wird neu ausgewürfelt.</span><span class="score" aria-live="polite">${L.scoreHTML(0,0)}</span></div>
  <div class="pq"></div><div class="pa"></div><div class="pfb" aria-live="polite"></div>
  <div class="row"><button class="btn pri pnext" type="button">Nächste Aufgabe →</button></div>`;
  const q=L.$('.pq',box),a=L.$('.pa',box),fb=L.$('.pfb',box),sc=L.$('.score',box),nx=L.$('.pnext',box);
  const finish=(right,extra)=>{done=true;tot++;if(right)ok++;
    sc.innerHTML=L.scoreHTML(ok,tot);
    fb.innerHTML=(right?'<span class="ok">Richtig, super!</span> ':'<span class="no">Leider nicht.</span> ')+(extra||'')+(cur.sol?` <div class="psol">${right?'':'<b>Lösung:</b> '}${cur.sol}</div>`:'');
    nx.focus({preventScroll:true})};
  const next=focus=>{let i;do i=Math.floor(Math.random()*list.length);while(list.length>1&&i===last&&Math.random()<.7);last=i;
    cur=list[i]();box._cur=cur;done=false;q.innerHTML=cur.q;fb.innerHTML='';
    if(cur.choices){a.innerHTML=`<div class="mc">${cur.choices.map((c,i)=>`<button type="button" data-i="${i}">${c}</button>`).join('')}</div>`;
      L.$('.mc',a).onclick=e=>{const b=e.target.closest('button');if(!b||done)return;
        L.$$('.mc button',a).forEach(x=>{if(+x.dataset.i===cur.a)x.classList.add('r')});
        const r=+b.dataset.i===cur.a;if(!r)b.classList.add('w');finish(r)}}
    else{const labels=cur.labels||[''];
      a.innerHTML=`<form class="pin">${labels.map((l,i)=>`<label>${l}<input autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" data-i="${i}" aria-label="${l||'Antwort'}"></label>`).join('')}${cur.unit?`<span class="unit">${cur.unit}</span>`:''}<button class="btn pri">Prüfen</button></form><div class="tip">${cur.tip||'Komma oder Bruch (z. B. 3/4) sind erlaubt.'}</div>`;
      const ins=L.$$('input',a);
      L.$('form',a).onsubmit=e=>{e.preventDefault();if(done)return;const raw=ins.map(x=>x.value),v=raw.map(L.num);
        if(v.some(isNaN)){fb.innerHTML='<span class="no">Bitte gib eine Zahl ein.</span>';return}
        let r;if(cur.check)r=cur.check(v,raw);else{let A=[].concat(cur.a),V=[...v];const tol=cur.tol??1e-6;
          if(cur.unordered){A=[...A].sort((x,y)=>x-y);V.sort((x,y)=>x-y)}
          /* rtol: relative Toleranz (z. B. 0.02 = 2 %) für gerundete Messwerte */
          r=A.every((x,i)=>Math.abs(V[i]-x)<=(cur.rtol?Math.max(Math.abs(x)*cur.rtol,cur.tol??0):tol));
          if(r&&cur.reduced&&!raw.every(L.isReducedFrac)){fb.innerHTML='<span class="no">Fast!</span> Der Wert stimmt, aber du kannst noch kürzen.';return}}
        finish(r)};
      if(focus)ins[0].focus({preventScroll:true})}};
  nx.onclick=()=>next(true);next(false);
};

/* <span data-chain="2/3 ·4 8/12"> im HTML automatisch als Pfeil-Rechenweg zeichnen */
L.chains=(r=document)=>L.$$('[data-chain]',r).forEach(el=>{
  const parts=el.dataset.chain.trim().split(/\s+/).map(t=>{const m=t.match(/^(\d+)\/(\d+)$/);return m?[m[1],m[2]]:{m:t[0]===':'?':':'·',k:t.slice(1)}});
  el.outerHTML=L.chain(parts,el.hasAttribute('data-big'))});
const init=()=>{L.chains();L.tabs()};
document.readyState==='loading'?document.addEventListener('DOMContentLoaded',init):init();
})();
