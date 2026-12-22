// Alle Zeichnungen der Rechenliga als SVG. Jedes Tier wird zur Hälfte gezeichnet und gespiegelt, rechts eine Nuance dunkler.
const m=(d,a,b)=>`<path d="${d}" fill="${a}"/><path d="${d}" fill="${b||a}" transform="matrix(-1 0 0 1 99.5 0)"/>`;
const ms=(d,c,w,c2)=>`<g fill="none" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}" stroke="${c}"/><path d="${d}" stroke="${c2||c}" transform="matrix(-1 0 0 1 100 0)"/></g>`;
const c=(x,y,r,f,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`;
const cc=(x,y,r,f,f2)=>c(x,y,r,f)+c(100-x,y,r,f2||f);
const el=(x,y,a,b,f)=>`<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"/>`;
const T='#1d2230';
const augen=(x,y,r=5)=>cc(x,y,r,T)+c(x+r*.35,y-r*.4,r*.36,'#fff')+c(100-x+r*.35,y-r*.4,r*.36,'#fff');
const nase=(y,a=6,b=4.6,f=T)=>el(50,y,a,b,f)+el(48,y-b*.35,a*.3,b*.25,'#ffffff66');
const stacheln=()=>{let a='',b='';const n=26;for(let i=0;i<=n;i++){const w=-Math.PI/2-i/n*Math.PI,r=i%2?37:49;a+=(i?'L':'M')+(50+r*Math.cos(w)).toFixed(1)+' '+(51+r*Math.sin(w)).toFixed(1)}return m(a+'Z','#7a5237','#684430')};
const hirsch=(f,f2,g,g2,s,s2)=>ms('M39 27C31 20 27 11 29-3M31 13C24 13 18 9 15 1M35 23C25 26 14 22 9 13',g,5,g2)
  +m('M32 38C21 28 9 29 3 35C9 47 24 50 34 45Z',f,f2)+m('M28 39C21 34 14 34 9 37C14 43 23 45 29 43Z',s,s2)
  +m('M50 22C36 22 27 33 27 47C27 62 34 74 38 84C41 91 45 94 50 94Z',f,f2)+m('M50 66C42 66 37 72 38 82C41 91 45 94 50 94Z',s,s2)+augen(37,52,4.8)+nase(80,8,6);
const TIERE={
 fuchs:()=>m('M12 6L43 26L18 50Z','#e8682c','#d45a22')+m('M17 15L33 27L21 40Z','#4a2a22')+m('M50 20C33 20 20 29 15 43C10 57 13 62 22 71L50 95Z','#e8682c','#d45a22')
  +m('M12 56C25 55 41 62 50 84L50 95L22 71C15 65 12 61 12 56Z','#fff6ea','#efe0cf')+augen(35,53)+nase(90),
 igel:()=>stacheln()+m('M50 40C46 32 38 33 34 38C25 40 20 49 20 58C21 74 38 86 50 91Z','#f0d3ab','#e2c094')+cc(24,46,7,'#c99c74','#b98b63')+augen(37,60,4.8)+nase(80,8,6.5)+ms('M50 89C46 92 42 91 40 88','#8d5f43',2.4),
 frosch:()=>cc(28,28,18,'#5fae3f','#4f9a34')+m('M50 32C22 32 5 48 6 66C8 84 30 91 50 91Z','#5fae3f','#4f9a34')+m('M50 91C32 91 17 86 10 76C22 82 36 84 50 84Z','#d6e88f','#c5d97b')
  +cc(28,28,12,'#fff','#f0f3ea')+c(30,29,7,T)+c(70,29,7,T)+c(32.5,26,2.4,'#fff')+c(72.5,26,2.4,'#fff')+ms('M18 64C28 74 40 77 50 77','#2f6a22',3.6)+cc(44,56,1.8,'#2f6a22')+cc(18,58,5,'#f08a6b66'),
 hase:()=>m('M44 40C25 32 18 10 27-3C41-3 48 20 48 38Z','#b9a08a','#a68d77')+m('M42 34C30 28 25 12 30 4C39 6 44 20 44 34Z','#f2b8ab','#e5a798')
  +m('M50 32C29 32 16 46 16 63C16 81 33 93 50 93Z','#b9a08a','#a68d77')+m('M50 64C41 61 28 66 29 78C33 89 42 93 50 93Z','#f6ede2','#e8dccd')+augen(33,56,5.4)
  +`<path d="M43 68H57L50 76Z" fill="#d9705f"/><path d="M45 81h10v9a2 2 0 0 1-2 2h-6a2 2 0 0 1-2-2z" fill="#fff"/><path d="M50 76v16" stroke="#b9a08a" stroke-width="1.6"/>`,
 eichhorn:()=>m('M15 40C11 22 15 8 21-4C26 8 38 16 43 28Z','#b5451f','#9f3a18')+m('M21 33C19 24 20 16 22 10C26 17 32 22 35 28Z','#6b2711')+m('M50 21C28 21 13 37 13 55C13 76 32 92 50 92Z','#b5451f','#9f3a18')
  +m('M50 60C41 54 23 58 19 72C26 85 39 92 50 92Z','#ffe9cf','#f0d5b6')+augen(33,50,6.2)+nase(66,5,4)+`<path d="M46 74h8v7a1.5 1.5 0 0 1-1.500 1.500h-5a1.500 1.500 0 0 1-1.500-1.500z" fill="#fff"/><path d="M50 70v12" stroke="#a0694a" stroke-width="1.6"/>`,
 dachs:()=>m('M21 32C8 27 8 11 18 9C28 8 35 14 36 20Z','#3a3d4a','#2f323d')+m('M20 26C14 22 14 15 19 14C25 14 28 17 29 20Z','#f4f2ea','#e2dfd4')
  +m('M50 12C33 12 18 26 15 45C14 64 33 91 50 95Z','#fbfaf4','#e8e6dc')+m('M43 12.500C28 16 17 29 15 46C16 58 24 70 37 80C42 62 46 38 43 12.500Z','#2d303b','#22252e')
  +cc(32,50,5.600,'#fff')+cc(32,50,4.400,T)+cc(33.500,48.500,1.500,'#fff')+nase(88,8.500,6.200),
 uhu:()=>m('M8 4C20 14 36 18 48 26L20 44Z','#6f4526','#5f3a1f')+m('M50 17C27 17 11 34 11 56C11 79 30 93 50 93Z','#a8703d','#935f31')+m('M50 75C38 73 26 78 24 85C32 91 41 93 50 93Z','#e6c493','#d8b37f')
  +cc(32,50,20,'#e6c493','#d8b37f')+cc(32,50,13,'#ffb71c')+cc(33,50,7,T)+cc(35.500,47,2.400,'#fff')+`<path d="M50 50L58 61L50 76L42 61Z" fill="#454b58"/><path d="M50 50L58 61L50 76Z" fill="#343945"/>`+ms('M31 83l4 4M40 82l3 4','#a8703d',2.600),
 biber:()=>cc(21,28,10,'#7c4e2d','#6c4225')+cc(21,28,5,'#b67e55')+m('M50 17C27 17 12 34 12 55C12 76 30 90 50 90Z','#8f5b35','#7d4e2b')+m('M50 58C36 52 23 60 23 71C27 83 40 87 50 85Z','#dcae80','#cb9c6d')
  +augen(33,46,5)+nase(60,10,7.500)+`<path d="M41 77h18v13a3 3 0 0 1-3 3H44a3 3 0 0 1-3-3z" fill="#fff3d8"/><path d="M50 77v16" stroke="#cf9f5b" stroke-width="2"/>`,
 specht:()=>m('M50 14C28 14 15 32 15 54C15 77 31 93 50 93Z','#272a35','#1c1f28')+m('M50 6C35 7 25 17 21 31C32 24 43 27 50 34Z','#d9302c','#bf2522')+m('M50 72C40 74 30 80 28 85C35 91 43 93 50 93Z','#d9302c','#bf2522')
  +el(31,56,14,13,'#f7f4ec')+el(69,56,14,13,'#e6e2d6')+augen(33,54,5)+`<path d="M50 46L60 58L50 92L40 58Z" fill="#d8dbe0"/><path d="M50 46L60 58L50 92Z" fill="#b7bcc5"/>`,
 waschbaer:()=>m('M17 40C8 24 12 11 20 9C31 12 38 18 41 25Z','#7f8792','#6f7681')+m('M20 32C16 22 18 17 22 16C28 19 32 22 34 26Z','#e9ebee','#d5d8dd')+m('M50 20C30 20 14 36 11 55C15 74 35 91 50 94Z','#929aa5','#7f8792')
  +m('M50 48C39 38 24 40 14 50C22 47 40 50 50 58Z','#f6f7f8','#e0e3e7')+m('M50 52C40 45 23 45 13 57C15 70 29 76 38 71C44 67 49 62 50 58Z','#2c303b','#22252e')
  +m('M50 64C40 67 33 74 35 82C40 91 46 94 50 94Z','#f6f7f8','#e0e3e7')+cc(32,57,5.400,'#fff')+cc(32,57,4.300,T)+cc(33.500,55.500,1.500,'#fff')+nase(80,7,5.400),
 wildschwein:()=>`<path d="M27 26L30 8L37 17L42 1L50 13L58 1L63 17L70 8L73 26Z" fill="#33261f"/>`+m('M29 38C10 36 4 20 6 9C22 10 36 18 40 28Z','#5d463a','#4e3a30')+m('M25 31C15 28 11 20 11 15C20 17 28 22 31 27Z','#c48f80')
  +m('M50 18C30 18 19 33 19 52C19 75 32 92 50 93Z','#735748','#63493c')+m('M34 80C24 78 20 66 25 56C28 66 33 69 40 72Z','#fffaf0','#efe7d8')+el(50,74,20,15,'#c48f80')+`<path d="M50 59a20 15 0 0 1 0 30z" fill="#b37e6f"/>`+cc(43,74,3.400,'#4a2f28')+augen(35,46,4.600)+ms('M28 38L40 41','#33261f',3.400),
 hirsch:()=>hirsch('#b06f3a','#9b5f2f','#e2c69a','#cdaf82','#f0d9b8','#e0c5a0'),
 luchs:()=>ms('M20 14L16-4','#23262f',4)+m('M14 46C10 28 14 14 19 9C30 14 39 20 43 28Z','#d49a56','#c08846')+m('M20 36C18 27 19 20 22 17C28 21 32 25 34 29Z','#4a3424')
  +m('M15 50L4 84L20 78L22 92L36 84Z','#f3e4c8','#e2cfae')+m('M50 21C30 21 14 36 13 54C14 74 34 92 50 92Z','#d49a56','#c08846')+m('M50 62C40 60 27 66 28 78C34 88 42 92 50 92Z','#fff5e2','#eddcbf')
  +ms('M43 24L44 34M34 28L37 36M20 58L28 60M20 66L27 66','#7a4f25',3.200)+cc(34,51,7,'#f6c93a')+el(34,51,2.600,6,T)+el(66,51,2.600,6,T)+`<path d="M43 66H57L50 74Z" fill="#c4574a"/>`+ms('M50 74C50 80 44 82 41 79','#7a4f25',2.400),
 goldhirsch:()=>hirsch('#f7c02c','#e3a714','#fff1b0','#f4dc80','#fff3c4','#f6e3a0')+`<path d="M50 28l3.200 6.500 7.200 1-5.200 5 1.200 7.100L50 44.200l-6.400 3.400 1.200-7.100-5.200-5 7.200-1z" fill="#fff" opacity=".9"/>`,
};
export const KISTE={fuchs:'#2b7fa3',igel:'#e0483a',frosch:'#f2a51e',hase:'#3f8f5b',eichhorn:'#2b7fa3',dachs:'#e0483a',uhu:'#7a4fa0',biber:'#3f8f5b',specht:'#f2a51e',waschbaer:'#e0483a',wildschwein:'#2b7fa3',hirsch:'#3f8f5b',luchs:'#7a4fa0',goldhirsch:'#b3222f'};
export const kopf=id=>(TIERE[id]||TIERE.fuchs)();
export const tier=(id,k='')=>`<svg class="tier ${k}" viewBox="-4 -8 108 108" aria-hidden="true">${kopf(id)}</svg>`;
const dunkler=(h,f=.78)=>'#'+[1,3,5].map(i=>Math.round(parseInt(h.slice(i,i+2),16)*f).toString(16).padStart(2,'0')).join('');
const rad=(x,y,r)=>`<g class="rad" style="transform-origin:${x}px ${y}px">${c(x,y,r,'#23262f')}${c(x,y,r*.68,'#e9dcc3')}<path d="M${x-r*.6} ${y}H${x+r*.6}M${x} ${y-r*.6}V${y+r*.6}" stroke="#8a6a45" stroke-width="${r*.2}"/>${c(x,y,r*.2,'#23262f')}</g>`;
// Seifenkiste von der Seite, 160 x 130
export const kiste=(id,nr='',farbe)=>{const f=farbe||KISTE[id]||'#2b7fa3',d=dunkler(f);return `<path d="M20 86V44" stroke="#8a6a45" stroke-width="4" stroke-linecap="round"/><path d="M20 44L2 52L20 60Z" fill="${f}"/>
<g transform="translate(36 -2) scale(.86)">${kopf(id)}</g><path d="M46 78C58 88 92 88 106 78L108 90H44Z" fill="#fff"/><path d="M46 78C58 88 92 88 106 78L107 84C92 94 60 94 45 84Z" fill="${d}"/>
<path d="M10 84H112C132 84 146 90 152 102C153 106 151 109 147 109H18C10 109 6 102 6 95C6 89 7 84 10 84Z" fill="${f}"/><path d="M7 98H150.500C153 103 152 109 147 109H18C11 109 7 104 7 98Z" fill="${d}"/>
<path d="M112 84L120 66" stroke="#23262f" stroke-width="4" stroke-linecap="round"/><path d="M113 64L128 69" stroke="#23262f" stroke-width="5" stroke-linecap="round"/>
${c(76,96,11,'#fff')}<text x="76" y="101" text-anchor="middle" font-family="Lilita One,sans-serif" font-size="14" fill="${T}">${nr}</text>${rad(34,112,15)}${rad(124,112,15)}`};
export const kisteSvg=(id,nr,k='',farbe)=>`<svg class="kiste ${k}" viewBox="-2 -10 160 140" aria-hidden="true">${kiste(id,nr,farbe)}</svg>`;

// ---------- Landschaft ----------
const rnd=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const JAHR={
 winter:{h1:'#b9cfdb',h2:'#d3e2ea',berg:'#eef5f8',berg2:'#dbe8ee',wiese:'#f6fafb',wiese2:'#dfeaf0',weg:'#c9b79c',tanne:['#2f6a63','#3a786f'],laub:['#8fa9a6','#a7bdb9'],schnee:1},
 fruehling:{h1:'#8fbfb0',h2:'#a8cf9f',berg:'#8cc06a',berg2:'#7bb05c',wiese:'#a5d175',wiese2:'#8cc06a',weg:'#ecd9b0',tanne:['#2e6b4a','#3a7a55'],laub:['#7fbf4f','#f3b6c4','#9ccf5f']},
 sommer:{h1:'#7fb3a8',h2:'#8dbf8c',berg:'#6aa84f',berg2:'#5b9844',wiese:'#86bf5a',wiese2:'#6fad4c',weg:'#f0dcae',tanne:['#25604a','#2f7055'],laub:['#4f9440','#5da34a','#43863b']},
 herbst:{h1:'#93aead',h2:'#b3b98a',berg:'#b49a4a',berg2:'#a2893f',wiese:'#c4ad57',wiese2:'#b09847',weg:'#ead2a2',tanne:['#2c5f4b','#386c56'],laub:['#d9772b','#c2502a','#e3a32f']}};
const ZEIT={
 tag:{s:['#7cc4e0','#97d1e6','#b5dfec','#d3edf1'],ball:'#fff3b8',wolke:'#ffffff',licht:0},
 abend:{s:['#4e5f98','#9c6d9b','#e88a72','#fbc078'],ball:'#ffe08a',wolke:'#f7b79c',licht:1},
 nacht:{s:['#12213f','#19305a','#223f70','#2f5386'],ball:'#f4f1dc',wolke:'#2f4f80',licht:1}};
export const umgebung=(d=new Date())=>{const mo=d.getMonth(),h=d.getHours()+d.getMinutes()/60;const j=mo<2||mo===11?'winter':mo<5?'fruehling':mo<8?'sommer':'herbst';
 const [auf,ab]=[[8.2,16.8],[7.5,17.7],[6.6,18.5],[6.4,20.2],[5.5,21],[5.2,21.6],[5.5,21.4],[6.2,20.6],[7,19.5],[7.8,18.4],[7.6,16.8],[8.200,16.400]][mo];return{jahr:j,zeit:h<auf-.4||h>ab+.7?'nacht':h>ab-.9||h<auf+.4?'abend':'tag'}};
const tanne=(x,y,s,f,sn)=>`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><path d="M-2 0h4v5h-4z" fill="#5b4330"/><path d="M0-40L13-16H7L16 1H-16L-7-16H-13Z" fill="${f}"/><path d="M0-40L13-16H7L16 1H0Z" fill="#00000018"/>${sn?'<path d="M0-40L7.500-26L2-29L-2-25L-7.500-26ZM-13-16L-7-20L0-15L7-20L13-16H7L9-12L0-9L-9-12L-7-16Z" fill="#fff"/>':''}</g>`;
const laub=(x,y,s,f,sn)=>`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})"><path d="M-2.500-12h5V4h-5z" fill="#6a4c34"/><path d="M0-42C12-42 18-33 16-25C22-17 14-8 0-8C-14-8-22-17-16-25C-18-33-12-42 0-42Z" fill="${f}"/><path d="M0-42C12-42 18-33 16-25C22-17 14-8 0-8C8-16 10-32 0-42Z" fill="#00000014"/>${sn?'<path d="M-14-30C-12-39-6-42 0-42C7-42 13-38 15-31C9-35 6-29 0-32C-5-35-9-28-14-30Z" fill="#fff"/>':''}</g>`;
const haus=(x,y,s,dach,licht,sn,b=44)=>{const f=licht?'#ffd766':'#7fa3b3';return `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V-34H${b}V0Z" fill="#fbf6ea"/><path d="M${b*.6} 0V-34H${b}V0Z" fill="#efe6d3"/>
<path d="M0-17H${b}M0-34H${b}M1.500 0V-34M${b-1.500} 0V-34M${b/3} 0V-34M${b*2/3} 0V-34M2-17L${b/3}-34M${b-2}-17L${b*2/3}-34" stroke="#6b3b26" stroke-width="2.600"/><path d="M${b*.42}-29h7v8h-7zM${b*.08+1}-13h7v8h-7zM${b*.76}-13h7v8h-7z" fill="${f}"/><path d="M${b*.42} 0v-12h7V0z" fill="#6b3b26"/>
<path d="M-5-33L${b*.18}-60H${b*.82}L${b+5}-33Z" fill="${sn?'#f8fbfc':dach}"/><path d="M${b*.55}-60H${b*.82}L${b+5}-33H${b*.7}Z" fill="#00000014"/><path d="M${b*.7}-66h5v9h-5z" fill="#8b4a36"/></g>`};
const kirche=(x,y,s,licht,sn)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M18 0V-34H66V0Z" fill="#fdf9ef"/><path d="M14-33L24-54H70L70-33Z" fill="${sn?'#f8fbfc':'#55606e'}"/><path d="M0 0V-70H22V0Z" fill="#fffdf6"/><path d="M13 0V-70H22V0Z" fill="#eee7d8"/>
<path d="M-3-70H25C25-80 16-82 15-88C20-93 14-98 11-108C8-98 2-93 7-88C6-82-3-80-3-70Z" fill="#46525f"/><path d="M11-108V-120M7-115h8" stroke="#d9a520" stroke-width="2.200"/><circle cx="11" cy="-56" r="5" fill="#fff" stroke="#46525f" stroke-width="1.600"/><path d="M11-59v3h2.500" stroke="#46525f" stroke-width="1.300" fill="none"/><path d="M30-22a4 4 0 0 1 8 0v12h-8zM46-22a4 4 0 0 1 8 0v12h-8zM7-36a4 4 0 0 1 8 0v10H7z" fill="${licht?'#ffd766':'#7fa3b3'}"/></g>`;
// Meisterturm: Stahlgitterturm auf dem Kapellenberg
export const turm=(x,y,s,fahne)=>`<g transform="translate(${x} ${y}) scale(${s})" stroke-linecap="round"><path d="M-15 0L-6-84M15 0L6-84M-13.500-14H13.500M-11.500-32H11.500M-9.500-50H9.500M-8-66H8M-15 0L12-14M15 0L-12-14M-13-14L10-32M13-14L-10-32M-11-32L9-50M11-32L-9-50M-9-50L7-66M9-50L-7-66M-7-66L6-84M7-66L-6-84" stroke="#3e4a58" stroke-width="2.400" fill="none"/>
<path d="M-13-84H13V-88H-13Z" fill="#2c3642"/><path d="M-12-88V-96H12V-88M-6-88V-96M0-88V-96M6-88V-96" stroke="#2c3642" stroke-width="1.800" fill="none"/><path d="M-14-103H14L0-114Z" fill="#b3402e"/><path d="M-10-96V-103M10-96V-103" stroke="#2c3642" stroke-width="2"/>${fahne?'<path d="M0-114V-142" stroke="#2c3642" stroke-width="2.400"/><path class="wehen" d="M0-142C10-147 16-137 27-142V-126C16-121 10-131 0-126Z" fill="#ffc21f"/>':''}</g>`;
const kapelle=(x,y,s,sn)=>`<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 0V-20H34V0Z" fill="#fffaf0"/><path d="M-3-19L6-34H31L37-19Z" fill="${sn?'#f8fbfc':'#6d5148'}"/><path d="M12-32V-42H22V-32Z" fill="#fffaf0"/><path d="M10-41L17-54L24-41Z" fill="#46525f"/><path d="M6-12a3 3 0 0 1 6 0v7H6zM22-12a3 3 0 0 1 6 0v7h-6z" fill="#7fa3b3"/></g>`;
const wolke=(x,y,s,f)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 0C-12 0-12-16 2-16C4-28 24-30 30-19C44-26 58-12 50 0Z" fill="${f}"/>`;
const WEG=[[[378,398],[470,374],[650,394],[694,352]],[[694,352],[734,314],[562,318],[560,284]],[[560,284],[558,250],[728,262],[738,228]],[[738,228],[744,198],[668,198],[680,170]],[[680,170],[688,150],[728,152],[752,140]]];
const bez=(p,t)=>[0,1].map(k=>(1-t)**3*p[0][k]+3*(1-t)**2*t*p[1][k]+3*(1-t)*t*t*p[2][k]+t**3*p[3][k]);
export const wegPunkt=t=>{const u=Math.min(.9999,Math.max(0,t))*5,i=Math.floor(u);const a=bez(WEG[i],u-i),b=bez(WEG[i],Math.min(1,u-i+.02));return{x:a[0],y:a[1],s:1-.72*Math.min(1,t),links:b[0]<a[0]}};
const abstand=(x,y)=>{let d=1e9;for(let i=0;i<=80;i++){const p=wegPunkt(i/80);d=Math.min(d,Math.hypot(p.x-x,(p.y-y)*1.300))}return d};
const bergY=x=>{const P=[[300,400],[430,330],[520,286],[590,222],[650,166],[700,134],[755,122],[815,136],[880,196],[960,252],[1050,306],[1200,350]];for(let i=1;i<P.length;i++)if(x<=P[i][0]){const t=(x-P[i-1][0])/(P[i][0]-P[i-1][0]);const u=t*t*(3-2*t);return P[i-1][1]+(P[i][1]-P[i-1][1])*(t*.5+u*.5)}return 350};
export function landschaft({jahr='sommer',zeit='tag'}={},fahne=false){
  const J=JAHR[jahr],Z=ZEIT[zeit],r=rnd(7),sn=J.schnee;let s=`<path fill="${Z.s[0]}" d="M0-200H1200V400H0Z"/><path fill="${Z.s[1]}" d="M0 60C260 20 520 84 800 48S1100 30 1200 60V400H0Z"/><path fill="${Z.s[2]}" d="M0 130C300 100 500 152 820 118S1120 110 1200 128V400H0Z"/><path fill="${Z.s[3]}" d="M0 196C240 170 560 214 860 182S1140 178 1200 192V400H0Z"/>`;
  if(zeit==='nacht'){for(let i=0;i<70;i++)s+=c((r()*1200).toFixed(0),(r()*170-20).toFixed(0),(.8+r()*1.300).toFixed(1),'#fff','opacity=".8"');s+=`<path d="M478 36A28 28 0 1 0 496 78A23 23 0 0 1 478 36Z" fill="${Z.ball}"/>`}else s+=c(470,zeit==='abend'?170:66,28,Z.ball);
  s+=wolke(560,58,1.100,Z.wolke)+wolke(400,120,.8,Z.wolke)+wolke(150,80,1.300,Z.wolke)+wolke(960,70,1.400,Z.wolke);
  // Feldberg mit seinen Türmen, dahinter der Taunuskamm
  s+=`<g fill="${J.h1}"><path d="M0 250C120 206 240 214 350 188C420 170 470 158 520 166C620 182 700 214 860 196C1000 180 1100 214 1200 206V400H0Z"/><path d="M470 164h7v-26h-7zM486 163h5v-34l-2.500-14l-2.500 14zM500 165h9v-18h-9z"/></g>`;
  s+=`<path fill="${J.h2}" d="M0 286C140 250 260 270 380 246C480 228 520 250 600 262S900 236 1200 260V400H0Z"/>`;
  let b='M300 400';for(let x=310;x<=1200;x+=15)b+=`L${x} ${bergY(x).toFixed(1)}`;s+=`<path d="${b}V400Z" fill="${J.berg}"/><path d="M755 122C770 190 850 240 880 300C900 340 960 380 1000 400H1200V350L1050 306L960 252L880 196L815 136Z" fill="${J.berg2}"/>`;
  s+=turm(764,138,.62,fahne);
  // Bäume hinter dem Weg, von oben nach unten
  const B=[];for(let i=0;i<420&&B.length<130;i++){const x=440+r()*640,y=128+r()*262;if(y<bergY(x)+7||abstand(x,y-6)<17+y*.045||Math.hypot(x-764,y-138)<20||(x>604&&x<668&&y>206&&y<252)||(x<610&&y>305))continue;if(B.some(q=>Math.hypot(q[0]-x,(q[1]-y)*1.600)<13+y*.018))continue;B.push([x,y,r()])}
  B.push([620,330,.2],[588,338,.8]);
  const teile=B.map(([x,y,k])=>[y,(k<.6?tanne:laub)(x,y,.34+(y-120)/270*.62,(k<.6?J.tanne:J.laub)[Math.floor(k*97)%(k<.6?2:J.laub.length)],sn)]);
  teile.push([246,kapelle(618,246,.8,sn)]);
  // Weg mit nach oben schmaler werdender Spur
  const br=[25,19,14,10,7];for(const [k,p] of [...WEG.entries()].reverse())s+=`<path d="M${p[0]}C${p[1]} ${p[2]} ${p[3]}" fill="none" stroke="${J.weg}" stroke-width="${br[k]}" stroke-linecap="round"/>`;
  s+=teile.sort((a,b)=>a[0]-b[0]).map(t=>t[1]).join('');
  const L=Z.licht;if(zeit==='nacht')s+=`<path d="M0 250C120 206 240 214 350 188C420 170 470 158 520 166C620 182 700 214 860 196C1000 180 1100 214 1200 206V400H0Z${b}V400Z" fill="#17408c" opacity=".42"/>`;s+=`<path fill="${J.wiese2}" d="M0 330C120 310 260 322 420 338C400 360 340 400 320 400H0Z"/>`;
  s+=kirche(416,342,.86,L,sn)+haus(366,346,.86,'#b3402e',L,sn)+haus(486,346,.78,'#8d4a34',L,sn)+haus(528,340,.7,'#b3402e',L,sn,38)+haus(300,344,.95,'#8d4a34',L,sn)+haus(238,346,.9,'#b3402e',L,sn)+haus(160,350,1,'#a5452f',L,sn)+haus(80,352,.95,'#8d4a34',L,sn)+haus(20,352,.9,'#b3402e',L,sn);
  for(const [x,y,z,k] of [[350,352,.9,1],[128,356,1,1],[214,352,.8,0],[470,352,.7,0],[566,346,.6,1],[60,360,.9,0]])s+=(k?laub:tanne)(x,y,z,(k?J.laub:J.tanne)[1],sn);
  s+=`<path fill="${J.wiese}" d="M0 362C140 348 260 352 372 372C420 386 460 392 520 396L540 400H0Z"/><path fill="${J.wiese}" d="M720 400C800 374 960 366 1200 376V400Z"/>`;
  for(const [x,y,z,k] of [[860,398,1.300,0],[905,404,1.500,1],[800,402,.95,1],[1010,400,1.400,0],[1100,404,1.500,1]])s+=(k?laub:tanne)(x,y,z,(k?J.laub:J.tanne)[0],sn);
  if(sn)for(let i=0;i<60;i++)s+=c((r()*1200).toFixed(0),(r()*340).toFixed(0),(1.200+r()*1.600).toFixed(1),'#fff','opacity=".9"');
  if(zeit==='nacht')s+=`<path d="M0 300H1200V400H0Z" fill="#12306e" opacity=".2"/>`;
  return s;
}
// Streifen für das Rennen, nahtlos wiederholbar, 960 breit
export function streifen({jahr,zeit}){
  const J=JAHR[jahr],Z=ZEIT[zeit],r=rnd(21),sn=J.schnee,svg=(h,i)=>`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 ${h}" width="960" height="${h}">${i}</svg>`;
  const hinten=`<path fill="${J.h1}" d="M0 110C120 60 200 70 300 90S480 40 600 60S800 120 960 110V200H0Z"/><path fill="${J.h2}" d="M0 146C160 110 300 150 460 130S760 110 960 146V200H0Z"/>`+turm(604,64,.5,false)+wolke(120,40,1,Z.wolke)+wolke(420,30,.8,Z.wolke)+wolke(780,46,1.100,Z.wolke);
  let v='';const dinge=[];for(let i=0;i<26;i++){const x=22+i*36+r()*12;if([3,4,5,12,13,14,15,21,22].includes(i))continue;dinge.push((r()<.55?tanne:laub)(x,128,.8+r()*.55,(r()<.5?J.tanne:J.laub)[Math.floor(r()*2)],sn))}
  v+=`<path fill="${J.berg}" d="M0 112C100 104 220 118 340 110S700 104 960 112V160H0Z"/>`+dinge.join('')+haus(118,130,1.050,'#b3402e',Z.licht,sn)+haus(172,130,.95,'#8d4a34',Z.licht,sn)+kirche(436,130,.98,Z.licht,sn)+haus(516,130,1,'#b3402e',Z.licht,sn)+kapelle(770,130,1.300,sn);
  if(zeit==='nacht')v+='';
  return{himmel:Z.s,hinten:svg(200,hinten),vorn:svg(160,v),wiese:J.wiese,wiese2:J.wiese2,weg:J.weg,nacht:zeit==='nacht'};
}
// ---------- Karte: OpenStreetMap-Daten, vereinfacht ----------
const KA={main:['700,297 674,324 666,347 668,367 682,403 682,425 669,439 628,472 608,500 499,564 485,579 480,589 469,631 462,648 455,657 413,689'],
 bach:['212,0 217,6 220,23 231,31 233,46 257,64 263,85 270,84 278,88 277,99 281,105 278,114 282,121 308,138 330,178 322,196 326,238 321,252 324,269 334,271 337,282 350,288 358,300 374,304 380,313 410,320 418,317 447,325 464,333 512,376 524,373 563,421 570,435 574,452 586,462 590,459 601,474 618,487'],
 a66:'-11,479 376,483 392,480 483,392 531,337 535,317 523,262 531,242 695,147',
 wald:['117,232 116,271 134,280 134,287 143,287 154,313 171,331 177,318 185,317 178,309 179,294 172,293 169,283 178,277 183,256 179,256 177,241 168,249 167,242 174,241 179,225 166,221 176,219 174,211 170,211 174,202 159,207 165,213 130,212','78,215 81,256 72,271 79,284 86,272 96,278 92,273 103,273 110,268 119,226 142,196 115,181 70,188','274,223 282,224 286,236 315,228 317,193 321,188 323,179 310,157 303,184 309,188 281,189 278,162 261,182 228,188 223,197 234,207 227,210 269,202 274,220','210,143 220,155 220,172 218,184 260,181 278,161 276,148 260,150 262,139 246,135 272,127 275,111 246,113 233,133','474,500 470,494 480,478 506,463 426,570 408,571 428,540 463,505','557,573 584,565 590,540 603,541 599,558 632,546 604,517 578,542 539,592','549,608 554,601 616,585 630,593 611,610 582,625 540,641','36,191 29,199 14,157 38,138 50,153','330,232 352,214 372,226 384,206 372,176 348,170 336,190']};
export const kx=lon=>(lon-8.340)*3649, ky=lat=>(50.140-lat)*5684;
const ORTE=[['Hofheim',326,312,1],['Kriftel',470,338,1],['Hattersheim',618,388,1],['Marxheim',300,404],['Diedenbergen',262,466],['Langenhain',178,184],['Lorsbach',352,132],['Wallau',118,458],['Wildsachsen',96,140],['Okriftel',612,520],['Eddersheim',420,592]];
export function karte(schulen,punkte,meine,ort){
  const max=Math.max(1,...Object.values(punkte||{}).map(p=>p[0]));const erste=Object.entries(punkte||{}).sort((a,b)=>b[1][0]-a[1][0])[0];
  let s='<path d="M-400-200H1200V900H-400Z" fill="#dcebc6"/>';
  s+='<g fill="#a9cf98">'+KA.wald.map(p=>`<polygon points="${p}" stroke="#a9cf98" stroke-width="10" stroke-linejoin="round"/>`).join('')+'</g>';
  const r=rnd(5);for(const p of KA.wald){const q=p.split(' ').map(a=>a.split(',').map(Number)),cx=q.reduce((a,b)=>a+b[0],0)/q.length,cy=q.reduce((a,b)=>a+b[1],0)/q.length;for(let i=0;i<5;i++)s+=tanne(cx+(r()-.5)*44,cy+(r()-.5)*44,.36,'#4f8f63')}
  s+=`<polyline points="${KA.a66}" fill="none" stroke="#fff" stroke-width="11"/><polyline points="${KA.a66}" fill="none" stroke="#f0b64a" stroke-width="7"/>`;
  s+=KA.bach.map(p=>`<polyline points="${p}" fill="none" stroke="#7fbfdb" stroke-width="5" stroke-linejoin="round"/>`).join('')+KA.main.map(p=>`<polyline points="${p}" fill="none" stroke="#5fa9cd" stroke-width="30" stroke-linejoin="round"/>`).join('');
  s+=turm(353,238,.42,true)+'<g transform="translate(500 385) rotate(-44)"><rect x="-15" y="-9" width="30" height="17" rx="3" fill="#2b6fb0"/><text y="4.500" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">A 66</text></g><text transform="translate(676 384) rotate(74)" text-anchor="middle" font-size="14" font-style="italic" fill="#fff">Main</text>';
  s+=ORTE.map(([n,x,y,g])=>`<text x="${x}" y="${y}" text-anchor="middle" font-size="${g?18:14}" font-weight="700" fill="#26433c" stroke="#dcebc6" stroke-width="4" paint-order="stroke" ${g?'letter-spacing=".5"':'opacity=".8"'}>${n}</text>`).join('');
  s+=[...schulen].sort((a,b)=>b.lat-a.lat).map(q=>{const p=(punkte||{})[q.id],h=p?12+30*p[0]/max:0,x=kx(q.lon),y=ky(q.lat),ich=q.id===meine,f=ich?'#e0483a':'#2b7fa3';
   return `<g class="schule" data-s="${q.id}" tabindex="0" role="button" aria-label="${q.name}, ${p?p[0]:0} Punkte" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="25" cy="-6" fill="transparent"/>${ich?'<ellipse cy="6" rx="24" ry="9" fill="#e0483a" opacity=".28"/>':''}
   ${p?`<path d="M9-14V${-22-h}" stroke="#23262f" stroke-width="2.600"/><path class="wehen" d="M9${-22-h}l20 6.500l-20 6.500z" fill="${erste&&erste[0]===q.id?'#ffc21f':f}" stroke="#23262f" stroke-width="1"/>`:''}
   <path d="M-15 6V-9H15V6Z" fill="#fffaf0"/><path d="M3 6V-9H15V6Z" fill="#ebe0cb"/><path d="M-19-8L0-22L19-8Z" fill="${p||ich?f:'#8a98a0'}"/><path d="M-3 6v-8h6v8zM-11-4h5v5h-5zM6-4h5v5H6z" fill="#5a6b74"/></g>`}).join('');
  if(ort){const x=kx(ort.lon),y=ky(ort.lat);if(x>-60&&x<760&&y>-40&&y<740)s+=`<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle class="puls" r="13" fill="#1769d6" opacity=".25"/><circle r="8" fill="#fff"/><circle r="5.500" fill="#1769d6"/></g>`}
  return `<svg class="karte" viewBox="42 92 640 560" role="group" aria-label="Karte der Grundschulen">${s}</svg>`;
}
// ---------- Pokal, Abzeichen, Symbole ----------
export const pokal=(platz=1,k='')=>{const f=[['#ffc21f','#e39a0c','#fff0b8'],['#cfd6de','#a9b3bf','#ffffff'],['#dd9560','#bd7440','#ffd9bd']][Math.min(platz,3)-1];return `<svg class="pokal ${k}" viewBox="0 0 64 72" aria-hidden="true"><path d="M14 12H4C4 26 10 34 20 35M50 12H60C60 26 54 34 44 35" fill="none" stroke="${f[1]}" stroke-width="5" stroke-linecap="round"/><path d="M12 5H52C53 26 47 43 32 44C17 43 11 26 12 5Z" fill="${f[0]}"/><path d="M32 5H52C53 26 47 43 32 44Z" fill="${f[1]}"/><path d="M18 10C18 22 20 30 25 35" stroke="${f[2]}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M28 43H36V54H28Z" fill="${f[1]}"/><path d="M18 54H46L49 66H15Z" fill="#3b2a20"/><path d="M26 57.500H38V62.500H26Z" fill="${f[0]}"/></svg>`};
const G={ // Zeichen in der Mitte der Abzeichen, 48 x 48
 rad:'<g fill="none" stroke="#fff" stroke-width="4"><circle cx="24" cy="24" r="14"/><path d="M24 10V38M10 24H38M14 14L34 34M34 14L14 34" stroke-width="2.600"/></g>',
 flamme:'<path d="M25 4C27 14 38 18 38 30C38 39 32 44 24 44C16 44 10 39 10 31C10 24 15 21 16 14C20 16 21 19 21 22C25 18 26 11 25 4Z" fill="#fff"/><path d="M24 42C19 42 17 38 17 35C17 30 22 29 24 24C27 29 31 31 31 35C31 39 28 42 24 42Z" fill="#ffc21f"/>',
 blitz:'<path d="M28 3L10 27H22L18 45L38 19H25Z" fill="#fff"/>',schwert:'<g stroke="#fff" stroke-width="4.600" stroke-linecap="round"><path d="M10 8L36 36M38 8L12 36M31 41L41 31M7 31L17 41"/></g>',
 turm:'<g transform="translate(24 45) scale(.36)">'+turm(0,0,1,false).replace(/#3e4a58|#2c3642|#b3402e/g,'#fff')+'</g>',stern:'<path d="M24 5L30 18L44 20L34 30L36 44L24 37L12 44L14 30L4 20L18 18Z" fill="#fff"/>',
 haken:'<path d="M9 25L20 36L40 12" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>',pfote:'<g fill="#fff"><ellipse cx="24" cy="32" rx="11" ry="9"/><ellipse cx="10" cy="21" rx="4.500" ry="6"/><ellipse cx="19" cy="12" rx="4.500" ry="6.500"/><ellipse cx="30" cy="12" rx="4.500" ry="6.500"/><ellipse cx="39" cy="21" rx="4.500" ry="6"/></g>',
 krone:'<path d="M6 14L15 24L24 9L33 24L42 14L38 38H10Z" fill="#fff"/>',kelch:'<path d="M12 7H36C36 22 32 29 27 31V37H33V42H15V37H21V31C16 29 12 22 12 7Z" fill="#fff"/>'};
const zahl=(t,g=20)=>`<text x="24" y="${24+g*.350}" text-anchor="middle" font-family="Lilita One,sans-serif" font-size="${g}" fill="#fff">${t}</text>`;
export const abzeichen=(z,f,an)=>{const a=an?f:'#c5cfd0',b=an?dunkler(f):'#aeb9bb';return `<svg viewBox="0 0 80 80" aria-hidden="true"><path d="M40 2L72 20V58L40 78L8 58V20Z" fill="${b}"/><path d="M40 7L67.500 22.500V55L40 72.500L12.500 55V22.500Z" fill="${a}"/><path d="M40 7L67.500 22.500V55L40 40Z" fill="#ffffff1f"/><g transform="translate(16 16)" ${an?'':'opacity=".75"'}>${/^\d/.test(z)?zahl(z,z.length>3?16:21):G[z]}</g></svg>`};
const I=(d,x='')=>`<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.400" stroke-linecap="round" stroke-linejoin="round" ${x}>${d}</svg>`;
export const ICON={spiel:I('<path d="M3 13h13l4 4H4z"/><circle cx="7" cy="19" r="2"/><circle cx="17" cy="19" r="2"/><circle cx="9.500" cy="7.500" r="3.500"/>'),karte:I('<path d="M9 4L3 6.500V20l6-2.500 6 2.500 6-2.500V4l-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>'),liga:I('<path d="M4 21v-8h5v8M9.500 21V5h5v16M15 21v-6h5v6"/>'),samm:I('<path d="M7 4h10v5a5 5 0 0 1-10 0zM12 14v4M8 21h8M7 5H4c0 3 1 5 3.500 5.500M17 5h3c0 3-1 5-3.500 5.500"/>'),
 zahn:I('<path d="M4 7h7M17 7h3M4 17h3M13 17h7"/><circle cx="14" cy="7" r="2.800"/><circle cx="10" cy="17" r="2.800"/>'),zu:I('<path d="M5 5l14 14M19 5L5 19"/>'),zurueck:I('<path d="M15 5l-7 7 7 7"/>'),ort:I('<path d="M12 21s-7-6.200-7-11.500a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/>'),
 ton:I('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11"/>'),stumm:I('<path d="M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5"/>'),weg:I('<path d="M9 5h11v14H9l-6-7z"/><path d="M12 9.500l5 5M17 9.500l-5 5"/>'),ok:I('<path d="M4 12.500l5.500 5.500L20 6.500"/>','style="stroke-width:3.400"'),geschenk:I('<path d="M4 11h16v10H4zM3 7h18v4H3zM12 7v14M12 7C9 7 7 6 7 4.500S10 2 12 7c2-5 5-4 5-2.500S15 7 12 7z"/>')};
