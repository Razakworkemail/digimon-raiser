const DigimonEngine=require("./engine.js");

(function(){
  "use strict";
  var RULES = JSON.parse(document.getElementById("rules-data").textContent);
  var SAVE_KEY = "digimon-raiser-save-v1";
  var engine = DigimonEngine.createEngine(RULES);
  var $ = function(id){ return document.getElementById(id); };

  // ---------- storage ----------
  function save(){
    try{ if(engine.hasGame()) localStorage.setItem(SAVE_KEY, JSON.stringify({ savedAt: Date.now(), data: engine.serialize() })); }catch(e){}
  }
  function loadSave(){
    try{
      var raw = localStorage.getItem(SAVE_KEY); if(!raw) return null;
      var obj = JSON.parse(raw);
      return engine.load(obj.data) ? obj : null;
    }catch(e){ return null; }
  }

  // ---------- sprites (original placeholder pixel art) ----------
  var SHAPES = {
    blob:      ["......####......","....########....","...##########...","..############..",".##############.",".##############.",".##############.","..############..","...##########...","....########...."],
    dino:      ["........#####...","........#...#...","........#####.#.","...##########...","..############..",".##.##########..",".#.###########..","...###########..","...###....###...","...##......##..."],
    amphibian: ["..##......##....","..###....###....",".##############.","################",".##############.","..############..","..###......###..",".###........###."],
    demon:     ["#....####....#..","##..######..##..",".############...","..##.####.##....","..##########....",".############.#.","##############..",".############...","...###..###.....","...##....##....."],
    flame:    [".......##.......","......####......",".....######.....","..#.########.#..","..############..",".##############.","..############..","...##########...","....###..###....","...###....###..."],
    serpent:  ["..........####..","..........#..#..","..........####..",".........###....","........###.....","..#######.......",".#########......","###########.....","..#########.....","....#####......."],
    slug:     ["................","...##########...","..############..",".##############.","################","################",".##############.","................"],
    cyborg:   ["........#####...","........##.##.#.","...##########...","..############..",".##.##########..","...###########..","...###....###...",".####......####."],
    round:    [".....######.....","...##########...","..############..",".##############.",".##############.",".##############.","..############..","...##########...",".....######....."],
    bear:     [".###........###.",".####......####.","..############..",".##############.",".##############.",".##############.","..############..","...###....###..."],
    quad:     ["..#.........#...","..##.......##...","..############..",".##############.","###############.","..############..","..###......###..","..##........##.."],
    bug:      ["#....####....#..",".#..######..#...",".############...","##############..",".##############.","..############..","...###....###..."],
    angel:    ["......####......","......#..#......","##....####....##","####.######.####","######.##.######",".####.####.####.","......####......","......##.##....."],
    bird:     [".........###....","........#####...",".......####.....","##...#######....",".###.########...","..###########...","...#########....","....###..###...."],
    whale:    ["................","..###########...","###############.","################","###############.","..###########...",".....##........."],
    plant:    ["....##..##......","...########.....","..##########....",".############...","..##########....","...###..###.....","..###....###...."],
    skeleton: ["........#####...","........#.#.#...","........#####...","...#.#######....","..###########...","...#.#######....",".....##..##.....","....###..###...."],
    alien:    ["...##########...","..############..",".####.####.####.",".##############.","..############..","....###..###....","...##......##..."],
    knight:   ["......####......",".....######.....","##...######...##","###.########.###",".##############.","...##########...","....###..###....","...###....###..."]
  };
  function shade(hex, amt){
    var n = parseInt(hex.slice(1),16), r=(n>>16)&255, g=(n>>8)&255, b=n&255;
    r=Math.max(0,Math.min(255,r+amt)); g=Math.max(0,Math.min(255,g+amt)); b=Math.max(0,Math.min(255,b+amt));
    return "#" + ((1<<24)+(r<<16)+(g<<8)+b).toString(16).slice(1);
  }
  function spriteSVG(sprite, opts){
    opts = opts || {};
    var rows = SHAPES[sprite.shape] || SHAPES.blob;
    var w = rows[0].length, h = rows.length, px = 6, out = "";
    var color = sprite.color || "#888";
    for (var y=0;y<h;y++) for (var x=0;x<w;x++){
      if (rows[y][x] !== "#") continue;
      var edge = (y===0 || rows[y-1][x] !== "#") || (x===0 || rows[y][x-1] !== "#");
      out += '<rect x="'+(x*px)+'" y="'+(y*px+6)+'" width="'+px+'" height="'+px+'" fill="'+(edge ? shade(color,35) : color)+'"/>';
    }
    // eyes
    var eyeY = 6 + Math.floor(h*0.3)*px, ex1, ex2;
    if (sprite.shape === "serpent" || sprite.shape === "dino" || sprite.shape === "cyborg" || sprite.shape === "skeleton" || sprite.shape === "bird"){ ex1 = 11*px; ex2 = 11*px; }
    else { ex1 = Math.floor(w*0.35)*px; ex2 = Math.floor(w*0.62)*px; }
    var eyes = opts.sleeping
      ? '<rect x="'+ex1+'" y="'+(eyeY+3)+'" width="8" height="2" fill="#1d1d1d"/>' + (ex1!==ex2?'<rect x="'+ex2+'" y="'+(eyeY+3)+'" width="8" height="2" fill="#1d1d1d"/>':'')
      : '<rect x="'+ex1+'" y="'+eyeY+'" width="6" height="7" fill="#fff"/><rect x="'+(ex1+2)+'" y="'+(eyeY+2)+'" width="3" height="4" fill="#1d1d1d"/>' +
        (ex1!==ex2 ? '<rect x="'+ex2+'" y="'+eyeY+'" width="6" height="7" fill="#fff"/><rect x="'+(ex2+2)+'" y="'+(eyeY+2)+'" width="3" height="4" fill="#1d1d1d"/>' : '');
    var flip = opts.flip ? ' transform="translate('+(w*px)+',0) scale(-1,1)"' : '';
    return '<svg viewBox="0 0 '+(w*px)+' '+(h*px+12)+'" shape-rendering="crispEdges"><g'+flip+'>'+out+eyes+'</g></svg>';
  }

  // ---------- wandering ----------
  var pos = { x: 120, y: 110, tx: 120, ty: 110, dir: 1 };
  function monEl(){ return document.querySelector("#spriteLayer .mon"); }
  function pickTarget(){
    var scr = $("screen");
    pos.tx = 10 + Math.random() * Math.max(10, scr.clientWidth - 140);
    pos.ty = 40 + Math.random() * Math.max(10, scr.clientHeight - 190);
  }
  setInterval(pickTarget, 3500);
  function animate(){
    var el = monEl();
    if (el){
      var st = engine.hasGame() ? engine.getStatus() : null;
      if (st && st.alive && !st.sleeping){
        var dx = pos.tx - pos.x, dy = pos.ty - pos.y;
        pos.x += dx * 0.02; pos.y += dy * 0.02;
        if (Math.abs(dx) > 2) pos.dir = dx < 0 ? -1 : 1;
      }
      el.style.transform = "translate("+pos.x+"px,"+pos.y+"px)";
    }
    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  // ---------- rendering ----------
  var lastSpriteKey = "";
  function hearts(n, max){ var s=""; for(var i=0;i<max;i++) s += i<n ? "♥" : "♡"; return s; }
  function setBanner(msg, warn){ var b=$("banner"); b.textContent = msg; b.className = "banner" + (warn ? " warn" : ""); }

  function render(){
    var has = engine.hasGame();
    var st = has ? engine.getStatus() : null;
    $("eggScreen").classList.toggle("hidden", has && st.alive);
    if (!has){ $("spriteLayer").innerHTML = ""; renderStatus(null); return; }
    if (!st.alive){
      $("spriteLayer").innerHTML = "";
      $("eggScreen").querySelector("b").textContent = st.name + " died (" + st.deathCause + "). An egg was left behind.";
      renderStatus(st);
      handleEvents();
      return;
    }
    $("eggScreen").querySelector("b").textContent = "Choose an egg";
    var key = st.species + "|" + st.sleeping + "|" + (pos.dir<0);
    var el = monEl();
    if (!el){ $("spriteLayer").innerHTML = '<div class="mon"><div class="bob"></div></div>'; el = monEl(); lastSpriteKey=""; }
    if (key !== lastSpriteKey){
      el.querySelector(".bob").innerHTML = spriteSVG(st.sprite, { sleeping: st.sleeping, flip: pos.dir<0 }) + '<div class="lbl">' + st.name + '</div>' + (st.sleeping ? '<div class="zzz">z z Z</div>' : '');
      el.className = "mon" + (st.sleeping ? " sleeping" : "");
      lastSpriteKey = key;
    }
    var scr = $("screen");
    scr.classList.toggle("night", st.night && !st.lightsOff);
    scr.classList.toggle("lightsout", st.lightsOff);
    $("callIcon").innerHTML = st.call ? '<span class="call" title="'+st.call+'">❗</span>' : (st.poops ? "💩".repeat(Math.min(st.poops,4)) : "");
    var danger = st.warnings.filter(function(w){ return !w.soft; });
    $("skullIcon").innerHTML = danger.length ? '<span class="skull" title="danger">☠️</span>' : (st.sick ? "🤒" : st.injured ? "🤕" : "");
    $("clockIcon").textContent = st.clock + (st.sleeping ? " 💤" : "");
    if (danger.length){
      var d = danger[0];
      setBanner("☠️ " + d.label + "! About " + Math.ceil(d.minutesLeft/60) + " game h left to save it", true);
    } else if (st.call){
      setBanner("❗ It is calling: " + ({hunger:"hungry", strength:"needs strength", bedtime:"bedtime"})[st.call]);
    }
    renderStatus(st);
    handleEvents();
  }

  function renderStatus(st){
    if (!st){ $("stats").innerHTML = ""; return; }
    var rows = [
      ["Digimon", st.name], ["Stage", st.stageName], ["Attribute", st.attribute], ["Version", st.version || "-"],
      ["Age", st.ageDays + "d " + (st.ageHours % 24) + "h"], ["Weight", st.weight + "g"],
      ["Hunger", hearts(st.hunger, st.maxHearts)], ["Strength", hearts(st.strength, st.maxHearts)],
      ["Care mistakes", st.careMistakes], ["Training", st.training], ["Overfeeds", st.overfeed], ["Sleep disturbances", st.sleepDisturbances],
      ["Bond", st.bond + "/100"], ["Battles", st.battles + " (Child: " + st.battlesAsChild + ")"], ["Win score", st.winScore],
      ["HP", st.stats.hp], ["Attack", st.stats.attack], ["Defence", st.stats.defence], ["Speed", st.stats.speed], ["Brains", st.stats.brains],
      ["Poops", st.poops], ["Sick / injured", (st.sick?"sick ":"") + (st.injured?"injured":"") + (!st.sick && !st.injured ? "no" : "") + " (sick count " + st.sickCount + ")"],
      ["Next evolution check", st.hasNextEvolution ? "in ~" + st.evolveInHours + " game h" : "none (final for timer)"],
      ["Partner slot", st.partner ? st.partner.name : "empty"]
    ];
    $("stats").innerHTML = rows.map(function(r){ return "<div><span>"+r[0]+"</span><b>"+r[1]+"</b></div>"; }).join("");

    var evos = st.alive ? engine.possibleEvolutions() : [];
    var html = "";
    if (!st.alive) html = '<span class="muted">It died. Choose a new egg.</span>';
    else if (!evos.length) html = '<span class="muted">No timed evolution from here.</span>';
    else html = evos.map(function(e){
      var reqs = e.requirements.map(function(r){ return '<span class="req '+(r.met?"ok":"no")+'">'+(r.met?"✓":"✗")+" "+r.label+" (now "+fmt(r.value)+")</span>"; }).join("");
      var bonus = e.bonus.length ? '<div class="muted" style="margin-top:3px">or bond/stats route: ' + e.bonus.map(function(r){ return '<span class="req '+(r.met?"ok":"no")+'">'+(r.met?"✓":"✗")+" "+r.label+" (now "+fmt(r.value)+")</span>"; }).join("") + '</div>' : "";
      var alt = e.alternatives > 1 ? ' <span class="muted">(any of ' + e.alternatives + ' condition sets; best shown)</span>' : "";
      return '<div class="evo-item'+(e.qualifies?" q":"")+(e.fallback?" fb":"")+'"><b>'+(e.qualifies?"★ ":"")+e.name+'</b>'+(e.fallback?' <span class="muted">[fallback]</span>':"")+(e.qualifies?' <span class="muted">qualifies via '+(e.via==="bonus"?"bond/stats":"V-Pet rules")+'</span>':"")+alt+'<div>'+reqs+'</div>'+bonus+'</div>';
    }).join("") + '<div class="muted">★ = qualifies right now. If several qualify when the timer ends, one is picked at random (weighted a little by bond).</div>';
    $("evoList").innerHTML = html;

    var dna = st.alive ? engine.possibleDna() : [];
    $("dnaInfo").innerHTML = dna.length ? dna.map(function(e){
      var all = e.requirements.concat(e.bonus, e.partner);
      return "<b>" + e.name + (e.example ? " [example]" : "") + "</b>: " + all.map(function(r){ return '<span class="req '+(r.met?"ok":"no")+'">'+(r.met?"✓":"✗")+" "+r.label+"</span>"; }).join("");
    }).join("<br>") : (st.alive ? st.name + " has no DNA digivolution." : "");

    $("log").innerHTML = st.log.slice().reverse().map(function(l){ return "<div>" + Math.floor(l.t/60) + "h: " + escapeHtml(l.msg) + "</div>"; }).join("");
  }
  function fmt(v){ return typeof v === "number" ? Math.round(v*10)/10 : v; }
  function escapeHtml(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

  function handleEvents(){
    var evs = engine.drainEvents();
    evs.forEach(function(ev){
      if (ev.type === "evolve"){
        $("flash").classList.remove("on"); void $("flash").offsetWidth; $("flash").classList.add("on");
        var m = monEl(); if (m) { m.classList.add("evo"); setTimeout(function(){ m.classList.remove("evo"); }, 1600); }
        lastSpriteKey = "";
        setBanner("✨ Evolved into " + RULES.species[ev.to].name + "! ✨");
      } else if (ev.type === "death"){
        setBanner("It died: " + ev.cause, true); save();
      } else if (ev.type === "warning"){
        setBanner("☠️ Warning: " + ev.cause, true);
      }
    });
  }

  // ---------- actions ----------
  function closeBoxes(){ ["feedBox","trainBox","dnaBox"].forEach(function(id){ $(id).classList.remove("on"); }); }
  function doAct(name, payload){
    var r = engine.act(name, payload);
    if (r && r.message && !(r.opponent)) setBanner(r.message);
    if (name === "battle" && r.ok) showBattle(r);
    render(); save();
    return r;
  }
  function showBattle(r){
    var bv = $("battleView");
    var me = engine.getStatus();
    bv.innerHTML = '<div class="mon">' + spriteSVG(me.sprite) + '<div class="lbl">' + me.name + '</div></div><div class="vs">VS</div><div class="mon">' + spriteSVG(r.opponentSprite, {flip:true}) + '<div class="lbl">' + r.opponentName + '</div></div>';
    bv.classList.remove("hidden");
    setBanner((r.win ? "🏆 Won" : "💥 Lost") + " against " + r.opponentName + "! (" + r.myPower + " vs " + r.oppPower + ")");
    setTimeout(function(){ bv.classList.add("hidden"); }, 1800);
  }

  document.addEventListener("click", function(e){
    var t = e.target.closest("button"); if(!t) return;
    if (t.dataset.train){ doAct("train", { stat: t.dataset.train }); return; }
    var a = t.dataset.act; if(!a) return;
    if (a === "feedMenu"){ var on = $("feedBox").classList.contains("on"); closeBoxes(); if(!on) $("feedBox").classList.add("on"); return; }
    if (a === "trainMenu"){ var on2 = $("trainBox").classList.contains("on"); closeBoxes(); if(!on2) $("trainBox").classList.add("on"); return; }
    if (a === "dnaMenu"){ var on3 = $("dnaBox").classList.contains("on"); closeBoxes(); if(!on3) $("dnaBox").classList.add("on"); return; }
    if (a === "closeBoxes"){ closeBoxes(); return; }
    if (a === "status"){ $("statusPanel").scrollIntoView({behavior:"smooth"}); return; }
    if (a === "newEgg"){ if (!engine.hasGame() || !engine.getStatus().alive || confirm("Start a new egg? Current progress will be lost.")) { showEggScreen(); } return; }
    if (a === "setPartner"){ doAct("setPartner", { species: $("partnerSelect").value }); return; }
    doAct(a);
  });

  function showEggScreen(){
    $("eggScreen").classList.remove("hidden");
    $("spriteLayer").innerHTML = "";
  }
  function startEgg(id){
    engine.newGame(id, Date.now());
    $("eggScreen").classList.add("hidden");
    lastSpriteKey = "";
    setBanner(RULES.species[id].name + " hatched!");
    render(); save();
  }
  $("eggV1").onclick = function(){ startEgg("botamon"); };
  $("eggV2").onclick = function(){ startEgg("punimon"); };
  $("continueBtn").onclick = function(){ $("eggScreen").classList.add("hidden"); render(); };

  // partner options: any species except eggs/babies
  (function(){
    var sel = $("partnerSelect");
    Object.keys(RULES.species).forEach(function(id){
      var s = RULES.species[id];
      if (s.stage === "baby1" || s.stage === "baby2") return;
      var o = document.createElement("option"); o.value = id; o.textContent = s.name + " (" + engine.stageName(s.stage) + ")";
      sel.appendChild(o);
    });
    sel.value = "metalmamemon";
  })();

  // speed
  (function(){
    var sel = $("speedSel");
    RULES.time.speeds.forEach(function(s){ var o = document.createElement("option"); o.value = s.value; o.textContent = s.label; sel.appendChild(o); });
    sel.onchange = function(){ if (engine.hasGame()){ engine.syncTime(Date.now()); engine.setSpeed(Number(sel.value)); save(); } render(); updateSpeedNote(); };
  })();
  function updateSpeedNote(){
    if (!engine.hasGame()) return;
    var sp = engine.getStatus().speed;
    $("speedSel").value = String(sp);
    $("speedNote").textContent = "1 real min = " + (sp/60 >= 1 ? (Math.round(sp/60*10)/10) + " game h" : Math.round(sp) + " game min");
  }

  // ---------- boot ----------
  var saved = loadSave();
  if (saved){
    var res = engine.syncTime(Date.now());
    $("eggScreen").classList.add("hidden");
    var st = engine.getStatus();
    if (!st.alive) showEggScreen();
    if (res.caughtUpGameMinutes > 5) setBanner("Welcome back! Caught up " + Math.round(res.caughtUpGameMinutes/60) + " game h" + (res.skippedGameMinutes ? " (capped)" : "") + ".");
  }
  updateSpeedNote();
  render();

  setInterval(function(){
    if (!engine.hasGame()) return;
    engine.syncTime(Date.now());
    render();
  }, 1000);
  setInterval(save, 5000);
  window.addEventListener("pagehide", save);
  document.addEventListener("visibilitychange", function(){ if (document.hidden) save(); else if (engine.hasGame()) { engine.syncTime(Date.now()); render(); } });
})();
