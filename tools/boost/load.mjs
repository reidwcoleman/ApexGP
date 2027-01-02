// load.mjs <port> <map> [slower] [weather]: Chromebook-mode load on a slow processor and a school's line; what's fetched, long tasks, sound start, memory
import { chromium } from 'playwright-core';
import { CHROME, ANGLE } from '../chrome.mjs';
const [port,map='park',rate='6',wx='clear']=process.argv.slice(2);
const b=await chromium.launch({executablePath:CHROME,headless:true,args:[ANGLE,'--enable-gpu','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required','--mute-audio']}); const p=await b.newPage({viewport:{width:1366,height:768}});
const c=await p.context().newCDPSession(p); await c.send('Network.enable'); await c.send('Network.emulateNetworkConditions',{offline:false,latency:40,downloadThroughput:20e6/8,uploadThroughput:5e6/8}); await c.send('Emulation.setCPUThrottlingRate',{rate:+rate});
let bytes=0; const big=[]; const by=new Map(); c.on('Network.responseReceived',e=>by.set(e.requestId,e.response.url)); c.on('Network.loadingFinished',e=>{bytes+=e.encodedDataLength;big.push([e.encodedDataLength,(by.get(e.requestId)||'').split('/').pop()]);});
let line=''; p.on('console',m=>{if(/loaded in/.test(m.text()))line=m.text();}); p.on('pageerror',e=>console.log('ERR',e.message));
await p.addInitScript(()=>{window.__long=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.__long.push([Math.round(e.startTime),Math.round(e.duration)]);}).observe({type:'longtask',buffered:true});});
const t0=Date.now(); await p.goto(`http://localhost:${port}/boost.html?map=${map}&weather=${wx}&time=day&chromebook=1&settle=0`); await p.waitForFunction(()=>window.__ready,null,{timeout:90000}); const ready=Date.now()-t0, at=bytes;
await p.waitForTimeout(2500);
const r=await p.evaluate(async()=>{const g=window.__boost;const L=window.__long.slice();let snd=0;if(!g.audio.ctx||true){const A=g.audio.constructor;const a=new A();const t=performance.now();a.unlock();snd=performance.now()-t;a.ctx.close();}const i=g.stage.renderer.info;return{L:L.sort((a,b)=>b[1]-a[1]).slice(0,5),snd,tex:i.memory.textures,geo:i.memory.geometries,tris:i.render.triangles,calls:i.render.calls};});
console.log(`:${port} ${map} ${rate}x: ready ${ready} ms, ${(at/1e6).toFixed(2)} MB by then (${(bytes/1e6).toFixed(2)} later); sound start ${r.snd.toFixed(0)} ms; ${r.tris} tris ${r.calls} draws ${r.tex} textures; longest tasks ${r.L.map(x=>x[1]+'@'+x[0]).join(' ')}\n   ${line}\n   biggest: ${big.sort((a,b)=>b[0]-a[0]).slice(0,12).map(x=>x[1]+' '+(x[0]/1024|0)).join(', ')}`);
await b.close();
