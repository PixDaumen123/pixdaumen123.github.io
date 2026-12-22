const LOKAL=location.hostname==='localhost';
const BASIS=LOKAL?location.origin:'https://ikjcmqlafpynogzirndz.supabase.co';
const SCHLUESSEL='sb_publishable_nVLP1o5FMsxNcbouualJHg_wWLNJWiy'; // öffentlicher Schlüssel, Zugriff nur über geprüfte Funktionen
const ruf=async(pfad,daten)=>{const a=new AbortController(),t=setTimeout(()=>a.abort(),12000);
  try{const r=await fetch(BASIS+pfad,{method:'POST',signal:a.signal,headers:{apikey:SCHLUESSEL,'Content-Type':'application/json'},body:JSON.stringify(daten||{})});const j=await r.json().catch(()=>null);
    if(!r.ok)throw new Error(j&&(j.message||j.fehler)||'netz');return j}finally{clearTimeout(t)}};
export const rpc=(name,daten)=>ruf('/rest/v1/rpc/'+name,daten);
export const abgeben=daten=>ruf('/functions/v1/rechenliga',daten);
export const $=(s,e=document)=>e.querySelector(s), $$=(s,e=document)=>[...e.querySelectorAll(s)];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const lies=(k,f=null)=>{try{return JSON.parse(localStorage.getItem('rl_'+k))??f}catch{return f}};
export const merke=(k,v)=>{try{v===null?localStorage.removeItem('rl_'+k):localStorage.setItem('rl_'+k,JSON.stringify(v))}catch{}};
export const tausend=n=>String(n).replace(/\B(?=(\d{3})+(?!\d))/g,'.');
export const meldung=t=>{$('.meldung')?.remove();const e=document.createElement('div');e.className='meldung';e.setAttribute('role','status');e.textContent=t;document.body.append(e);setTimeout(()=>e.remove(),2800)};
export const fehlertext=e=>e.message==='zu_oft'?'Zu viele Versuche. Bitte später noch einmal.':'Keine Verbindung. Bitte versuch es noch einmal.';
export const decke=(html,verdrahten)=>{const vor=document.activeElement,d=document.createElement('div');d.className='decke';d.innerHTML=`<div role="dialog" aria-modal="true">${html}</div>`;
  const zu=()=>{d.remove();removeEventListener('keydown',taste);vor?.focus?.()};const taste=e=>{if(e.key==='Escape')zu()};addEventListener('keydown',taste);
  d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-zu]'))zu()});document.body.append(d);verdrahten?.(d,zu);($('input,button',d))?.focus();return zu};
export const frage=(titel,text,ja,tun,nein='Abbrechen')=>decke(`<h2>${titel}</h2>${text?`<p>${text}</p>`:''}<div class="zwei"><button class="knopf" data-zu>${nein}</button><button class="knopf rot" id="ja">${ja}</button></div>`,(d,zu)=>{$('#ja',d).onclick=()=>{zu();tun()}});
export const kopiere=async t=>{try{await navigator.clipboard.writeText(t);meldung('Kopiert')}catch{decke(`<h2>Zum Kopieren markieren</h2><p style="user-select:all;white-space:pre-line">${esc(t)}</p><button class="knopf" data-zu>Fertig</button>`)}};
// Kalender: Season = Jahr, Round = Kalenderwoche. Ende Freitag 20 Uhr (deutsche Zeit)
export const roundVon=d=>{const t=new Date(d+'T12:00:00Z');t.setUTCDate(t.getUTCDate()+4-(t.getUTCDay()||7));const j=t.getUTCFullYear();return{season:j,round:Math.ceil(((t-Date.UTC(j,0,1))/864e5+1)/7)}};
export const heuteDe=(d=new Date())=>d.toLocaleDateString('sv-SE',{timeZone:'Europe/Berlin'});
export const bisEnde=()=>{const b=new Date(new Date().toLocaleString('en-US',{timeZone:'Europe/Berlin'}));const e=new Date(b);e.setDate(b.getDate()-((b.getDay()+6)%7)+4);e.setHours(20,0,0,0);const m=Math.floor((e-b)/6e4);if(m<0)return null;const t=Math.floor(m/1440),h=Math.floor(m%1440/60);return t?`${t} ${t===1?'Tag':'Tage'} und ${h} Std.`:h?`${h} Std. und ${m%60} Min.`:`${m} Min.`};
