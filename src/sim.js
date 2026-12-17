
const E=require("../engine.js");const rules=require("../rules.json");
function run(egg, style, seed){
 let a=seed>>>0; const rng=()=>{a=(a*1664525+1013904223)>>>0;return a/4294967296;};
 const g=E.createEngine(rules,{rng}); g.newGame(egg,1000);
 for(let d=0; d<12000 && g.getStatus().alive; d++){
  const s=g.getStatus();
  if(style!=="neglect"){
   if(s.call==="bedtime") g.act("lights");
   if(s.hunger<3 && !s.sleeping) g.act("feedMeat");
   if(s.strength<2 && !s.sleeping) g.act("feedVitamin");
   if(s.poops>0) g.act("clean");
   if(s.sick||s.injured) g.act("medicine");
   if(!s.sleeping && d%3===0 && style!=="lazy") g.act("train",{stat:["attack","defence","speed","hp","brains"][d%5]});
   if(!s.sleeping && d%5===0) g.act("praise");
   if(style==="overfeed" && s.hunger===4 && d%4===0){g.act("feedMeat");}
   if(!["baby1","baby2"].includes(s.stage)&&!s.sleeping&&d%7===0 && style!=="lazy") g.act("battle");
  }
  g.advanceGameMinutes(30);
 }
 const s=g.getStatus();
 return egg+" "+style+" seed"+seed+": "+s.history.join(">")+" alive="+s.alive+" "+(s.deathCause||"")+" days="+s.ageDays+" cm="+s.careMistakes+" bond="+s.bond+" train="+s.training;
}
for (const egg of ["botamon","punimon"]) for (const st of ["good","lazy","overfeed","neglect"]) for (const seed of [1,2,3]) console.log(run(egg,st,seed));
