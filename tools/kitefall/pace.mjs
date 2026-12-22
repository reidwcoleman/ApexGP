// node tools/kitefall/pace.mjs [tag] [bare] : a whole match of bots, not drawn: how many are left each minute, how long they live, and what gets them
import { chromium } from 'playwright-core';
const b=await chromium.launch({channel:'chrome',headless:true,args:['--use-angle=metal','--enable-gpu']}),p=await b.newPage({viewport:{width:640,height:400}});p.on('pageerror',e=>console.log('ERR',e.message));
await p.goto('http://localhost:5291/kitefall.html',{waitUntil:'commit'});await p.waitForFunction(()=>window.kf?.menu&&document.getElementById('loading').classList.contains('done'),null,{timeout:120000});
console.log(process.argv[2]??'',await p.evaluate(async bare=>{kf.hold=true;kf.noDraw=true;kf.solo();const m=kf.m;m.bare=bare;m.viewer=null;kf.me.alive=false;kf.me.b.y=500;
const by={},on=m.on,left=[],life=[],landed=new Map(),dealt={};let first=0;m.on=a=>{if(a.t==='elim'){const v=m.byId.get(a.id),k=m.byId.get(a.by);if(!v.npc){const n=k?.npc?'npc':a.w||'?';by[n]=(by[n]||0)+1;if(landed.has(a.id))life.push(m.t-landed.get(a.id));if(!first)first=m.t}}on(a)};
let n=0;while(!m.over&&m.t<1150){m.update(1/60);if(++n%60)continue;if(m.t%60<1)left.push(m.left);for(const a of m.actors)if(a.alive&&!a.air&&!a.npc&&a.ai&&!landed.has(a.id))landed.set(a.id,m.t);if(n%600===0)await new Promise(r=>setTimeout(r))}
life.sort((a,b)=>a-b);return JSON.stringify({t:Math.round(m.t),over:m.over,first:Math.round(first),left,medianLife:Math.round(life[life.length>>1]),diedWithin30sOfLanding:life.filter(x=>x<30).length,by})},process.argv[3]==='bare'));await b.close();
