import {chromium} from 'playwright-core';import {writeFileSync} from 'fs';
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
const p=await br.newPage({viewport:{width:900,height:900}});p.on('pageerror',e=>console.log('ERR',e.stack));p.on('console',m=>{if(!/GL Driver/.test(m.text()))console.log(m.type(),m.text().slice(0,300))});await p.goto('http://127.0.0.1:8123/_t/publikum.html');await p.waitForFunction('window.da',null,{timeout:20000});
const R=[0,11,2,13,4,15,6,17,1,12,3,14,5,16,7,18,8,19,9,10];for(let i=0;i<20;i++)await p.evaluate(([i,n])=>person(i,n),[i,'p'+String(R[i]).padStart(2,'0')]);
const u=await p.evaluate(()=>fertig());writeFileSync('/home/claude/bau/seiten/figuren/publikum.webp',Buffer.from(u.split(',')[1],'base64'));await br.close();
