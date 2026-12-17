import * as THREE from 'three';
import EngineLib from '../../../engine.js';
import rules from '../../../rules.json';
import { getGroundHeight } from '../terrain.js';
import { CASTLE } from '../config.js';
import { addCollider } from '../colliders.js';
import { ASSETS } from '../assets.gen.js';
import { makeDigiSprite, setDigiSpecies, faceSprite, imageSprite, knightSprite, textSprite, canvasSprite, spriteURL, tintable } from './billboards.js';
import { initWilds, updateWilds, wilds, nearestWild, defeat, scare, STAGE_HEIGHT, inPeakZone } from './wild.js';
import { yggdrasilLines, YGG_QUESTIONS, nextYggQuestion, KNIGHTS, knightLine, partnerQuestion } from './dialogue.js';

const SAVE_KEY = 'digimon-world-save-v1'; // separate from the 2D page
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function createGame({ scene, camera, player, input, sky, isMobile, toast }) {
  const engine = EngineLib.createEngine(rules);
  const mem = { answers: {}, quiet: false, metYgg: false, lastSpecies: null, nextYgg: 240, nextPartnerQ: 120, peakWarned: false };
  let status = null, statusT = 0, uiOpen = null, started = false;

  // ---------- castle cast: Yggdrasil + Royal Knights ----------
  const YGG = { x: CASTLE.x, z: CASTLE.z + 6 };
  const ygg = imageSprite(ASSETS.yggdrasil, 3.4, 0.1);
  ygg.position.set(YGG.x, getGroundHeight(YGG.x, YGG.z), YGG.z); scene.add(ygg);
  addCollider(YGG.x, YGG.z, 0.9);
  const yggLabel = textSprite('Yggdrasil', 0.55, { color: '#f2d27a' }); scene.add(yggLabel);
  const glowRing = new THREE.Mesh(new THREE.RingGeometry(1.1, 1.5, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xf2d27a, transparent: true, opacity: 0.5, depthWrite: false }));
  glowRing.position.set(YGG.x, ygg.position.y + 0.06, YGG.z); scene.add(glowRing);
  const gateZ = CASTLE.z + CASTLE.half + 5;
  const knightSpots = [{ x: -8.2, z: gateZ }, { x: 8.2, z: gateZ }, { x: 0, z: CASTLE.z + 18 }];
  const knights = KNIGHTS.map((k, i) => {
    const s = knightSprite(k.colour, k.cape, 3.1);
    const sp = knightSpots[i]; s.position.set(sp.x, getGroundHeight(sp.x, sp.z), sp.z); scene.add(s);
    addCollider(sp.x, sp.z, 0.8);
    const lbl = textSprite('Royal Knight — ' + k.name, 0.42); lbl.position.set(sp.x, s.position.y + 3.6, sp.z); scene.add(lbl);
    return { ...k, sprite: s, label: lbl, pos: s.position };
  });

  // ---------- partner ----------
  let partner = null;
  const pState = { pos: new THREE.Vector3(), faceRight: false, t: 0, flashT: 0, moodT: 0 };
  const bubble = {};
  const mkBubble = (txt, col) => { const b = textSprite(txt, 0.6, { bold: true, color: col || '#222', bg: 'rgba(255,255,255,0.9)' }); b.visible = false; scene.add(b); return b; };
  bubble.call = mkBubble('!', '#c8322b'); bubble.zz = mkBubble('Zz', '#3a4a8a'); bubble.heart = mkBubble('♥', '#e0457b'); bubble.skull = mkBubble('☠', '#000'); bubble.sick = mkBubble('~', '#3a8a3a');
  const partnerShadow = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.28, depthWrite: false }));
  scene.add(partnerShadow);
  const poops = [];
  const poopGeo = new THREE.ConeGeometry(0.16, 0.26, 7), poopMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 1 });

  function partnerHeight() { return status ? (STAGE_HEIGHT[status.stage] || 1.6) * 0.85 : 1.2; }
  function ensurePartner() {
    if (!engine.hasGame()) return;
    const st = engine.getStatus();
    if (!partner) {
      partner = makeDigiSprite(st.species, (STAGE_HEIGHT[st.stage] || 1.6) * 0.85); scene.add(partner);
      const f = new THREE.Vector3(); player.forward(f);
      pState.pos.set(player.pos.x - f.x * 2 + 1, 0, player.pos.z - f.z * 2);
    } else if (partner.userData.id !== st.species) setDigiSpecies(partner, st.species, (STAGE_HEIGHT[st.stage] || 1.6) * 0.85);
  }

  // ---------- save / load ----------
  function save() {
    if (!engine.hasGame()) return;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 1, engine: engine.serialize(), world: { mem, player: { x: player.pos.x, z: player.pos.z, heading: player.heading } } })); } catch (e) {}
  }
  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY); if (!raw) return false;
      const d = JSON.parse(raw);
      if (!engine.load(d.engine)) return false;
      Object.assign(mem, d.world && d.world.mem || {});
      if (d.world && d.world.player) player.place(d.world.player.x, d.world.player.z, d.world.player.heading);
      return true;
    } catch (e) { return false; }
  }

  // ---------- egg screen ----------
  function showEggScreen(msg) {
    const el = $('eggScreen'); el.style.display = 'flex';
    $('eggMsg').textContent = msg || 'Yggdrasil entrusts you with a Digi-Egg. Choose one.';
    $('eggV1img').src = spriteURL('botamon'); $('eggV2img').src = spriteURL('punimon');
    $('continueBtn').style.display = (engine.hasGame() && engine.getStatus().alive) ? 'inline-block' : 'none';
    uiOpen = 'egg'; input.enabled = false;
  }
  function hideEggScreen() { $('eggScreen').style.display = 'none'; uiOpen = null; input.enabled = true; }
  function startEgg(id) {
    engine.newGame(id, Date.now());
    engine.setSpeed(rules.time.defaultSpeed);
    mem.lastSpecies = id;
    if (partner) { scene.remove(partner); partner = null; }
    ensurePartner(); hideEggScreen(); started = true;
    toast(rules.species[id].name + ' hatched! Yggdrasil is waiting at the castle.');
    refresh(true); save();
  }
  $('eggV1').onclick = () => startEgg('botamon');
  $('eggV2').onclick = () => startEgg('punimon');
  $('continueBtn').onclick = () => { hideEggScreen(); started = true; ensurePartner(); refresh(true); };

  // ---------- dialogue box ----------
  let dlgQueue = [], dlgDone = null;
  function openDialog({ who, portrait, lines, choices, onChoice, onClose }) {
    uiOpen = 'dialog'; input.enabled = false;
    dlgQueue = lines.slice(); dlgDone = onClose || null;
    $('dlgName').textContent = who; $('dlgPortrait').src = portrait;
    $('dlgPortrait').className = who === 'Yggdrasil' ? 'tall' : 'pix';
    const showNext = () => {
      const line = dlgQueue.shift();
      $('dlgText').textContent = line;
      const btns = $('dlgButtons'); btns.innerHTML = '';
      if (dlgQueue.length) { const b = document.createElement('button'); b.textContent = 'Next ▸'; b.onclick = showNext; btns.appendChild(b); }
      else if (choices) choices.forEach((c, i) => { const b = document.createElement('button'); b.textContent = c.t; b.onclick = () => onChoice(i); btns.appendChild(b); });
      else { const b = document.createElement('button'); b.textContent = 'Close'; b.onclick = closeDialog; btns.appendChild(b); }
    };
    $('dialog').style.display = 'flex';
    showNext();
  }
  function closeDialog() {
    $('dialog').style.display = 'none'; uiOpen = null; input.enabled = true;
    const d = dlgDone; dlgDone = null; if (d) d();
  }
  function replyThenClose(who, portrait, text) { openDialog({ who, portrait, lines: [text] }); }

  // ---------- Yggdrasil ----------
  function talkYgg() {
    const st = engine.hasGame() ? engine.getStatus() : null;
    const lines = yggdrasilLines(st, mem);
    const q = st && st.alive && mem.metYgg ? nextYggQuestion(mem) : null;
    mem.metYgg = true; if (st) mem.lastSpecies = st.species;
    if (q && Math.random() < 0.5) lines.push(q.text);
    else return openDialog({ who: 'Yggdrasil', portrait: ASSETS.yggdrasil, lines, onClose: save });
    askYgg(q, lines);
  }
  function askYgg(q, lines) {
    openDialog({ who: 'Yggdrasil', portrait: ASSETS.yggdrasil, lines: lines || [q.text], choices: q.answers, onChoice: (i) => {
      const a = q.answers[i];
      mem.answers[q.id] = i;
      if (a.bond && engine.hasGame()) engine.act('adjustBond', { amount: a.bond, reason: 'answered Yggdrasil' });
      save();
      replyThenClose('Yggdrasil', ASSETS.yggdrasil, a.reply);
    } });
  }
  function talkKnight(k) { replyThenClose('Royal Knight — ' + k.name, k.sprite.material.map.image.toDataURL(), knightLine(k, status)); }

  // ---------- partner talk ----------
  function partnerPortrait() { return spriteURL(status ? status.species : 'botamon'); }
  function askPartner(q) {
    openDialog({ who: status.name, portrait: partnerPortrait(), lines: [q.text], choices: q.answers, onChoice: (i) => {
      const a = q.answers[i];
      let extra = '';
      if (a.action) { const r = engine.act(a.action); if (!r.ok) extra = ' (' + r.message + ')'; }
      if (a.bond) engine.act('adjustBond', { amount: a.bond, reason: 'chatted with partner' });
      refresh(true); save();
      replyThenClose(status.name, partnerPortrait(), a.reply + extra);
    } });
  }

  // ---------- battles ----------
  function battle(w) {
    const st = engine.getStatus();
    if (!st.alive) return;
    const r = engine.act('battle', { opponent: w.species, power: w.power });
    if (!r.ok) { toast(r.message); return; }
    uiOpen = 'battle'; input.enabled = false;
    $('bMe').src = spriteURL(st.species); $('bFoe').src = spriteURL(w.species);
    $('bMeName').textContent = st.name; $('bFoeName').textContent = 'Wild ' + rules.species[w.species].name + (w.zone === 'peak' ? ' ⚠' : '');
    $('bResult').textContent = 'Fight!'; $('bResult').className = '';
    $('battle').style.display = 'flex'; $('battle').classList.add('fighting');
    $('bClose').style.display = 'none';
    setTimeout(() => {
      $('battle').classList.remove('fighting');
      const s2 = engine.getStatus();
      $('bResult').className = r.win ? 'win' : 'lose';
      $('bResult').innerHTML = (r.win ? '🏆 You won!' : '💥 You lost...') + '<small>Power ' + r.myPower + ' vs ' + r.oppPower + ' · Win score ' + s2.winScore + ' · Battles ' + s2.battles + (s2.injured ? ' · Injured!' : '') + '</small>';
      $('bClose').style.display = 'inline-block';
      if (r.win) defeat(w); else scare(w, player.pos);
      refresh(true); save();
    }, 1500);
  }
  $('bClose').onclick = () => { $('battle').style.display = 'none'; uiOpen = null; input.enabled = true; };

  // ---------- interaction ----------
  function currentTarget() {
    const p = player.pos;
    if (Math.hypot(p.x - YGG.x, p.z - YGG.z) < 4.5) return { label: 'Talk to Yggdrasil', act: talkYgg };
    for (const k of knights) if (Math.hypot(p.x - k.pos.x, p.z - k.pos.z) < 3.8) return { label: 'Talk to ' + k.name, act: () => talkKnight(k) };
    const w = nearestWild(p, 5);
    if (w) {
      const nm = rules.species[w.species].name;
      if (status && status.alive && (status.stage === 'baby1' || status.stage === 'baby2')) return { label: nm + ' (your partner is too young to battle)', act: () => toast('Your partner is too young to battle. It can fight from the Child stage.') };
      return { label: 'Battle wild ' + nm + (w.zone === 'peak' ? ' ⚠ strong' : ''), act: () => battle(w) };
    }
    if (partner && status && status.alive && Math.hypot(p.x - pState.pos.x, p.z - pState.pos.z) < 3) return { label: 'Praise ' + status.name, act: () => doAction('praise') };
    return null;
  }
  input.onInteract = () => {
    if (uiOpen === 'dialog') { const b = $('dlgButtons').querySelector('button'); if (b && $('dlgButtons').children.length === 1) b.click(); return; }
    if (uiOpen === 'battle') { if ($('bClose').style.display !== 'none') $('bClose').click(); return; }
    if (uiOpen) return;
    const t = currentTarget(); if (t) t.act();
  };

  // ---------- care actions (same as the 2D page) ----------
  function doAction(name, payload) {
    if (!engine.hasGame()) return;
    const r = engine.act(name, payload);
    toast(r.message);
    if (r.ok && (name === 'praise' || name === 'play')) pState.moodT = 2;
    refresh(true); save();
  }
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
    const a = b.dataset.act;
    if (a === 'trainMenu') { togglePop('trainPop'); return; }
    if (a === 'status') { openStatus(); return; }
    if (a === 'menu') { togglePop('menuPop'); return; }
    closePops(); doAction(a);
  }));
  document.querySelectorAll('[data-train]').forEach((b) => b.addEventListener('click', () => { doAction('train', { stat: b.dataset.train }); }));
  function togglePop(id) { const el = $(id); const on = el.style.display === 'block'; closePops(); if (!on) el.style.display = 'block'; }
  function closePops() { for (const id of ['trainPop', 'menuPop']) $(id).style.display = 'none'; }
  $('statusClose').onclick = () => { $('statusPanel').style.display = 'none'; uiOpen = null; input.enabled = true; };
  function openStatus() {
    if (!engine.hasGame()) return;
    closePops(); uiOpen = 'status'; input.enabled = false;
    const st = engine.getStatus();
    const rows = [['Digimon', st.name], ['Stage', st.stageName], ['Attribute', st.attribute], ['Age', st.ageDays + 'd ' + (st.ageHours % 24) + 'h'], ['Weight', st.weight + 'g'],
      ['Care mistakes', st.careMistakes], ['Training', st.training], ['Overfeeds', st.overfeed], ['Sleep disturbances', st.sleepDisturbances], ['Bond', st.bond + '/100'],
      ['Battles', st.battles + ' (as Child ' + st.battlesAsChild + ')'], ['Win score', st.winScore], ['HP', st.stats.hp], ['Attack', st.stats.attack], ['Defence', st.stats.defence], ['Speed', st.stats.speed], ['Brains', st.stats.brains],
      ['Next evolution', st.hasNextEvolution ? '~' + st.evolveInHours + ' game h' : '—'], ['Clock', st.clock + (st.sleeping ? ' (asleep)' : '')]];
    let html = '<div class="grid2">' + rows.map((r) => '<div><span>' + r[0] + '</span><b>' + esc(r[1]) + '</b></div>').join('') + '</div><h4>Possible evolutions</h4>';
    const evos = engine.possibleEvolutions();
    html += evos.length ? evos.map((e) => '<div class="evo' + (e.qualifies ? ' q' : '') + '"><img src="' + spriteURL(e.to) + '"><div><b>' + (e.qualifies ? '★ ' : '') + esc(e.name) + '</b>' + (e.fallback ? ' <i>fallback</i>' : '') + '<br>' +
      e.requirements.concat(e.bonus).map((r) => '<span class="req ' + (r.met ? 'ok' : 'no') + '">' + (r.met ? '✓ ' : '✗ ') + esc(r.label) + '</span>').join(' ') + '</div></div>').join('') : '<p>No timed evolution from here.</p>';
    html += '<h4>Log</h4><div class="log">' + st.log.slice().reverse().map((l) => '<div>' + Math.floor(l.t / 60) + 'h: ' + esc(l.msg) + '</div>').join('') + '</div>';
    $('statusBody').innerHTML = html; $('statusPanel').style.display = 'flex';
  }

  // menu: speed, quiet, new egg
  const speedSel = $('speedSel');
  for (const s of rules.time.speeds) { const o = document.createElement('option'); o.value = s.value; o.textContent = s.label; speedSel.appendChild(o); }
  speedSel.onchange = () => { if (engine.hasGame()) { engine.syncTime(Date.now()); engine.setSpeed(Number(speedSel.value)); save(); toast('Speed: ' + speedSel.selectedOptions[0].textContent); } };
  $('quietBtn').onclick = () => { mem.quiet = !mem.quiet; $('quietBtn').textContent = mem.quiet ? '🔕 Quiet: ON' : '🔔 Quiet: OFF'; save(); toast(mem.quiet ? 'Quiet mode: no spontaneous questions.' : 'Questions are back on.'); };
  $('newEggBtn').onclick = () => { closePops(); if (!engine.hasGame() || !engine.getStatus().alive || confirm('Start a new egg? Your current partner will be lost.')) showEggScreen(); };

  // ---------- HUD ----------
  const hearts = (n, m) => '♥'.repeat(n) + '♡'.repeat(Math.max(0, m - n));
  function refresh(force) {
    if (!engine.hasGame()) return;
    status = engine.getStatus();
    const st = status;
    $('hudImg').src = spriteURL(st.species);
    $('hudName').textContent = st.name; $('hudStage').textContent = st.stageName + ' · ' + st.clock + (st.sleeping ? ' 💤' : '');
    $('hudHunger').textContent = hearts(st.hunger, st.maxHearts); $('hudStr').textContent = hearts(st.strength, st.maxHearts);
    $('hudBond').style.width = st.bond + '%'; $('hudBondN').textContent = st.bond;
    $('hudCM').textContent = st.careMistakes; $('hudWin').textContent = st.winScore + ' / ' + st.battles;
    const danger = st.warnings.filter((w) => !w.soft);
    const icons = [];
    if (st.call) icons.push('❗ ' + ({ hunger: 'Hungry', strength: 'Weak', bedtime: 'Bedtime' })[st.call]);
    if (st.poops) icons.push('💩×' + st.poops);
    if (st.sick) icons.push('🤒 Sick'); if (st.injured) icons.push('🤕 Injured');
    $('hudWarn').innerHTML = danger.length ? '<span class="skull">☠ ' + esc(danger[0].label) + ' · ~' + Math.ceil(danger[0].minutesLeft / 60) + ' game h left</span>' : esc(icons.join('  '));
    $('hud').classList.toggle('danger', danger.length > 0);
    if (speedSel.value !== String(st.speed)) speedSel.value = String(st.speed);
    $('quietBtn').textContent = mem.quiet ? '🔕 Quiet: ON' : '🔔 Quiet: OFF';
    ensurePartner();
    handleEvents();
  }
  function handleEvents() {
    for (const ev of engine.drainEvents()) {
      if (ev.type === 'evolve') {
        pState.flashT = 1.8;
        const f = $('flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on');
        toast('✨ ' + rules.species[ev.from].name + ' digivolved into ' + rules.species[ev.to].name + '! ✨');
      } else if (ev.type === 'death') {
        toast('☠ ' + rules.species[ev.species].name + ' has died (' + ev.cause + ').');
        setTimeout(() => showEggScreen('Your partner returned to data (' + ev.cause + '). An egg was left behind.'), 2500);
      } else if (ev.type === 'warning') toast('☠ Warning: ' + ev.cause + '! Save it before time runs out.');
      else if (ev.type === 'call') toast('❗ ' + (status ? status.name : 'Your partner') + ' is calling: ' + ({ hunger: 'hungry', strength: 'needs strength', bedtime: 'bedtime' })[ev.call]);
      else if (ev.type === 'careMistake') toast('Care mistake: ' + ev.why);
    }
  }

  // wild fight notifications
  let lastFightToast = -99;
  function onWildEvent(type, d) {
    if (type !== 'wildFight') return;
    const near = Math.hypot(d.a.pos.x - player.pos.x, d.a.pos.z - player.pos.z) < 60;
    if (near && performance.now() / 1000 - lastFightToast > 40) { lastFightToast = performance.now() / 1000; toast('Wild ' + rules.species[d.a.species].name + ' and ' + rules.species[d.b.species].name + ' are fighting nearby!'); }
  }
  initWilds(scene, rules, isMobile ? 18 : 30, isMobile ? 5 : 8, onWildEvent);
  const dust = [];
  for (let i = 0; i < 6; i++) { const d = textSprite('✶', 0.7, { bg: false, color: '#fff2c0', bold: true }); d.visible = false; scene.add(d); dust.push(d); }

  // ---------- boot ----------
  if (load()) {
    const res = engine.syncTime(Date.now());
    started = engine.getStatus().alive;
    if (started) { ensurePartner(); refresh(true); if (res.caughtUpGameMinutes > 5) toast('Welcome back! ' + Math.round(res.caughtUpGameMinutes / 60) + ' game hours passed' + (res.skippedGameMinutes ? ' (catch-up capped)' : '') + '.'); }
    else showEggScreen('Your partner returned to data while you were away. An egg was left behind.');
  } else showEggScreen();
  setInterval(save, 5000);
  addEventListener('pagehide', save);
  document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  addEventListener('keydown', (e) => { if (e.code === 'Escape') { if (uiOpen === 'dialog') closeDialog(); else if (uiOpen === 'status') $('statusClose').click(); closePops(); } });

  // ---------- per-frame ----------
  const camRight = new THREE.Vector3(), fwd = new THREE.Vector3(), want = new THREE.Vector3();
  let syncT = 0, t = 0;
  function update(dt) {
    t += dt;
    if (started && engine.hasGame()) {
      syncT += dt;
      if (syncT >= 1) { syncT = 0; engine.syncTime(Date.now()); refresh(); }
      // sky follows the engine clock (game time), so night = bedtime
      const [hh, mm] = status.clock.split(':').map(Number);
      sky.time = ((hh * 60 + mm) / 1440 + syncT / 1440 * (status.speed / 60)) % 1;
    }
    // night dimming of unlit sprites
    const dim = 1 - sky.night * 0.6;
    for (const m of tintable) m.color.setScalar(dim);

    updateWilds(dt, t, camera, player.pos);
    // dust stars over scuffles
    let di = 0;
    for (const w of wilds) if (w.state === 'fight' && di < dust.length) { const d = dust[di++]; d.visible = true; d.position.set(w.pos.x + Math.sin(t * 13 + di) * 0.9, w.pos.y + w.h * 0.7 + Math.cos(t * 11 + di) * 0.5, w.pos.z); }
    for (; di < dust.length; di++) dust[di].visible = false;

    // Yggdrasil idle sway + label
    ygg.position.y = getGroundHeight(YGG.x, YGG.z) + Math.sin(t * 1.2) * 0.04;
    yggLabel.position.set(YGG.x, ygg.position.y + 3.9, YGG.z);
    glowRing.material.opacity = 0.3 + Math.sin(t * 2) * 0.15;
    const near = (o) => Math.hypot(o.x - player.pos.x, o.z - player.pos.z);
    yggLabel.visible = near(YGG) < 45;
    for (const k of knights) k.label.visible = near(k.pos) < 30;

    // partner follow
    const st = status;
    if (partner && st && st.alive) {
      partner.visible = partnerShadow.visible = true;
      pState.t += dt;
      let moving = false;
      const h = partnerHeight();
      if (!st.sleeping) {
        player.forward(fwd); camRight.set(-fwd.z, 0, fwd.x);
        want.set(player.pos.x - fwd.x * 2.2 + camRight.x * 1.4, 0, player.pos.z - fwd.z * 2.2 + camRight.z * 1.4);
        const dx = want.x - pState.pos.x, dz = want.z - pState.pos.z, d = Math.hypot(dx, dz);
        if (d > 60) pState.pos.copy(want);
        else if (d > 0.35) {
          const sp = Math.min(13, 2 + d * 2.2);
          pState.pos.x += dx / d * Math.min(d, sp * dt); pState.pos.z += dz / d * Math.min(d, sp * dt); moving = true;
          const cr = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
          pState.faceRight = (dx * cr.x + dz * cr.z) > 0;
        }
      }
      pState.pos.y = getGroundHeight(pState.pos.x, pState.pos.z);
      faceSprite(partner, pState.faceRight);
      const bob = moving ? Math.abs(Math.sin(pState.t * 10)) * 0.2 : (st.sleeping ? 0 : Math.sin(pState.t * 2.5) * 0.04);
      partner.position.set(pState.pos.x, pState.pos.y + bob, pState.pos.z);
      partnerShadow.position.set(pState.pos.x, pState.pos.y + 0.05, pState.pos.z); partnerShadow.scale.setScalar(h * 0.55);
      // evolution flash: pulse scale + white flicker
      if (pState.flashT > 0) {
        pState.flashT -= dt;
        const k = 1 + Math.sin(pState.flashT * 30) * 0.25;
        partner.scale.set(h * k, h * k, 1);
        partner.material.color.setScalar(Math.sin(pState.flashT * 40) > 0 ? 4 : dim);
        if (pState.flashT <= 0) partner.scale.set(h, h, 1);
      } else partner.scale.set(h, h, 1);
      // bubbles
      const danger = st.warnings.some((w) => !w.soft);
      pState.moodT -= dt;
      const show = danger ? 'skull' : st.call ? 'call' : st.sleeping ? 'zz' : pState.moodT > 0 ? 'heart' : st.sick ? 'sick' : null;
      for (const k in bubble) bubble[k].visible = false;
      if (show && (show !== 'call' && show !== 'skull' || Math.sin(t * 8) > -0.3)) {
        const b = bubble[show]; b.visible = true; b.position.set(pState.pos.x, pState.pos.y + h + 0.5 + Math.sin(t * 3) * 0.08, pState.pos.z);
      }
      // poop piles near the partner
      while (poops.length < Math.min(st.poops, 6)) { const m = new THREE.Mesh(poopGeo, poopMat); const a = Math.random() * 6.28; m.position.set(pState.pos.x + Math.cos(a) * 1.2, pState.pos.y + 0.12, pState.pos.z + Math.sin(a) * 1.2); m.position.y = getGroundHeight(m.position.x, m.position.z) + 0.12; scene.add(m); poops.push(m); }
      while (poops.length > st.poops) scene.remove(poops.pop());
    } else if (partner) { partner.visible = partnerShadow.visible = false; for (const k in bubble) bubble[k].visible = false; }

    // spontaneous questions (rate-limited; Quiet turns them off)
    if (started && st && st.alive && !uiOpen && !mem.quiet) {
      mem.nextPartnerQ -= dt; mem.nextYgg -= dt;
      if (mem.nextPartnerQ <= 0) {
        mem.nextPartnerQ = 150 + Math.random() * 150;
        const q = partnerQuestion(st); if (q) askPartner(q);
      } else if (mem.nextYgg <= 0) {
        mem.nextYgg = 300 + Math.random() * 240;
        const q = nextYggQuestion(mem);
        if (mem.metYgg && q) askYgg(q, ['(Yggdrasil\'s voice reaches you from the castle.)', q.text]);
        else if (!mem.metYgg) toast('Yggdrasil is calling you to the castle. Follow the road north.');
      }
    }

    // danger zone warning
    const inPeak = inPeakZone(player.pos.x, player.pos.z);
    if (inPeak && !mem.peakWarned) { mem.peakWarned = true; toast('⚠ Dragon Peaks: wild Digimon here are much stronger.'); }
    if (!inPeak) mem.peakWarned = false;

    // interaction prompt
    const tg = !uiOpen && currentTarget();
    const pr = $('prompt');
    if (tg) { pr.style.display = 'block'; pr.textContent = (isMobile ? 'Ⓔ ' : 'E · ') + tg.label; } else pr.style.display = 'none';
  }

  function markers() {
    const m = [];
    for (const w of wilds) if (w.state !== 'gone') m.push({ x: w.pos.x, z: w.pos.z, c: w.zone === 'peak' ? '#ff4040' : '#ffa030', r: 2 });
    m.push({ x: YGG.x, z: YGG.z, c: '#f2d27a', r: 4 });
    if (partner && partner.visible) m.push({ x: pState.pos.x, z: pState.pos.z, c: '#7fe0ff', r: 2.5 });
    return m;
  }
  return { update, markers, engine, save };
}
