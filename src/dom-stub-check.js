// Minimal DOM stub: loads the page scripts and exercises buttons/time without a browser.
const fs=require("fs");
const html=fs.readFileSync(__dirname+"/../digimon-raiser.html","utf8");
const rulesJson=html.match(/<script id="rules-data" type="application\/json">([\s\S]*?)<\/script>/)[1];
const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
function El(id){ this.id=id; this.children=[]; this.dataset={}; this.style={}; this.classList={_s:new Set(),add(c){this._s.add(c)},remove(c){this._s.delete(c)},toggle(c,f){ if(f===undefined) f=!this._s.has(c); f?this._s.add(c):this._s.delete(c); return f;},contains(c){return this._s.has(c)}};
  this.textContent=""; this._html=""; this.clientWidth=400; this.clientHeight=300; this.offsetWidth=0; }
Object.defineProperty(El.prototype,"innerHTML",{get(){return this._html},set(v){this._html=String(v)}});
El.prototype.querySelector=function(){ return this._q || (this._q=new El("q")); };
El.prototype.appendChild=function(c){ this.children.push(c); };
El.prototype.closest=function(){ return this; };
El.prototype.scrollIntoView=function(){};
const els={};
const document={ handlers:{}, getElementById(id){ if(id==="rules-data"){ const e=els[id]||(els[id]=new El(id)); e.textContent=rulesJson; return e;} return els[id]||(els[id]=new El(id)); },
  createElement(t){ return new El(t); }, querySelector(sel){ if(sel.includes(".mon")) return els.spriteLayer && els.spriteLayer.innerHTML.includes("mon") ? new El("mon") : null; return new El(sel); },
  addEventListener(t,f){ (this.handlers[t]=this.handlers[t]||[]).push(f); }, hidden:false };
const store={};
const localStorage={ getItem:k=>store[k]||null, setItem:(k,v)=>{store[k]=String(v)} };
const window={ addEventListener(){} };
const timers=[]; global.requestAnimationFrame=()=>0;
const _si=global.setInterval; global.setInterval=(f,ms)=>{ timers.push(f); return 0; };
global.document=document; global.window=window; global.localStorage=localStorage;
global.confirm=()=>true;
for(const s of scripts) new Function("document","window","localStorage","requestAnimationFrame","setInterval", s)(document,window,localStorage,global.requestAnimationFrame,global.setInterval);
function click(id, data){ const b=document.getElementById(id); if(data) Object.assign(b.dataset,data); for(const h of document.handlers.click||[]) h({target:b}); }
document.getElementById("eggV1").onclick();
console.log("after egg:", els.banner.textContent, "| stats rows:", (els.stats.innerHTML.match(/<div>/g)||[]).length);
click("x",{act:"feedMenu"}); click("x",{act:"feedMeat"}); console.log("feed:", els.banner.textContent);
click("x",{train:"attack"}); console.log("train:", els.banner.textContent);
for (const a of ["praise","play","clean","lights","medicine","scold","battle"]) { click("x",{act:a}); console.log(a+":", els.banner.textContent); }
const realNow=Date.now; let fake=realNow(); Date.now=()=>fake; for(let i=0;i<600;i++){ fake+=1000; timers.forEach(f=>f()); }
console.log("after ticks:", els.stats.innerHTML.slice(0,200).replace(/<[^>]+>/g," "));
console.log("evo list:", els.evoList.innerHTML.replace(/<[^>]+>/g," ").slice(0,300));
console.log("sprite:", els.spriteLayer.innerHTML.length, "saved:", !!store["digimon-raiser-save-v1"]);
click("x",{act:"storeSelfAsPartner"}); console.log("partner:", els.banner.textContent);
console.log("dna info:", els.dnaInfo.innerHTML.replace(/<[^>]+>/g," "));
console.log("layer:", els.spriteLayer.innerHTML, "errors none");
