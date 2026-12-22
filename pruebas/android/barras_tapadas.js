const { chromium } = require('playwright'); const M = require('../auditoria/mock.js');
(async()=>{const nav=await chromium.launch({executablePath:'/usr/bin/google-chrome'});for(const [n,w,h] of [['v',384,832],['h',832,384]]){
const ctx=await nav.newContext({viewport:{width:w,height:h},screen:{width:w,height:h},userAgent:'Mozilla/5.0 (Linux; Android 16) Chrome/136 Mobile SamsungBrowser/29',isMobile:true,hasTouch:true,serviceWorkers:'block'});const p=await ctx.newPage();await M.instalar(p);
await p.addInitScript(()=>{const m=window.matchMedia.bind(window);window.matchMedia=q=>q.includes('standalone')?{matches:true,addEventListener(){}}:m(q)});
for(const [k,r] of [['p','partida/RONDA001/PARTIDA1'],['a','ajustes/preferencias'],['e','editor/0']]){await p.goto('http://localhost:8123/#/'+r);await p.waitForTimeout(1300);
console.log(n,k,JSON.stringify(await p.evaluate(()=>({vp:document.querySelector('meta[name=viewport]').content,volver:document.querySelector('#btnMenu').getBoundingClientRect().top,nav:document.querySelector('.navPartida')?innerHeight-Math.max(...[...document.querySelectorAll('.navPartida button')].map(b=>b.getBoundingClientRect().bottom)):null,cap:document.querySelectorAll('canvas').length}))));
await p.screenshot({path:`/tmp/bar_${n}_${k}.png`})}}
await nav.close()})()
