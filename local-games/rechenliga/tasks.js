// Aufgaben der Rechenliga. Läuft im Browser und in der Edge Function: gleicher Seed, gleiche Aufgabe.
function mulberry(seed){let a=seed>>>0;return function(){a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function hashStr(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
const ri=(r,a,b)=>a+Math.floor(r()*(b-a+1));
const pick=(r,arr)=>arr[Math.floor(r()*arr.length)];
const shuffle=(r,arr)=>{const a=arr.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const fmt=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g," ");
const S="{slot}";
const NAMES=["Mia","Ben","Elif","Noah","Lina","Emir","Sofia","Paul","Ayla","Finn","Jana","Luca","Mila","Yusuf","Emma","Leon"];
const fr=(a,b)=>`<span class="frac"><b>${a}</b><b>${b}</b></span>`;

const TOPICS={}; const GRADE_TOPICS={1:[],2:[],3:[],4:[]};
function def(id,grade,name,t,tip,gen){TOPICS[id]={id,grade,name,t,tip,gen};GRADE_TOPICS[grade].push(id)}

function tenFrames(n,two){ // Zehnerfelder: Mengen schnell erfassen (Kraft der 5)
  let h='<div class="tf">';const frames=Math.max(1,Math.ceil(n/10));
  for(let f=0;f<frames;f++){h+='<div class="frame">';for(let k=0;k<10;k++){const idx=f*10+k;h+=`<i class="${idx<n?'on'+(two&&f%2?' b':''):''}"></i>`}h+='</div>'}
  return h+'</div>';
}
function eqNum(prompt,answer,explain,cls){return{type:'num',prompt:`<div class="eq${cls?' '+cls:''}">${prompt}</div>`,answer:String(answer),explain}}
function choiceTask(prompt,answer,choices,explain,small){return{type:'choice',prompt,answer:String(answer),choices:choices.map(String),explain,small:!!small}}

/* ---- Klasse 1 ---- */
def('k1_menge',1,'Mengen sehen',7,'Mengen mit Fingern oder Muggelsteinen legen und in Fünferpäckchen zählen.',(r,l)=>{
  const n=l===1?ri(r,1,10):l===2?ri(r,5,15):ri(r,10,20);
  return{type:'num',prompt:tenFrames(n,true)+`<div class="eq sm">Wie viele? ${S}</div>`,answer:String(n),explain:`Ein volles Feld sind 10. Es sind ${n} Punkte.`}});
def('k1_vergleich',1,'Größer oder kleiner',5,'Beim Einkaufen Preise oder Mengen vergleichen: Was ist mehr?',(r,l)=>{
  const max=l===1?10:20; let a=ri(r,0,max),b=r()<.2?a:ri(r,0,max); let left=String(a);
  if(l===3&&a>=2){const x=ri(r,1,a-1);left=`${x} + ${a-x}`}
  const ans=a<b?'<':a>b?'>':'=';
  return choiceTask(`<div class="eq">${left} <span class="slot empty"></span> ${b}</div>`,ans,['<','=','>'],`${left} ist ${a}. ${a} ${ans} ${b}`)});
def('k1_plus',1,'Plus bis 20',6,'Zehnerübergang mit dem Zehnerfeld üben: erst bis 10 auffüllen, dann den Rest.',(r,l)=>{
  let a,b; if(l===1){a=ri(r,0,9);b=ri(r,0,10-a)} else if(l===2){const u1=ri(r,0,8),u2=ri(r,0,9-u1);a=10+u1;b=u2;if(r()<.5)[a,b]=[b,a]} else {a=ri(r,2,9);b=ri(r,11-a,9);if(b<1)b=9}
  return eqNum(`${a} + ${b} = ${S}`,a+b,`${a} + ${b} = ${a+b}`)});
def('k1_minus',1,'Minus bis 20',6,'Minusaufgaben als Umkehraufgabe denken: 13 − 5, wie viel fehlt von 5 bis 13?',(r,l)=>{
  let a,b; if(l===1){a=ri(r,1,10);b=ri(r,0,a)} else if(l===2){const u=ri(r,1,9);a=10+u;b=ri(r,0,u)} else {a=ri(r,11,18);b=ri(r,a-9,9)}
  return eqNum(`${a} − ${b} = ${S}`,a-b,`${a} − ${b} = ${a-b}`)});
def('k1_ergaenzen',1,'Ergänzen',6,'Zahlenpaare zur 10 („verliebte Zahlen“) spielerisch abfragen, z. B. beim Treppensteigen.',(r,l)=>{
  let a,s; if(l===1){s=10;a=ri(r,0,10)} else if(l===2){s=20;a=ri(r,10,20)} else {s=ri(r,11,20);a=ri(r,1,s-1)}
  return eqNum(`${a} + ${S} = ${s}`,s-a,`Von ${a} bis ${s} fehlen ${s-a}.`)});

/* ---- Klasse 2 ---- */
def('k2_plus',2,'Plus bis 100',8,'Erst Zehner, dann Einer rechnen: 36 + 27 = 36 + 20 + 7.',(r,l)=>{
  let a,b; if(l===1){if(r()<.5){a=ri(r,1,8)*10;b=ri(r,1,9-a/10)*10}else{const e=ri(r,0,8);a=ri(r,1,8)*10+e;b=ri(r,1,9-e)}}
  else if(l===2){const z1=ri(r,1,7),z2=ri(r,1,8-z1),e1=ri(r,0,8),e2=ri(r,0,9-e1);a=z1*10+e1;b=z2*10+e2}
  else {const z1=ri(r,1,6),e1=ri(r,1,9),e2=ri(r,10-e1,9),z2=ri(r,0,8-z1);a=z1*10+e1;b=z2*10+e2}
  return eqNum(`${a} + ${b} = ${S}`,a+b,`${a} + ${b} = ${a+b}`)});
def('k2_minus',2,'Minus bis 100',8,'Rückwärts in Zehnerschritten zählen hilft: 72 − 30 = 42.',(r,l)=>{
  let a,b; if(l===1){if(r()<.5){a=ri(r,2,10)*10;b=ri(r,1,a/10-1)*10}else{a=ri(r,1,9)*10+ri(r,1,9);b=ri(r,1,a%10)}}
  else if(l===2){const z1=ri(r,2,9),e1=ri(r,1,9);a=z1*10+e1;b=ri(r,1,z1-1)*10+ri(r,0,e1)}
  else {const z1=ri(r,3,9),e1=ri(r,0,8);a=z1*10+e1;b=ri(r,1,z1-2)*10+ri(r,e1+1,9)}
  return eqNum(`${a} − ${b} = ${S}`,a-b,`${a} − ${b} = ${a-b}`)});
def('k2_mal',2,'Erstes Einmaleins',6,'Kernaufgaben (·1, ·2, ·5, ·10) auswendig lernen, dann ableiten: 6 · 5 = 5 · 5 + 5.',(r,l)=>{
  const rows=l===1?[2,10]:l===2?[2,5,10]:[2,3,4,5,10]; const a=pick(r,rows),b=ri(r,1,10);
  const [x,y]=r()<.5?[a,b]:[b,a]; return eqNum(`${x} · ${y} = ${S}`,x*y,`${x} · ${y} = ${x*y}`)});
def('k2_doppelt',2,'Verdoppeln & Halbieren',6,'Mit Geld üben: das Doppelte von 15 € oder die Hälfte von 40 €.',(r,l)=>{
  const max=l===1?10:l===2?50:100;
  if(r()<.5){const n=ri(r,1,l===3?50:max);return eqNum(`Das Doppelte von ${n}: ${S}`,2*n,`${n} + ${n} = ${2*n}`,'sm')}
  const n=ri(r,1,max/2)*2; return eqNum(`Die Hälfte von ${n}: ${S}`,n/2,`${n/2} + ${n/2} = ${n}`,'sm')});
def('k2_stellen',2,'Zehner und Einer',6,'Mit Zehnerstangen und Einerwürfeln (oder 10-Cent- und 1-Cent-Münzen) Zahlen legen.',(r,l)=>{
  const z=ri(r,1,9),e=ri(r,0,9),n=z*10+e;
  if(l===1)return eqNum(`${z} Z + ${e} E = ${S}`,n,`${z} Zehner sind ${z*10}, dazu ${e} Einer: ${n}`,'sm');
  if(l===2)return eqNum(`Wie viele Zehner hat ${n}? ${S}`,z,`${n} = ${z} Zehner und ${e} Einer`,'sm');
  return eqNum(`${e} E + ${z} Z = ${S}`,n,`Zehner zuerst: ${z} Z = ${z*10}, plus ${e} = ${n}`,'sm')});

/* ---- Klasse 3 ---- */
def('k3_einmaleins',3,'Einmaleins',5,'Täglich 2–3 Minuten eine Reihe abfragen, schwierige Aufgaben auf Kärtchen sammeln.',(r,l)=>{
  const rows=l===1?[1,2,3,4,5,10]:[2,3,4,5,6,7,8,9,10]; const a=pick(r,rows),b=ri(r,1,10);const [x,y]=r()<.5?[a,b]:[b,a];
  if(l===3&&r()<.45)return eqNum(`${x} · ${S} = ${x*y}`,y,`${x} · ${y} = ${x*y}`);
  return eqNum(`${x} · ${y} = ${S}`,x*y,`${x} · ${y} = ${x*y}`)});
def('k3_geteilt',3,'Geteilt',6,'Geteilt ist die Umkehrung von Mal: 42 : 6 = ?, weil ? · 6 = 42.',(r,l)=>{
  const d=l===1?pick(r,[2,5,10]):ri(r,2,10),q=ri(r,1,10);
  if(l===3&&r()<.4)return eqNum(`${S} : ${d} = ${q}`,d*q,`${q} · ${d} = ${d*q}`);
  return eqNum(`${d*q} : ${d} = ${S}`,q,`${q} · ${d} = ${d*q}, also ${d*q} : ${d} = ${q}`)});
def('k3_plus',3,'Plus bis 1000',9,'Schrittweise rechnen: erst Hunderter, dann Zehner, dann Einer.',(r,l)=>{
  let a,b; if(l===1){a=ri(r,1,8)*100;b=ri(r,1,9-a/100)*100;if(r()<.5){a+=ri(r,1,9)*10}}
  else if(l===2){a=ri(r,100,700);b=ri(r,10,99);const s=a+b;if(s>1000)b=1000-a}
  else {a=ri(r,120,600);b=ri(r,110,999-a)}
  return eqNum(`${a} + ${b} = ${S}`,a+b,`${a} + ${b} = ${a+b}`,'sm')});
def('k3_minus',3,'Minus bis 1000',9,'Ergänzen hilft: 503 − 498, von 498 bis 503 sind es 5.',(r,l)=>{
  let a,b; if(l===1){a=ri(r,3,10)*100;b=ri(r,1,a/100-1)*100}
  else if(l===2){a=ri(r,200,999);b=ri(r,10,99)}
  else {a=ri(r,300,999);b=ri(r,101,a-50)}
  return eqNum(`${a} − ${b} = ${S}`,a-b,`${a} − ${b} = ${a-b}`,'sm')});
def('k3_groessen',3,'Größen',9,'Im Alltag umrechnen: Wie viele Zentimeter ist der Tisch? Wie viele Minuten bis zum Essen?',(r,l)=>{
  const opts=l===1?[()=>{const m=ri(r,1,9);return eqNum(`${m} m = ${S} cm`,m*100,`1 m = 100 cm, also ${m} m = ${m*100} cm`,'sm')},()=>{const e=ri(r,1,9);return eqNum(`${e} € = ${S} ct`,e*100,`1 € = 100 ct`,'sm')},()=>{const c=ri(r,1,9);return eqNum(`${c} cm = ${S} mm`,c*10,`1 cm = 10 mm`,'sm')}]
   :l===2?[()=>{const m=ri(r,1,5),c=ri(r,5,95);return eqNum(`${m} m ${c} cm = ${S} cm`,m*100+c,`${m*100} cm + ${c} cm`,'sm')},()=>{const e=ri(r,1,9),c=pick(r,[10,20,50,75,90]);return eqNum(`${e} € ${c} ct = ${S} ct`,e*100+c,`${e*100} ct + ${c} ct`,'sm')},()=>{const h=ri(r,1,4);return eqNum(`${h} h = ${S} min`,h*60,`1 h = 60 min`,'sm')}]
   :[()=>{const m=pick(r,[15,30,45]);return eqNum(`1 h ${m} min = ${S} min`,60+m,`60 min + ${m} min`,'sm')},()=>{const m=ri(r,2,9);return eqNum(`${m*100} cm = ${S} m`,m,`100 cm = 1 m`,'sm')},()=>{const k=ri(r,2,9);return eqNum(`${k*1000} m = ${S} km`,k,`1000 m = 1 km`,'sm')}];
  return pick(r,opts)()});
def('k3_sach',3,'Sachaufgaben',20,'Sachaufgaben vorlesen, das Wichtige unterstreichen und eine kleine Skizze malen.',(r,l)=>{
  const n=pick(r,NAMES),T=[
   ()=>{const a=ri(r,20,60),b=ri(r,10,39);return[`${n} hat ${a} Sticker und bekommt ${b} dazu. Wie viele Sticker hat ${n} jetzt?`,a+b,`${a} + ${b} = ${a+b}`]},
   ()=>{const a=ri(r,25,48),b=ri(r,5,19);return[`Im Bus nach Hofheim sitzen ${a} Kinder. An der Haltestelle steigen ${b} aus. Wie viele sitzen noch im Bus?`,a-b,`${a} − ${b} = ${a-b}`]},
   ()=>{const k=ri(r,3,8),q=ri(r,3,9);return[`Die Klasse sammelt ${k*q} Kastanien am Kapellenberg. Sie werden gerecht auf ${k} Kinder verteilt. Wie viele bekommt jedes Kind?`,q,`${k*q} : ${k} = ${q}`]},
   ()=>{const k=ri(r,2,9);return[`In einem Eierkarton sind 6 Eier. Wie viele Eier sind in ${k} Kartons?`,6*k,`${k} · 6 = ${6*k}`]},
   ()=>{const p=ri(r,2,5),k=ri(r,2,6);return[`Ein Heft kostet ${p} €. ${n} kauft ${k} Hefte. Wie viel Euro kostet das?`,p*k,`${k} · ${p} € = ${p*k} €`]}];
  const [q,a,ex]=pick(r,l===1?T.slice(0,2):l===2?T.slice(0,4):T)();
  return{type:'num',prompt:`<p class="story">${q}</p><div class="eq sm">${S}</div>`,answer:String(a),explain:ex}});

/* ---- Klasse 4 ---- */
function columnTask(a,b,op,res,ex){
  return{type:'num',prompt:`<div class="column num"><span>${fmt(a)}</span><span><span class="op">${op}</span>${fmt(b)}</span><span class="rule"></span>${S}</div>`,answer:String(res),explain:ex,column:true}}
def('k4_splus',4,'Schriftlich plus',18,'Stellen genau untereinander schreiben (kariertes Papier!) und den Übertrag klein notieren.',(r,l)=>{
  const a=l===1?ri(r,100,899):l===2?ri(r,1000,6999):ri(r,10000,59999), b=l===1?ri(r,100,999-a<100?100:999-a):l===2?ri(r,300,2999):ri(r,1000,9999);
  return columnTask(a,b,'+',a+b,`${fmt(a)} + ${fmt(b)} = ${fmt(a+b)}`)});
def('k4_sminus',4,'Schriftlich minus',20,'Von unten nach oben ergänzen: „4 plus wie viel ist 12, schreibe 8, Übertrag 1“.',(r,l)=>{
  const a=l===1?ri(r,400,999):l===2?ri(r,2000,9999):ri(r,20000,99999), b=l===1?ri(r,100,a-50):l===2?ri(r,500,a-300):ri(r,5000,a-1000);
  return columnTask(a,b,'−',a-b,`${fmt(a)} − ${fmt(b)} = ${fmt(a-b)}`)});
def('k4_smal',4,'Schriftlich mal',20,'Das Einmaleins sicher können ist die Basis. Ergebnis grob überschlagen und vergleichen.',(r,l)=>{
  let a,b; if(l===1){a=ri(r,12,99);b=ri(r,2,9)} else if(l===2){a=ri(r,102,999);b=ri(r,2,9)} else {a=ri(r,1002,4999);b=ri(r,3,9)}
  return columnTask(a,b,'·',a*b,`${fmt(a)} · ${b} = ${fmt(a*b)}`)});
def('k4_zahlen',4,'Große Zahlen',9,'Große Zahlen aus der Zeitung vorlesen lassen: Einwohner, Entfernungen, Preise.',(r,l)=>{
  if(l===1){const n=ri(r,1050,9949);const h=Math.round(n/100)*100;return eqNum(`${fmt(n)} gerundet auf Hunderter: ${S}`,h,`Die Zehnerziffer ist ${Math.floor(n/10)%10}, deshalb ${fmt(h)}`,'sm')}
  if(l===2){const a=ri(r,100000,899999);let b=a+pick(r,[-1,1])*pick(r,[10,100,1000,9000]);const big=Math.max(a,b);
    return choiceTask(`<div class="eq sm">Welche Zahl ist größer?</div>`,fmt(big),shuffle(r,[fmt(a),fmt(b)]),`Von vorne Stelle für Stelle vergleichen: ${fmt(big)} ist größer.`,true)}
  if(r()<.5){const n=ri(r,10,99)*1000;return eqNum(`Vorgänger von ${fmt(n)}: ${S}`,n-1,`Eins weniger als ${fmt(n)} ist ${fmt(n-1)}`,'sm')}
  const n=ri(r,100000,999999);const t=Math.round(n/1000)*1000;return eqNum(`${fmt(n)} gerundet auf Tausender: ${S}`,t,`Die Hunderterziffer entscheidet: ${fmt(t)}`,'sm')});
function pie(k,d){let s='<svg viewBox="-52 -52 104 104" width="120" height="120" aria-hidden="true">';
  for(let i=0;i<d;i++){const a0=i/d*2*Math.PI-Math.PI/2,a1=(i+1)/d*2*Math.PI-Math.PI/2;const x0=50*Math.cos(a0),y0=50*Math.sin(a0),x1=50*Math.cos(a1),y1=50*Math.sin(a1);
    s+=`<path d="M0 0L${x0.toFixed(2)} ${y0.toFixed(2)}A50 50 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}Z" fill="${i<k?'var(--accent)':'var(--card)'}" stroke="var(--ink)" stroke-width="2.5"/>`}
  return s+'</svg>'}
def('k4_brueche',4,'Brüche',9,'Pizza oder Schokolade teilen: Was ist ein Viertel, was sind drei Viertel?',(r,l)=>{
  if(l===1){const d=pick(r,[2,3,4,6,8]),k=ri(r,1,d-1);const ans=`${k}/${d}`;const set=new Set([ans]);
    while(set.size<4){const dd=pick(r,[2,3,4,5,6,8]),kk=ri(r,1,dd-1);if(kk*d!==k*dd)set.add(`${kk}/${dd}`)}
    const t=choiceTask(`<div class="t-topic">Welcher Teil ist blau?</div>${pie(k,d)}`,ans,shuffle(r,[...set]),`${k} von ${d} gleichen Teilen sind blau: ${k}/${d}`);t.fracChoices=true;return t}
  if(l===2){const d=pick(r,[2,3,4,5,10]),q=ri(r,2,10);return eqNum(`${fr(1,d)} von ${d*q} = ${S}`,q,`${d*q} : ${d} = ${q}`)}
  const d=pick(r,[3,4,5,6,8]),k=ri(r,2,d-1),q=ri(r,2,8);return eqNum(`${fr(k,d)} von ${d*q} = ${S}`,k*q,`${fr(1,d)} von ${d*q} ist ${q}, also ${k} · ${q} = ${k*q}`)});
def('k4_groessen',4,'Größen',10,'Beim Kochen und Backen wiegen und messen: 1 kg = 1000 g, 1 l = 1000 ml.',(r,l)=>{
  const o=l===1?[()=>{const k=ri(r,2,9);return eqNum(`${k} kg = ${S} g`,k*1000,`1 kg = 1000 g`,'sm')},()=>{const k=ri(r,2,9);return eqNum(`${k} km = ${S} m`,k*1000,`1 km = 1000 m`,'sm')},()=>{const k=ri(r,2,5);return eqNum(`${k} l = ${S} ml`,k*1000,`1 l = 1000 ml`,'sm')}]
   :l===2?[()=>{const k=ri(r,1,5),g=ri(r,1,9)*100;return eqNum(`${k} kg ${g} g = ${S} g`,k*1000+g,`${k*1000} g + ${g} g`,'sm')},()=>{const k=ri(r,1,9),m=ri(r,1,19)*50;return eqNum(`${k} km ${m} m = ${S} m`,k*1000+m,`${k*1000} m + ${m} m`,'sm')},()=>{const h=ri(r,1,3),m=pick(r,[10,20,40,50]);return eqNum(`${h} h ${m} min = ${S} min`,h*60+m,`${h*60} min + ${m} min`,'sm')}]
   :[()=>{const k=ri(r,1,8);return eqNum(`${k},5 kg = ${S} g`,k*1000+500,`${k},5 kg = ${k} kg 500 g`,'sm')},()=>{const t=ri(r,2,9);return eqNum(`${t} t = ${S} kg`,t*1000,`1 t = 1000 kg`,'sm')},()=>{const k=ri(r,2,9),g=ri(r,1,9)*100;return eqNum(`${k*1000+g} g = ${k} kg ${S} g`,g,`${fmt(k*1000+g)} g = ${k} kg ${g} g`,'sm')}];
  return pick(r,o)()});
function gridRect(w,h){const c=22,pad=6;const W=8*c+pad*2,H=6*c+pad*2;let s=`<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" style="max-width:100%" aria-hidden="true">`;
  for(let x=0;x<=8;x++)s+=`<line x1="${pad+x*c}" y1="${pad}" x2="${pad+x*c}" y2="${pad+6*c}" stroke="var(--line)" stroke-width="1.5"/>`;
  for(let y=0;y<=6;y++)s+=`<line x1="${pad}" y1="${pad+y*c}" x2="${pad+8*c}" y2="${pad+y*c}" stroke="var(--line)" stroke-width="1.5"/>`;
  const ox=pad+Math.floor((8-w)/2)*c,oy=pad+Math.floor((6-h)/2)*c;
  return s+`<rect x="${ox}" y="${oy}" width="${w*c}" height="${h*c}" fill="color-mix(in srgb,var(--accent) 22%,transparent)" stroke="var(--accent)" stroke-width="4"/></svg>`}
function polygon(n){const pts=[];const rot=-Math.PI/2+(n===4?Math.PI/4:0);for(let i=0;i<n;i++){const a=rot+i*2*Math.PI/n;pts.push((50*Math.cos(a)).toFixed(1)+','+(50*Math.sin(a)).toFixed(1))}
  return `<svg viewBox="-56 -56 112 112" width="120" height="120" aria-hidden="true"><polygon points="${pts.join(' ')}" fill="var(--sun-soft)" stroke="var(--ink)" stroke-width="4" stroke-linejoin="round"/></svg>`}
def('k4_geo',4,'Geometrie',12,'Formen in der Umgebung suchen und Flächen mit Fliesen oder Karos auszählen.',(r,l)=>{
  if(l===1){const n=ri(r,3,6),names={3:'Dreieck',4:'Viereck',5:'Fünfeck',6:'Sechseck'};
    return choiceTask(`<div class="t-topic">Wie heißt die Form?</div>${polygon(n)}`,names[n],['Dreieck','Viereck','Fünfeck','Sechseck'],`Zähle die Ecken: ${n} Ecken, also ${names[n]}.`,true)}
  const w=ri(r,2,7),h=ri(r,2,5);
  if(l===2||r()<.4)return{type:'num',prompt:`${gridRect(w,h)}<div class="eq sm">Fläche: ${S} Kästchen</div>`,answer:String(w*h),explain:`${w} · ${h} = ${w*h} Kästchen`};
  return{type:'num',prompt:`${gridRect(w,h)}<div class="eq sm">Umfang: ${S} Kästchenlängen</div>`,answer:String(2*(w+h)),explain:`${w} + ${h} + ${w} + ${h} = ${2*(w+h)}`}});
def('k4_sach',4,'Knobel-Sachaufgaben',30,'Bei zweischrittigen Aufgaben fragen: Was rechne ich zuerst? Was danach?',(r,l)=>{
  const n=pick(r,NAMES),T=[
   ()=>{const p=ri(r,2,4),k=ri(r,2,5),z=pick(r,[20,50]);return[`Der Kinder-Eintritt im Schwimmbad kostet ${p} €. ${k} Kinder bezahlen zusammen mit einem ${z}-€-Schein. Wie viel Euro Rückgeld gibt es?`,z-p*k,`${k} · ${p} € = ${p*k} €, ${z} € − ${p*k} € = ${z-p*k} €`]},
   ()=>{const d=ri(r,12,48),k=ri(r,2,4);return[`Ein Bus fährt eine ${d} km lange Strecke ${k}-mal hin und zurück. Wie viele Kilometer fährt er insgesamt?`,2*k*d,`${d} · 2 = ${2*d}, ${2*d} · ${k} = ${2*k*d}`]},
   ()=>{const nT=ri(r,3,6),q=ri(r,4,9),b=ri(r,10,30);return[`Für das Schulfest werden ${nT*q+b} Muffins gebacken. ${b} werden verkauft, der Rest wird gleichmäßig auf ${nT} Teller verteilt. Wie viele Muffins liegen auf einem Teller?`,q,`${nT*q+b} − ${b} = ${nT*q}, ${nT*q} : ${nT} = ${q}`]},
   ()=>{const t=ri(r,6,15),k=ri(r,5,12);return[`Ein Buch hat ${t*k} Seiten. ${n} liest jeden Tag ${t} Seiten. Wie viele Tage braucht ${n}?`,k,`${t*k} : ${t} = ${k}`]},
   ()=>{const a=ri(r,4,15),b=ri(r,2,9);return[`Ein Beet ist ${a} m lang und ${b} m breit. Wie viele Meter Zaun braucht man rundherum?`,2*(a+b),`${a} + ${b} + ${a} + ${b} = ${2*(a+b)} m`]}];
  const [q,a,ex]=pick(r,l===1?[T[1],T[3]]:l===2?T.slice(1):T)();
  return{type:'num',prompt:`<p class="story">${q}</p><div class="eq sm">${S}</div>`,answer:String(a),explain:ex}});

function makeTask(topicId,level,seed){const r=mulberry(seed);const t=TOPICS[topicId].gen(r,level);t.topic=topicId;t.level=level;t.seed=seed;return t}

const DUELL_STUFE=2;
const aufgabenSeed=(seed,i)=>(seed+i*7919)>>>0;
function duellThemen(seed,stufe,n){const r=mulberry(seed),ids=GRADE_TOPICS[stufe];return Array.from({length:n},()=>ids[Math.floor(r()*ids.length)])}
// Stufe je Thema: ab 4 Aufgaben mit 85 % rauf, unter 50 % runter
function neueStufen(alt,themen){const s={...alt};for(const [id,[c,n]] of Object.entries(themen)){const l=s[id]||1;if(n>=4&&c/n>=.85&&l<3)s[id]=l+1;else if(n>=4&&c/n<.5&&l>1)s[id]=l-1}return s}
export {TOPICS,GRADE_TOPICS,makeTask,mulberry,fmt,fr,S,DUELL_STUFE,aufgabenSeed,duellThemen,neueStufen};
