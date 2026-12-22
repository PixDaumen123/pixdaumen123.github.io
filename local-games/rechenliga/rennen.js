import {kisteSvg,streifen,KISTE} from './grafik.js';
import {TOPICS,GRADE_TOPICS,makeTask,fmt,fr,S,DUELL_STUFE,aufgabenSeed,duellThemen} from './tasks.js';
import {$,$$,esc,lies,merke} from './api.js';
import {ICON} from './grafik.js';
// ---------- Ton ----------
let ac;export const ton=k=>{if(!lies('ton',true))return;try{ac=ac||new(window.AudioContext||window.webkitAudioContext)();ac.resume();let t=ac.currentTime;
  for(const[f,d]of{ja:[[660,.05],[990,.09]],nein:[[170,.16]],tick:[[440,.07]],los:[[880,.22]],ziel:[[523,.1],[659,.1],[784,.1],[1047,.28]]}[k]){const o=ac.createOscillator(),g=ac.createGain();o.type=k==='nein'?'sawtooth':'triangle';o.frequency.value=f;g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(k==='nein'?.06:.16,t+.012);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d+.03);t+=d*.85}}catch{}};
const bild=svg=>new Promise(f=>{const b=new Image();b.onload=()=>f(b);b.onerror=()=>f(null);b.src='data:image/svg+xml;utf8,'+encodeURIComponent(svg.includes('xmlns=')?svg:svg.replace('<svg ','<svg xmlns="http://www.w3.org/2000/svg" '))});
const mitMass=(s,b,h)=>s.replace('<svg ',`<svg width="${b}" height="${h}" `);
let speicher={};
const lade=async(k,svg)=>speicher[k]||(speicher[k]=await bild(svg));

// opt: {ich, umg, start:{id,seed,duell,gegen}|null, ziel(erg), abbruch()}
export async function rennen(o){
  const {ich,umg,start}=o,el=document.createElement('div');el.id='rennen';
  const gegner=start?.gegen?{n:start.gegen.name,p:start.gegen.punkte,t:start.gegen.tier}:ich.rekord>0&&!start?.duell?{n:'Dein Rekord',p:ich.rekord,t:ich.tier,geist:1}:null;
  el.innerHTML=`<div class="strecke"><canvas aria-hidden="true"></canvas><div class="anzeige"><button class="rund" id="aus" aria-label="Runde beenden">${ICON.zu}</button><button class="rund" id="ton" aria-label="Ton an oder aus"></button><div class="stand ende z" id="stand" aria-label="Punkte">0</div></div></div>
   <div class="uhr"><i></i></div><div class="feld"><div class="aufgabe" id="aufgabe"><div class="zaehler">3</div></div><div id="eingabe"></div></div>`;
  document.body.append(el);document.body.style.overflow='hidden';
  const tk=()=>$('#ton',el).innerHTML=lies('ton',true)?ICON.ton:ICON.stumm;tk();$('#ton',el).onclick=()=>{merke('ton',!lies('ton',true));tk()};
  const cv=$('canvas',el),x=cv.getContext('2d'),W=streifen(umg);
  const [hinten,vorn,wagen,gw]=await Promise.all([lade('h'+umg.jahr+umg.zeit,W.hinten),lade('v'+umg.jahr+umg.zeit,W.vorn),lade('k'+ich.tier+ich.name,mitMass(kisteSvg(ich.tier,ich.name.split(' ').pop()),320,280)),gegner&&lade('g'+gegner.t+gegner.n,mitMass(kisteSvg(gegner.t,'','',gegner.geist?'#8a98a0':undefined),320,280))]);
  let B,H,D;const mass=()=>{const r=cv.getBoundingClientRect();D=Math.min(2,devicePixelRatio||1);B=r.width;H=r.height;cv.width=B*D;cv.height=H*D};mass();addEventListener('resize',mass);
  // ---------- Zustand ----------
  const seed=start?start.seed:Math.floor(Math.random()*2**32),duell=!!start?.duell,themen=duell?duellThemen(seed,ich.stufe,120):null;
  let punkte=0,gesamt=0,serie=0,log=[],a=null,ein='',zu=true,t0=0,beginn=0,fertig=false,weg=0,tempo=0,schub=0,abst=0,ruck=0,letzt=performance.now(),frei=[];
  const ids=GRADE_TOPICS[ich.stufe],gew=ids.map(id=>{const s=ich.themen?.[id];if(!s||s[1]<5)return 1.4;const q=s[0]/s[1];return q<.7?2.2:q<.85?1.3:.8});
  let vorher='';const waehle=()=>{if(duell)return themen[gesamt];for(;;){let r=Math.random()*gew.reduce((p,q)=>p+q,0),i=0;while((r-=gew[i])>0&&i<ids.length-1)i++;if(ids[i]!==vorher||Math.random()<.3)return vorher=ids[i]}};
  const rad=(cx,cy,r)=>{x.save();x.translate(cx,cy);x.rotate(weg/22);x.fillStyle='#e9dcc3';x.beginPath();x.arc(0,0,r*.66,0,7);x.fill();x.strokeStyle='#8a6a45';x.lineWidth=r*.2;for(let i=0;i<3;i++){x.rotate(Math.PI/3);x.beginPath();x.moveTo(-r*.6,0);x.lineTo(r*.6,0);x.stroke()}x.fillStyle='#23262f';x.beginPath();x.arc(0,0,r*.2,0,7);x.fill();x.restore()};
  const kiste=(b,px,unten,g,al=1)=>{if(!b)return;const h=g*140/160,py=unten-h;x.globalAlpha=al;x.fillStyle='#0f322c2e';x.beginPath();x.ellipse(px+g/2,unten-g*.045,g*.45,g*.045,0,0,7);x.fill();x.drawImage(b,px,py,g,h);const k=g/160;rad(px+36*k,py+122*k,15*k);rad(px+126*k,py+122*k,15*k);x.globalAlpha=1};
  const zeichne=jetzt=>{const dt=Math.min(.05,(jetzt-letzt)/1000);letzt=jetzt;const faehrt=beginn&&!fertig;schub*=Math.pow(.18,dt);ruck=Math.max(0,ruck-dt*3);tempo+=((faehrt?90+schub:fertig?0:14)-tempo)*Math.min(1,dt*5);weg+=tempo*dt;
    x.setTransform(D,0,0,D,0,0);W.himmel.forEach((f,i)=>{x.fillStyle=f;x.fillRect(0,i*H*.17,B,H)});
    const m=H/200;const lege=(b,q,hoehe,oben)=>{if(!b)return;const br=960*q;for(let p=-(weg*(q===m*.9?.22:.7)%br);p<B;p+=br)x.drawImage(b,p,oben,br+.6,hoehe)};
    lege(hinten,m*.9,200*m*.9,H*.02);lege(vorn,m*.92,160*m*.92,H*.14);
    const gr=H*.73;x.fillStyle=W.wiese;x.fillRect(0,gr,B,H-gr);x.fillStyle=W.weg;x.fillRect(0,gr+H*.055,B,H);x.fillStyle='#00000012';x.fillRect(0,H*.965,B,H);x.fillStyle='#ffffff66';for(let p=-(weg%64);p<B;p+=64)x.fillRect(p,H*.9,30,Math.max(2,H*.014));
    if(W.nacht){x.fillStyle='#17408c4d';x.fillRect(0,0,B,H)}
    const g=Math.min(H*.62,B*.3,150),px=B*.3-g*.3+(schub>0?Math.min(16,schub/18):0);
    if(gegner){const soll=beginn?gegner.p*Math.min(1,(jetzt-beginn)/6e4):0,z=Math.max(-g*1.05,Math.min(B-px-g*.9,(soll-punkte)*g*.34));abst+=(z-abst)*Math.min(1,dt*3);kiste(gw,px+abst,H*.905,g*.86,gegner.geist?.62:1);
      x.font='700 13px Andika,sans-serif';const tw=x.measureText(gegner.n).width,nx=Math.min(B-tw/2-10,Math.max(tw/2+10,px+abst+g*.45));if(H>165){x.fillStyle='#fffffff0';x.beginPath();x.roundRect(nx-tw/2-7,H*.905-g*.86*.875-20,tw+14,21,7);x.fill();x.fillStyle='#17302d';x.textAlign='center';x.fillText(gegner.n,nx,H*.905-g*.86*.875-5)}}
    kiste(wagen,px+Math.sin(jetzt/30)*ruck*5,H*.985+Math.sin(weg/9)*.8,g);
    x.textAlign='center';frei=frei.filter(f=>f.t>0);for(const f of frei){f.t-=dt;x.globalAlpha=Math.min(1,f.t*2);x.font=`400 ${H*.17}px "Lilita One",sans-serif`;x.lineWidth=6;x.strokeStyle='#fff';x.lineJoin='round';x.strokeText('+1',px+g*.95,H*.5-(.8-f.t)*30);x.fillStyle='#2f7d4d';x.fillText('+1',px+g*.95,H*.5-(.8-f.t)*30);x.globalAlpha=1}
    if(beginn){const rest=6e4-(jetzt-beginn),u=$('.uhr',el);u.firstChild.style.transform=`scaleX(${Math.max(0,rest/6e4)})`;u.classList.toggle('knapp',rest<1e4);if(rest<=0&&!fertig)ende()}
    if(el.isConnected)requestAnimationFrame(zeichne)};
  requestAnimationFrame(zeichne);
  // ---------- Aufgaben ----------
  const af=$('#aufgabe',el),eg=$('#eingabe',el);
  const naechste=()=>{if(fertig)return;const id=waehle(),st=duell?DUELL_STUFE:ich.lernstufen?.[id]||1;a=makeTask(id,st,aufgabenSeed(seed,gesamt));ein='';zu=false;t0=performance.now();af.className='aufgabe';
    af.innerHTML=(serie>=3?`<div class="serie">${serie} richtig in Folge</div>`:'')+a.prompt.replace(S,'<span class="slot z" id="slot"></span>');
    if(a.type==='num'){if(!$('.tasten',eg)){eg.innerHTML=`<div class="tasten">${[1,2,3,4,5,6,7,8,9].map(n=>`<button class="taste" data-t="${n}">${n}</button>`).join('')}<button class="taste" data-t="weg" aria-label="Löschen">${ICON.weg}</button><button class="taste" data-t="0">0</button><button class="taste ok" data-t="ok" aria-label="Prüfen">${ICON.ok}</button></div>`;$$('.taste',eg).forEach(b=>b.addEventListener('pointerdown',e=>{e.preventDefault();taste(b.dataset.t)}));$$('.taste',eg).forEach(b=>b.addEventListener('click',e=>{if(e.detail===0)taste(b.dataset.t)}))}}
    else{eg.innerHTML=`<div class="wahl ${a.choices.length===3?'drei':''} ${a.small?'lang':''}">${a.choices.map(c=>`<button data-c="${esc(c)}">${a.fracChoices?fr(...c.split('/')):esc(c)}</button>`).join('')}</div>`;$$('.wahl button',eg).forEach(b=>b.onclick=()=>antworte(b.dataset.c,b))}};
  const taste=k=>{if(zu||!a||a.type!=='num')return;if(k==='weg')ein=ein.slice(0,-1);else if(k==='ok'){if(ein)antworte(ein);return}else if(ein.length<7)ein=(ein==='0'?'':ein)+k;
    const s=$('#slot',el);if(s)s.textContent=a.column?fmt(ein):ein;if(ein===a.answer)antworte(ein)};
  const tasten=e=>{if($('.decke'))return;if(/^\d$/.test(e.key))taste(e.key);else if(e.key==='Backspace')taste('weg');else if(e.key==='Enter'){e.preventDefault();taste('ok')}};addEventListener('keydown',tasten);
  const antworte=(w,b)=>{if(zu||fertig)return;zu=true;const ms=Math.round(performance.now()-t0),ok=String(w)===a.answer;log.push([a.topic,a.level,String(w),ms]);gesamt++;
    if(ok){punkte++;serie++;schub=Math.min(420,schub+230);frei.push({t:.8});$('#stand',el).textContent=punkte;af.classList.add('richtig');b?.classList.add('ja');ton('ja');setTimeout(naechste,300);return}
    serie=0;tempo*=.25;ruck=1;af.classList.add('falsch');b?.classList.add('nein');ton('nein');try{navigator.vibrate?.(40)}catch{}
    const s=$('#slot',el);if(s)s.textContent=a.column?fmt(a.answer):a.answer;else $$('.wahl button',eg).find(q=>q.dataset.c===a.answer)?.classList.add('ja');setTimeout(naechste,1300)};
  const raus=()=>{removeEventListener('keydown',tasten);removeEventListener('resize',mass);document.body.style.overflow='';el.remove()};
  const ende=()=>{fertig=true;zu=true;ton('ziel');af.className='aufgabe';af.innerHTML='<h1>Ziel!</h1>';eg.innerHTML='';setTimeout(()=>{raus();o.ziel({punkte,gesamt,log})},900)};
  $('#aus',el).onclick=()=>o.fragen(()=>{fertig=true;raus();o.abbruch()});
  let n=3;ton('tick');const z=()=>{if(!el.isConnected)return;n--;const e=$('.zaehler',el);if(n){e.textContent=n;ton('tick');setTimeout(z,600)}else{ton('los');beginn=performance.now();naechste()}};setTimeout(z,600);
}
