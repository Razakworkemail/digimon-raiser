import * as THREE from 'three';
import EngineLib from '../../../engine.js';
import rules from '../../data/world-rules.json';
import { getGroundHeight } from '../terrain.js';
import { CASTLE } from '../config.js';
import { addCollider } from '../colliders.js';
import { ASSETS } from '../assets.gen.js';
import { TERMINAL_META, getTerminalGround } from '../terminals.js';
import { makeDigiSprite, setDigiSpecies, faceSprite, imageSprite, mireiSprite, textSprite, bubbleSprite, spriteURL, tintable } from './billboards.js';
import { tryAttachGLB, updateGLBSkins, watchPhoneFPS, setModelMode, getModelMode } from './glb-loader.js';
import { initWilds, updateWilds, wilds, nearestWild, defeat, scare, STAGE_HEIGHT, speciesHeight, inPeakZone } from './wild.js';
import { yggdrasilLines, YGG_QUESTIONS, nextYggQuestion, KNIGHTS, knightLine, partnerQuestion } from './dialogue.js';
import { LORE_ENTRIES, HOSTS } from './lore.js';
import { MODEL_CREDITS, MODEL_CREDITS_NOTICE } from './model-credits.js';
import { DigimonAI, defaultTraitsFor, createSpeechEngine, chatWithHeart } from '../ai/heart.js';
import { fallbackChat } from '../ai/conversation.js';
import { createWorldSim } from '../ai/world-sim.js';
import { isFirebaseConfigured, signInWithGoogle, cloudSave, cloudLoad, getFirebaseUser } from './firebase-auth.js';
import { SFX } from './sound.js';
import { Ambience } from './ambience-audio.js';
import { createQuestLog, QUESTS } from './quests.js';
import { createBattleUI } from './battle.js';
import { createStory } from './story.js';
import { CHAPTERS as STORY_CHAPTERS, STORY_TITLE } from './story-data.js';

const SAVE_KEY = 'digimon-world-save-v1';
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function attrMultiplier(atkAttr, defAttr) {
  const tri = rules.attributeTriangle || {};
  const row = tri[atkAttr];
  if (!row) return { mult: 1, label: 'Neutral' };
  if (row.strong === defAttr) return { mult: 1.25, label: 'Advantage (+25%)' };
  if (row.weak === defAttr) return { mult: 0.8, label: 'Disadvantage (-20%)' };
  return { mult: 1, label: 'Neutral' };
}

export function createGame({ scene, camera, player, input, sky, isMobile, toast, switchTerminal, netTerminals, kingdomGroup, kingdomGate }) {
  const engine = EngineLib.createEngine(rules);
  const speech = createSpeechEngine();
  let worldSim = createWorldSim(rules);

  const mem = {
    tamerName: 'RG',
    terminal: 'hub',
    answers: {},
    quiet: false,
    metYgg: false,
    metHosts: {},
    lastSpecies: null,
    dataLoad: 0,
    pastLifeEcho: null,
    hearts: {},
  };

  let partnerAI = null;
  let hostAIs = {};
  let knightAIs = {};
  let loggedIn = false;
  let currentTerminal = 'hub';
  let activeBurst = null;
  let quests = createQuestLog(null);
  let savedStory = null;
  let story = null;
  let battleUI = null;

  // --- Save / Load ---
  function loadRawSave() {
    try { return JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch { return null; }
  }

  function hydrateSave(raw) {
    if (!raw || !raw.engine) return false;
    try {
      engine.load(raw.engine);
      Object.assign(mem, raw.mem || {});
      worldSim = createWorldSim(rules, raw.worldSim);
      quests = createQuestLog(raw.quests);
      savedStory = raw.story || null;
      if (raw.speechCfg) Object.assign(speech.cfg, raw.speechCfg, { mode: raw.speechCfg.mode === 'webllm' ? 'procedural' : raw.speechCfg.mode });
      return true;
    } catch { return false; }
  }

  function save() {
    if (partnerAI) mem.hearts.partner = partnerAI.serialize();
    mem.hearts.npc_mirei = mireiAI.serialize();
    mem.hearts.npc_mirei_ange = mireiAngeAI.serialize();
    mem.hearts.npc_mirei_lady = mireiLadyAI.serialize();
    for (const [k, ai] of Object.entries(hostAIs)) mem.hearts['host_' + k] = ai.serialize();
    for (const [k, ai] of Object.entries(knightAIs)) mem.hearts['knight_' + k] = ai.serialize();
    for (const w of wilds) {
      if (w.ai.memory.length > 0) mem.hearts[w.uid] = w.ai.serialize();
    }
    mem.terminal = currentTerminal;
    const payload = { engine: engine.serialize(), mem, worldSim: worldSim.serialize(), speechCfg: speech.cfg, quests: quests.serialize(), story: story ? story.serialize() : savedStory };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(payload)); } catch {}
    if (getFirebaseUser()) cloudSave(payload);
  }

  const hasExistingSave = hydrateSave(loadRawSave());
  if (!hasExistingSave) engine.newGame('botamon');

  function ensurePartnerAI() {
    const st = engine.getStatus();
    const spec = rules.species[st.species] || { name: st.name, stage: st.stage, attribute: 'Free', field: 'Nature Spirits' };
    if (mem.hearts.partner) {
      partnerAI = DigimonAI.fromJSON(mem.hearts.partner);
      partnerAI.name = st.name;
      partnerAI.species = `${spec.stage} ${spec.attribute} Digimon`;
      partnerAI.stage = spec.stage;
      partnerAI.attribute = spec.attribute;
      partnerAI.field = spec.field;
    } else {
      partnerAI = new DigimonAI(st.name, `${spec.stage} ${spec.attribute} Digimon`, defaultTraitsFor(spec, st.species), {
        id: 'partner', stage: spec.stage, attribute: spec.attribute, field: spec.field,
      });
      if (mem.pastLifeEcho) {
        partnerAI.recordEvent('Carries a faint Digi-Egg memory echo of past life as ' + mem.pastLifeEcho, 'rebirth');
      }
    }
    worldSim.markDex(st.species, { evolved: true });
  }
  ensurePartnerAI();

  // Initialize Host & Royal Knight AI Hearts
  for (const h of Object.values(HOSTS)) {
    hostAIs[h.id] = mem.hearts['host_' + h.id]
      ? DigimonAI.fromJSON(mem.hearts['host_' + h.id])
      : new DigimonAI(h.name, h.title, defaultTraitsFor({}, h.id), { id: h.id, stage: 'superUltimate', attribute: 'Vaccine', field: 'Virus Busters' });
  }
  hostAIs.yggdrasil = mem.hearts.host_yggdrasil
    ? DigimonAI.fromJSON(mem.hearts.host_yggdrasil)
    : new DigimonAI('Yggdrasil', 'Host Avatar of Royal Kingdom', defaultTraitsFor({}, 'yggdrasil'), { id: 'yggdrasil', stage: 'superUltimate', attribute: 'Vaccine', field: 'Virus Busters' });

  // --- Partner 3D object ---
  const partnerGroup = new THREE.Group();
  let partnerSprite = makeDigiSprite(engine.getStatus().species, speciesHeight(engine.getStatus().species, engine.getStatus().stage));
  partnerGroup.add(partnerSprite);
  let partnerBubble = null, partnerBubbleTimer = 0;
  scene.add(partnerGroup);
  const pPos = new THREE.Vector3(0, 0, 22);
  let lastSpec = engine.getStatus().species;
  tryAttachGLB(lastSpec, partnerGroup, partnerSprite, speciesHeight(lastSpec, engine.getStatus().stage));

  function setPartnerBubble(text, secs = 5.5) {
    if (partnerBubble) { partnerGroup.remove(partnerBubble); partnerBubble = null; }
    const b = bubbleSprite(text, 0.58);
    b.position.y = (STAGE_HEIGHT[engine.getStatus().stage] || 1.4) + 0.9;
    partnerGroup.add(b);
    partnerBubble = b;
    partnerBubbleTimer = secs;
  }

  // --- 3D Evolution Data-Burst Cutscene ---
  function triggerEvoBurst(x, y, z, colorHex = 0x38bdf8) {
    const count = 90;
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(count * 3);
    const vel = [];
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = y + 1.0; pos[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2, up = 2 + Math.random() * 5, rad = 2 + Math.random() * 5;
      vel.push(Math.cos(a) * rad, up, Math.sin(a) * rad);
    }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: colorHex, size: 0.55, transparent: true, opacity: 1 });
    const pts = new THREE.Points(geo, mat);
    scene.add(pts);
    activeBurst = { pts, vel, t: 0, dur: 2.2 };
    SFX.evolve();
  }
  function showEvoBanner(title, sub) {
    const el = $('evoBanner');
    if (!el) return;
    el.innerHTML = '' + esc(title) + '<div style="font-size:13px;font-weight:600;color:#fef08a;margin-top:4px">' + esc(sub) + '</div>';
    el.style.display = 'block';
    clearTimeout(el._h);
    el._h = setTimeout(() => { el.style.display = 'none'; }, 2800);
  }

  // --- Mirei Mikagura & her verified partners (Angewomon & LadyDevimon) at Kernel Nexus ---
  const mireiPos = new THREE.Vector3(-11, 0, 10);
  const mireiAI = mem.hearts.npc_mirei
    ? DigimonAI.fromJSON(mem.hearts.npc_mirei)
    : new DigimonAI('Mirei Mikagura', 'Digital World Researcher (Threshold Theater)', { honor: 0.82, aggression: 0.15, loyalty: 0.86, curiosity: 0.94 }, {
        id: 'npc_mirei', stage: 'ultimate', attribute: 'Data', field: 'Virus Busters',
        feelings: { joy: 0.42, fear: 0.28, loneliness: 0.72, curiosity: 0.9 },
      });
  const mireiAngeAI = mem.hearts.npc_mirei_ange
    ? DigimonAI.fromJSON(mem.hearts.npc_mirei_ange)
    : new DigimonAI('Angewomon', "Mirei's Partner — Archangel Digimon", { honor: 0.92, aggression: 0.2, loyalty: 0.96, curiosity: 0.55 }, { id: 'npc_mirei_ange', stage: 'perfect', attribute: 'Vaccine', field: 'Virus Busters' });
  const mireiLadyAI = mem.hearts.npc_mirei_lady
    ? DigimonAI.fromJSON(mem.hearts.npc_mirei_lady)
    : new DigimonAI('LadyDevimon', "Mirei's Partner — Fallen Angel Digimon", { honor: 0.48, aggression: 0.68, loyalty: 0.94, curiosity: 0.62 }, { id: 'npc_mirei_lady', stage: 'perfect', attribute: 'Virus', field: 'Nightmare Soldiers' });
  if (netTerminals.hub && netTerminals.hub.root) {
    const mGroup = new THREE.Group();
    mGroup.position.copy(mireiPos);
    const mSpr = mireiSprite(1.68);
    mGroup.add(mSpr);
    const mLbl = textSprite('Mirei Mikagura (Threshold Theater)', 0.52, { bold: true, color: '#e9d5ff', bg: 'rgba(18,12,38,0.88)', border: '#a855f7' });
    mLbl.position.y = 2.05;
    mGroup.add(mLbl);

    const angeGrp = new THREE.Group(); angeGrp.position.set(-2.2, 0, -0.6);
    const angeSpr = makeDigiSprite('angewomon', speciesHeight('angewomon', 'perfect'));
    angeGrp.add(angeSpr);
    const angeLbl = textSprite("Angewomon (Mirei's Partner)", 0.42, { color: '#bae6fd', bg: 'rgba(10,18,34,0.82)' });
    angeLbl.position.y = 2.65; angeGrp.add(angeLbl);
    mGroup.add(angeGrp);
    tryAttachGLB('angewomon', angeGrp, angeSpr, 2.3);

    const ladyGrp = new THREE.Group(); ladyGrp.position.set(2.2, 0, -0.6);
    const ladySpr = makeDigiSprite('lady_devimon', speciesHeight('lady_devimon', 'perfect'));
    ladyGrp.add(ladySpr);
    const ladyLbl = textSprite("LadyDevimon (Mirei's Partner)", 0.42, { color: '#fdba74', bg: 'rgba(24,10,28,0.82)' });
    ladyLbl.position.y = 2.65; ladyGrp.add(ladyLbl);
    mGroup.add(ladyGrp);
    tryAttachGLB('lady_devimon', ladyGrp, ladySpr, 2.3);

    netTerminals.hub.root.add(mGroup);
  }

  // Lost Digi-Egg prop for King Drasil's escort quest
  let eggProp = null;
  if (netTerminals.hub && netTerminals.hub.root) {
    eggProp = new THREE.Group();
    const eggMesh = new THREE.Mesh(new THREE.SphereGeometry(0.32, 14, 12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.45 }));
    eggMesh.scale.set(0.85, 1.2, 0.85); eggMesh.position.y = 0.4;
    eggProp.add(eggMesh);
    const eggLbl = textSprite('Lost Digi-Egg', 0.34, { color: '#fef3c7', bg: 'rgba(20,14,6,0.8)' });
    eggLbl.position.y = 1.15; eggProp.add(eggLbl);
    eggProp.position.set(13.2, 0, 7.5);
    netTerminals.hub.root.add(eggProp);
  }
  function refreshEggProp() { if (eggProp) eggProp.visible = !!quests.state.active.kd_escort && !quests.state.carryingEgg; }
  refreshEggProp();

  // --- Yggdrasil & Royal Knights inside Royal Kingdom ---
  const yggPos = new THREE.Vector3(CASTLE.x, getGroundHeight(CASTLE.x, CASTLE.z + 2), CASTLE.z + 2);
  const ygg = imageSprite(ASSETS.yggdrasil, 4.6, { aspect: 0.72, alphaTest: 0.15 });
  ygg.position.set(yggPos.x, yggPos.y + 0.1, yggPos.z);
  kingdomGroup.add(ygg);
  const yggLbl = textSprite('Yggdrasil — Host of Royal Kingdom', 0.65, { bold: true, color: '#fef08a', bg: 'rgba(15,18,26,0.82)' });
  yggLbl.position.set(yggPos.x, yggPos.y + 5.1, yggPos.z);
  kingdomGroup.add(yggLbl);
  addCollider(yggPos.x, yggPos.z, 1.3);

  const knightSpecs = [
    { id: 'gallantmon', name: 'Gallantmon', x: -8.2, z: CASTLE.z + CASTLE.half + 5 },
    { id: 'alphamon',   name: 'Alphamon',   x:  8.2, z: CASTLE.z + CASTLE.half + 5 },
    { id: 'magnamon',   name: 'Magnamon',   x:  0.0, z: CASTLE.z + 17 },
  ];
  const knightObjs = knightSpecs.map((k, idx) => {
    const gy = getGroundHeight(k.x, k.z);
    const grp = new THREE.Group();
    const spr = makeDigiSprite(k.id, 3.6);
    grp.add(spr);
    const lb = textSprite('' + k.name + ' (Royal Knight)', 0.56, { bold: true, color: '#fde68a', bg: 'rgba(12,16,28,0.82)' });
    lb.position.y = 4.15;
    grp.add(lb);
    grp.position.set(k.x, gy, k.z);
    kingdomGroup.add(grp);
    tryAttachGLB(k.id, grp, spr, 3.6);
    addCollider(k.x, k.z, 1.1);
    knightAIs[k.id] = mem.hearts['knight_' + k.id]
      ? DigimonAI.fromJSON(mem.hearts['knight_' + k.id])
      : new DigimonAI(k.name, 'Holy Knight Digimon (Royal Knight)', defaultTraitsFor({}, k.id), { id: k.id, stage: 'ultimate', attribute: 'Vaccine', field: 'Virus Busters' });
    return { ...k, pos: new THREE.Vector3(k.x, gy, k.z), group: grp, ai: knightAIs[k.id], fallbackIdx: idx };
  });

  // --- Main Story: "The Silence of Primary Village" ---
  story = createStory({
    scene, player, camera, isMobile, toast, saved: savedStory,
    darkRoot: netTerminals.darkarea && netTerminals.darkarea.root,
    ground: (t, x, z) => getTerminalGround(t, x, z),
    terminal: () => currentTerminal,
    enterTerminal: (id) => enterTerminal(id, true),
    partnerPos: () => pPos,
    partnerName: () => engine.getStatus().name,
    partnerSpecies: () => engine.getStatus().species,
    tamer: () => mem.tamerName,
    setInputEnabled: (on) => { input.enabled = on && loggedIn; },
    closeDialog: () => { if (dlgOpen) closeDialog(); },
    openModal: (t, h, m) => openModal(t, h, m),
    closeModal: () => closeModal(),
    save: () => save(),
    chronicle: (k, t) => worldSim.logChronicle(k, t),
    gossip: (who, rumor) => worldSim.addGossip(who, rumor, currentTerminal),
    reputation: (r) => { for (const [k, v] of Object.entries(r)) worldSim.state.reputation[k] = (worldSim.state.reputation[k] || 0) + v; },
    remember: (who, text, delta) => {
      const ai = who === 'partner' ? partnerAI : who === 'mirei' ? mireiAI : hostAIs[who];
      if (ai) ai.recordEvent(text, 'story', delta || null);
    },
    partnerSay: (t) => setPartnerBubble(t, 7),
    reward: ({ bond = 0, data = 0 }) => { for (let left = bond; left > 0; left -= 5) engine.act('adjustBond', { amount: Math.min(5, left), reason: 'story reward' }); if (data) mem.dataLoad = (mem.dataLoad || 0) + data; refreshHUD(); },
    evolvePartner: () => storyEvolve(),
  });

  // Story climax evolution: advance the partner one stage along its evolution tree.
  function storyEvolve() {
    try {
      const st = engine.getStatus();
      const opts = (rules.evolutions || []).filter((e) => e.from === st.species && e.kind !== 'dna');
      if (!opts.length) { engine.act('adjustBond', { amount: 5, reason: 'story' }); engine.act('adjustBond', { amount: 5, reason: 'story' }); triggerEvoBurst(pPos.x, pPos.y, pPos.z, 0xfde68a); showEvoBanner('BOND RESONANCE!', st.name + "'s Digicore shines with your bond"); return; }
      const pick = opts.find((e) => !e.fallback) || opts[0];
      const raw = JSON.parse(engine.serialize());
      raw.state.species = pick.to;
      raw.state.stageMinutes = 0;
      if (Array.isArray(raw.state.history)) raw.state.history.push(pick.to);
      engine.load(raw);
      lastSpec = st.species; // let the main loop play the normal digivolution cutscene
    } catch (e) { engine.act('adjustBond', { amount: 5, reason: 'story' }); engine.act('adjustBond', { amount: 5, reason: 'story' }); }
  }

  // --- Terminal Switching ---
  watchPhoneFPS(() => { const el = document.getElementById ? document.getElementById('fps') : null; return el ? parseInt(el.textContent, 10) || 0 : 0; });
  function enterTerminal(termId, quietWarp = false) {
    const mb = document.querySelector ? document.querySelector('[data-act="models"]') : null; if (mb) mb.textContent = getModelMode() === '3d' ? 'Models: 3D' : 'Models: Sprites';
    const id = TERMINAL_META[termId] ? termId : 'hub';
    if (story && id !== currentTerminal) { const why = story.gateLocked(id); if (why) { toast(why); return; } }
    currentTerminal = id;
    mem.terminal = id;
    switchTerminal(id);
    Ambience.setTerminal(id);
    setTimeout(() => questEvent({ type: 'visit', terminal: id }), 0);
    const meta = TERMINAL_META[id];
    player.place(meta.spawn.x, meta.spawn.z, meta.spawn.yaw);
    const py = getTerminalGround(id, meta.spawn.x + 2.2, meta.spawn.z - 1.2);
    pPos.set(meta.spawn.x + 2.2, py, meta.spawn.z - 1.2);
    partnerGroup.position.copy(pPos);

    initWilds(scene, rules, id, isMobile, speech, (ev, info) => {
      if (ev === 'wildEvolve') {
        const msg = `Wild Evolution: ${info.oldName} evolved into ${info.newName}!`;
        worldSim.logChronicle('evolution', msg);
        if (Math.hypot(info.x - player.pos.x, info.z - player.pos.z) < 55) toast(msg);
      }
    }, mem.hearts);

    const decree = worldSim.evaluateHostBalance(wilds);
    if (decree) toast('' + decree.title);

    const badge = $('termBadge');
    if (badge) badge.textContent = `⟐ ${meta.name} — ${meta.subtitle}`;
    const sel = $('termSelect');
    if (sel && sel.value !== id) sel.value = id;

    try {
      const u = new URL(location.href);
      u.searchParams.set('t', id);
      history.replaceState(null, '', u.toString());
    } catch {}
    if (!quietWarp) { SFX.warp(); toast('Warped to ' + meta.name); }
    save();
  }

  // --- Dialogue Modal with Live AI Heart Chat ---
  let dlgOpen = false, currentTalkAI = null;
  let dlgSession = 0, dlgTurn = 0;
  const chatQueues = new WeakMap();
  let interactBlockedUntil = 0;
  let talkAnchor = null;
  function closeDialog() {
    if (!dlgOpen && $('dialog').style.display !== 'flex') return;
    dlgOpen = false; currentTalkAI = null; talkAnchor = null; dlgSession++;
    $('dialog').style.display = 'none';
    const ci = $('dlgChatInput');
    if (ci) { ci.value = ''; ci.blur(); }
    if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    interactBlockedUntil = performance.now() + 450; // don't let the same E press / tap reopen a conversation
    input.enabled = loggedIn;
  }
  function closeTopUI() {
    if (story && story.closeIfPlaying()) return true;
    if ($('dialog').style.display === 'flex') { closeDialog(); return true; }
    if ($('battle').style.display === 'flex') {
      if (battleUI && battleUI.isActive()) return true; // use Flee during an active fight
      $('battle').style.display = 'none'; input.enabled = loggedIn; return true;
    }
    if ($('modalOverlay').style.display === 'flex') { closeModal(); return true; }
    return false;
  }
  if ($('dlgClose')) $('dlgClose').onclick = () => closeDialog();
  if ($('dlgEndTalk')) $('dlgEndTalk').onclick = () => closeDialog();
  $('dialog').addEventListener('pointerdown', (e) => { if (e.target === $('dialog')) closeDialog(); });

  function openDialog({ name, portrait, text, buttons = [], ai = null, onChat = null }) {
    dlgOpen = true; currentTalkAI = ai;
    if (!talkAnchor) talkAnchor = { x: player.pos.x, z: player.pos.z };
    if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch {} }
    input.enabled = loggedIn; // movement stays available so walking ~4 m away ends the talk
    $('dlgName').textContent = name;
    $('dlgPortrait').src = portrait || spriteURL(engine.getStatus().species);
    $('dlgText').textContent = text;
    const btns = $('dlgButtons'); btns.innerHTML = '';
    for (const b of buttons) {
      const el = document.createElement('button');
      el.textContent = b.t;
      el.type = 'button';
      el.onclick = () => { SFX.beep(); b.fn(); };
      btns.appendChild(el);
    }
    if (!buttons.some((b) => b.fn === closeDialog)) {
      const end = document.createElement('button');
      end.type = 'button'; end.textContent = 'End talk'; end.className = 'dlg-end-inline';
      end.onclick = () => closeDialog();
      btns.appendChild(end);
    }
    dlgSession++;
    const session = dlgSession;
    const chatRow = $('dlgChatRow');
    if ($('dlgChatUser')) { $('dlgChatUser').textContent = ''; $('dlgChatUser').style.display = 'none'; }
    if (chatRow) {
      chatRow.style.display = ai ? 'flex' : 'none';
      const inp = $('dlgChatInput'), sendBtn = $('dlgChatSend');
      if (inp) inp.value = '';
      if (sendBtn && ai) {
        const doSend = async () => {
          const msg = (inp.value || '').trim();
          if (!msg || session !== dlgSession) return;
          inp.value = '';
          $('dlgText').textContent = '…thinking (Digicore humming)…';
          let userLine = $('dlgChatUser');
          if (!userLine && $('dlgText').parentNode && $('dlgText').parentNode.insertBefore) {
            userLine = document.createElement('div');
            userLine.id = 'dlgChatUser';
            userLine.style.cssText = 'font-size:13px;line-height:1.4;margin:8px 0 0;color:#fcd34d;overflow-wrap:anywhere;';
            $('dlgText').parentNode.insertBefore(userLine, $('dlgText'));
          }
          if (userLine) { userLine.textContent = (mem.tamerName || 'You') + ': ' + msg; userLine.style.display = 'block'; }
          const turn = ++dlgTurn;

          const process = async () => {
            let reply = '';
            try {
              try { ai.nudgeFeelings({ loneliness: -0.15, curiosity: 0.1, joy: 0.08 }); } catch {}
              let ctx = { message: msg, tamer: mem.tamerName || 'RG' };
              try { ctx = chatContextFor(ai, msg); } catch {}
              const minimum = new Promise((resolve) => setTimeout(resolve, 400));
              [reply] = await Promise.all([chatWithHeart(ai, msg, speech, ctx), minimum]);
            } catch {
              reply = fallbackChat(ai);
            }
            if (typeof reply !== 'string' || !reply.trim()) reply = fallbackChat(ai);
            if (dlgOpen && session === dlgSession && (turn === dlgTurn)) $('dlgText').textContent = reply;
            try { SFX.chat(); } catch {}
            try { if (onChat) onChat(msg, reply); } catch {}
            try { save(); } catch {}
          };
          const previous = chatQueues.get(ai) || Promise.resolve();
          const next = previous.then(process, process);
          chatQueues.set(ai, next);
          await next;
          if (chatQueues.get(ai) === next) chatQueues.delete(ai);
        };
        sendBtn.type = 'button';
        sendBtn.onclick = doSend;
        inp.onkeydown = (e) => {
          if (e.key === 'Escape' || e.code === 'Escape') return;
          e.stopPropagation();
          if ((e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') && !e.isComposing && e.keyCode !== 229) {
            e.preventDefault();
            if (!e.repeat) doSend();
          }
        };
        inp.onkeyup = (e) => { if (e.key !== 'Escape') e.stopPropagation(); };
        inp.onfocus = () => { if (input.keys) for (const k of Object.keys(input.keys)) input.keys[k] = false; };
      } else {
        if (sendBtn) sendBtn.onclick = null;
        if (inp) inp.onkeydown = null;
      }
    }
    $('dialog').style.display = 'flex';
  }

  function chatContextFor(ai, message) {
    const answers = [];
    const saved = mem.answers || {};
    for (const h of Object.values(HOSTS)) {
      for (const q of h.questions || []) {
        const a = saved[q.id];
        if (a === undefined || a === null || a === '') continue;
        const label = typeof a === 'number' ? q.opts[a]?.t : a;
        if (label) answers.push({ question: q.q, answer: String(label), asker: h.name, own: ai === hostAIs[h.id] });
      }
    }
    for (const q of YGG_QUESTIONS) {
      const a = saved[q.id];
      if (a === undefined || a === null || a === '') continue;
      const label = typeof a === 'number' ? q.answers[a]?.t : a;
      if (label) answers.push({ question: q.text, answer: String(label), asker: 'Yggdrasil', own: ai === hostAIs.yggdrasil });
    }
    const own = answers.filter((a) => a.own);
    const st = engine.getStatus();
    let spec = null;
    if (ai === partnerAI) spec = rules.species[st.species];
    else {
      const w = wilds.find((item) => item.ai === ai);
      if (w) spec = w.spec;
      else if (rules.species[ai.id]) spec = rules.species[ai.id];
    }
    const evolutions = ((spec && spec.evolutions) || []).map((ev) => rules.species[ev.to]?.name || ev.name).filter(Boolean);
    const activeQuests = Object.keys(quests.state.active || {})
      .map((id) => QUESTS.find((q) => q.id === id))
      .filter(Boolean)
      .map((q) => ({ title: q.title, desc: q.desc }));
    let storyText = null;
    if (story) {
      const ss = story.state;
      let premise = `${STORY_TITLE}: Digi-Eggs have stopped arriving at Primary Village because something in the Dark Area deletes scattered Digicores before they can be reborn.`;
      if (ai.id === 'king_drasil') premise += ' I believe we should quarantine the Dark Area to contain the corruption.';
      else if (ai.id === 'homeros') premise += ' I believe we must act before more Digimon are lost.';
      else if (ai.id === 'kunlun') premise += ' I believe the darkness should be healed, not simply destroyed.';
      else if (ai.id === 'yggdrasil') premise += ' You must listen to each host and choose with your own heart.';
      else if (ai.id === 'npc_mirei') premise += ' I have seen signs like this before, but there are things I am not yet ready to tell you.';
      else premise += ' The hosts disagree about how to stop it, and your partner will need you.';
      if (ss.done) storyText = `We completed ${STORY_TITLE}: the Null Echo was overcome, and Digi-Eggs are arriving at Primary Village again.`;
      else {
        const ch = STORY_CHAPTERS.find((c) => c.id === ss.chapter) || STORY_CHAPTERS[STORY_CHAPTERS.length - 1];
        const step = ss.started ? ch.steps[ss.step] : STORY_CHAPTERS[0].steps[0];
        storyText = premise + (step ? ` Next step: ${step.text}` : '') + ' You can review your progress in the Story Journal.';
      }
    }
    let gossip = null;
    try { gossip = Math.random() < 0.35 ? worldSim.randomGossipLine(ai.name) : null; } catch {}
    return {
      message,
      tamer: mem.tamerName || 'RG',
      location: TERMINAL_META[currentTerminal]?.name || 'the Digital World',
      answers: own.length ? own : answers,
      evolutions,
      quests: activeQuests,
      story: storyText,
      hunger: ai === partnerAI ? st.hunger : null,
      voice: ai === partnerAI ? worldSim.partnerVoiceStyle(ai) : '',
      gossip,
    };
  }

  function talkToHost(hostId) {
    const h = HOSTS[hostId];
    const ai = hostAIs[hostId];
    const gossip = worldSim.randomGossipLine(h.name);
    const intro = (!mem.metHosts[hostId] ? h.greeting : (gossip ? `${h.greeting} Word reached my server: ${gossip}.` : h.greeting)) + (story ? story.npcReaction(hostId) : '');
    mem.metHosts[hostId] = true;
    ai.recordEvent(`Tamer ${mem.tamerName} visited ${TERMINAL_META[currentTerminal].name}`, 'host visit', { joy: 0.1 });
    const buttons = [];
    const q = (h.questions || []).find((qq) => !mem.answers[qq.id]);
    if (q) {
      buttons.push({
        t: 'Answer Host Question',
        fn: () => openDialog({
          name: h.name, portrait: ASSETS.yggdrasil, text: q.q, ai,
          buttons: q.opts.map((o) => ({
            t: o.t,
            fn: () => {
              mem.answers[q.id] = o.t;
              const mult = worldSim.getDecree().bondBonus || 1;
              engine.act('adjustBond', { amount: Math.round(o.bond * mult) });
              worldSim.state.reputation.wisdom += 2;
              worldSim.addGossip(h.name, `you answered wisely at ${TERMINAL_META[currentTerminal].name}`, currentTerminal);
              openDialog({ name: h.name, portrait: ASSETS.yggdrasil, text: o.reply, ai, buttons: [{ t: 'Thank you', fn: closeDialog }] });
              save();
            },
          })),
        }),
      });
    }
    buttons.push(...questButtonsFor(hostId));
    buttons.push({ t: 'View Host Decree', fn: () => { const d = worldSim.getDecree(); $('dlgText').textContent = `${d.title} — ${d.effect} (Server Balance: VAC ${worldSim.state.balance.Vaccine}% / VIR ${worldSim.state.balance.Virus}% / DAT ${worldSim.state.balance.Data}%)`; } });
    buttons.push({ t: 'Leave', fn: closeDialog });
    openDialog({ name: h.name, portrait: ASSETS.yggdrasil, text: intro, ai, buttons });
    save();
  }

  function talkToYggdrasil() {
    const st = engine.getStatus();
    const lines = yggdrasilLines(st, mem);
    mem.metYgg = true;
    const q = nextYggQuestion(mem);
    const buttons = [];
    if (q) {
      buttons.push({
        t: 'Hear her question',
        fn: () => openDialog({
          name: 'Yggdrasil', portrait: ASSETS.yggdrasil, text: q.text, ai: hostAIs.yggdrasil,
          buttons: q.answers.map((o, index) => ({
            t: o.t,
            fn: () => {
              mem.answers[q.id] = index;
              engine.act('adjustBond', { amount: o.bond || 0 });
              worldSim.state.reputation.kindness += 2;
              openDialog({ name: 'Yggdrasil', portrait: ASSETS.yggdrasil, text: o.reply, ai: hostAIs.yggdrasil, buttons: [{ t: 'Understood', fn: closeDialog }] });
              save();
            },
          })),
        }),
      });
    }
    buttons.push({ t: 'Leave', fn: closeDialog });
    openDialog({ name: 'Yggdrasil', portrait: ASSETS.yggdrasil, text: lines.join(' ') + (story ? story.npcReaction('yggdrasil') : ''), ai: hostAIs.yggdrasil, buttons });
    save();
  }

  // --- Quests ---
  const dexCount = () => Object.keys(worldSim.state.dexMet).length;
  function questEvent(ev) {
    if (ev.type === 'dex') ev.count = dexCount();
    const done = quests.event(ev);
    for (const d of done) {
      const r = d.reward || {};
      if (r.bond) engine.act('adjustBond', { amount: Math.min(5, r.bond) });
      if (r.data) mem.dataLoad = (mem.dataLoad || 0) + r.data;
      for (const k of ['kindness', 'valor', 'wisdom']) if (r[k]) worldSim.state.reputation[k] += r[k];
      worldSim.logChronicle('quest', `Quest complete: ${d.title} (${d.giverName}). Reward: +${r.bond || 0} bond, +${r.data || 0}% Data Load.`);
      worldSim.addGossip(d.giverName, `you completed "${d.title}"`, currentTerminal);
      SFX.win();
      toast(`Quest complete: ${d.title}! +${r.bond || 0} bond, +${r.data || 0}% Data`);
    }
    if (done.length) { refreshHUD(); save(); }
  }

  function questButtonsFor(giver) {
    const list = quests.offeredBy(giver);
    if (!list.length) return [];
    return [{
      t: 'Quests (' + list.length + ')',
      fn: () => {
        const html = list.map((d) => {
          const active = quests.state.active[d.id];
          return `<div class="card"><b>${esc(d.title)}</b><br>${esc(d.desc)}<br><small>Reward: +${d.reward.bond} bond, +${d.reward.data}% Data Load</small><br>${active ? '<b>In progress:</b> ' + esc(quests.progressText(d.id)) : `<button data-accept="${d.id}">Accept</button>`}</div>`;
        }).join('');
        openModal('Quests', html, (el) => {
          el.querySelectorAll('[data-accept]').forEach((b) => {
            b.onclick = () => { quests.accept(b.dataset.accept, dexCount()); questEvent({ type: 'dex' }); toast('Quest accepted: ' + quests.def(b.dataset.accept).title); closeModal(); save(); };
          });
        });
      },
    }];
  }

  function openQuestLog() {
    const active = Object.keys(quests.state.active);
    const html = `
      <h3>Active quests</h3>
      ${active.length ? active.map((id) => { const d = quests.def(id); return `<div class="card"><b>${esc(d.title)}</b> <small>(${esc(d.giverName)})</small><br>${esc(d.desc)}<br><b>Progress:</b> ${esc(quests.progressText(id))}</div>`; }).join('') : '<p>No active quests. Talk to King Drasil, Homeros, Kunlun or Mirei to take one.</p>'}
      <h3>Completed (${quests.state.done.length} / ${QUESTS.length})</h3>
      ${quests.state.done.map((id) => `<div class="card">${esc(quests.def(id).title)}</div>`).join('') || '<p>None yet.</p>'}`;
    openModal('Quest Log', html);
  }

  // --- Battle with Vaccine/Virus/Data Triangle + Data Absorption ---
  function startBattle(w) {
    const st = engine.getStatus();
    if (!st.alive) { toast('Visit Primary Village (Dark Area terminal) to hatch a reborn Digi-Egg!'); return; }
    if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch {} }
    input.enabled = false;
    worldSim.markDex(w.species);

    const mySpec = rules.species[st.species] || { attribute: 'Free', power: 20 };
    const foeSpec = w.spec;
    const tri = attrMultiplier(mySpec.attribute, foeSpec.attribute);
    const foeTri = attrMultiplier(foeSpec.attribute, mySpec.attribute);
    const meta = TERMINAL_META[currentTerminal];
    const peakMult = w.peak ? 1.5 : 1.0;
    const decree = worldSim.getDecree();
    const vacDecreeBonus = (decree.id === 'virus_surge' && mySpec.attribute === 'Vaccine') ? 1.1 : 1.0;

    const myPow = ((mySpec.power || 20) + (st.training || 0) * 3.5 + (st.bond || 0) * 0.35 + (mem.dataLoad || 0) * 0.25) * vacDecreeBonus;
    const foePow = (foeSpec.power || 20) * meta.danger * peakMult;
    const stageHp = { baby1: 30, baby2: 45, child: 70, adult: 100, perfect: 130, ultimate: 160, superUltimate: 190 };

    $('bTitle').textContent = `${st.name} [${mySpec.attribute}] vs Wild ${foeSpec.name} [${foeSpec.attribute}]`;
    $('bMyImg').src = spriteURL(st.species);
    $('bFoeImg').src = spriteURL(w.species);
    $('bStats').innerHTML = `<div>Your attribute: <b>${mySpec.attribute}</b> vs <b>${foeSpec.attribute}</b> — ${tri.label}</div><div>Triangle: Vaccine &gt; Virus &gt; Data &gt; Vaccine</div><div>Foe: ${meta.name}${w.peak ? ' — Dragon Peaks!' : ''}</div>`;
    $('battle').style.display = 'flex';

    if (!battleUI) battleUI = createBattleUI({ $, SFX, onFinish: (result) => finishBattle(result, w, foeSpec, meta, decree) });
    battleUI.start({
      myName: st.name, foeName: foeSpec.name, myAttr: mySpec.attribute || 'Free', foeAttr: foeSpec.attribute || 'Free',
      myMax: Math.round((stageHp[st.stage] || 70) + (st.bond || 0) * 0.3),
      foeMax: Math.round((stageHp[foeSpec.stage] || 80) * Math.sqrt(meta.danger * peakMult)),
      myAtk: Math.max(4, myPow * 0.42) * tri.mult,
      foeAtk: Math.max(3, foePow * 0.3) * foeTri.mult,
      tri: tri.mult, triLabel: tri.label,
      foeInterval: 1.9,
      auto: !!mem.autoBattle,
    });
  }

  function finishBattle(result, w, foeSpec, meta, decree) {
    const st = engine.getStatus();
    mem.autoBattle = $('bAuto') ? $('bAuto').textContent.includes('ON') : mem.autoBattle;
    if (result === 'flee') {
      $('bResult').innerHTML = 'You stepped back. No data was loaded.';
      $('bClose').style.display = 'inline-block';
      return;
    }
    const won = result === 'win';
    const er = engine.act('battle', { won, opponent: w.species });
    // The engine resolves its own care-loop battle; nudge bond so the care loop follows the real-time outcome.
    const engineWon = er && er.ok ? !!er.win : won;
    if (er && er.ok && engineWon !== won) engine.act('adjustBond', { amount: won ? 3 : -3 });
    if (er && !er.ok) $('bStats').innerHTML += '<div><small>' + esc(er.message || '') + '</small></div>';
    if (won) {
      SFX.win();
      const dataGain = Math.round((12 + (foeSpec.power || 20) * 0.2) * meta.dataMult * (decree.dataBonus || 1));
      mem.dataLoad = (mem.dataLoad || 0) + dataGain;
      worldSim.markDex(w.species, { data: dataGain });
      worldSim.state.reputation.valor += 1;
      worldSim.addGossip(foeSpec.name, `you fought bravely against ${foeSpec.name} in ${meta.name}`, currentTerminal);
      worldSim.logChronicle('battle', `${mem.tamerName}'s ${st.name} defeated wild ${foeSpec.name} in ${meta.name} and loaded +${dataGain}% data.`);
      partnerAI.recordEvent(`Defeated wild ${foeSpec.name} and absorbed +${dataGain}% data`, 'battle won', { joy: 0.18, fear: -0.1 });
      triggerEvoBurst(w.x, getTerminalGround(currentTerminal, w.x, w.z), w.z, 0xf59e0b); defeat(w);
      $('bResult').innerHTML = `<b style="color:#38bdf8">VICTORY!</b> Absorbed <b>+${dataGain}% Data</b> from scattered ${esc(foeSpec.name)} packets! (Total Data Load: ${mem.dataLoad}%)`;
      questEvent({ type: 'defeat', terminal: currentTerminal, attribute: foeSpec.attribute, stage: foeSpec.stage });
      questEvent({ type: 'dex' });
    } else {
      SFX.lose();
      partnerAI.recordEvent(`Lost a tough battle to wild ${foeSpec.name} in ${meta.name}`, 'battle lost', { fear: 0.16, joy: -0.12 });
      scare(w, player.pos.x, player.pos.z);
      questEvent({ type: 'loss', terminal: currentTerminal });
      $('bResult').innerHTML = `<b style="color:#fb923c">DEFEAT.</b> ${esc(st.name)}'s waveform was scrambled — rest, feed, and train before a rematch.`;
    }
    $('bClose').style.display = 'inline-block';
    refreshHUD();
    save();
  }
  $('bClose').onclick = () => { $('battle').style.display = 'none'; input.enabled = loggedIn; };

  // --- Primary Village Digi-Egg Rebirth ---
  function openRebirthModal() {
    const st = engine.getStatus();
    const starters = rules.starters || [{ id: 'botamon', label: 'Botamon Egg' }];
    const body = `
      <p>At <b>Primary Village (Village of Beginnings)</b>, scattered Digicore data reconfigures into a new Digi-Egg.</p>
      <p>Current partner: <b>${esc(st.name)}</b> (${st.alive ? 'Alive' : 'Data Scattered — ready for rebirth'}).</p>
      <div class="egg-grid">${starters.map((s) => `<button class="egg-btn" data-rebirth="${s.id}"><img src="${spriteURL(s.id)}"><span>${esc(s.label)}</span></button>`).join('')}</div>
    `;
    openModal('Primary Village — Digi-Egg Rebirth', body, (el) => {
      el.querySelectorAll('[data-rebirth]').forEach((b) => {
        b.onclick = () => {
          mem.pastLifeEcho = st.name;
          engine.newGame(b.dataset.rebirth);
          mem.hearts.partner = null;
          ensurePartnerAI();
          const ns = engine.getStatus();
          setDigiSpecies(partnerSprite, ns.species, STAGE_HEIGHT[ns.stage] || 1.1);
          triggerEvoBurst(pPos.x, pPos.y, pPos.z, 0x2dd4bf);
          worldSim.logChronicle('rebirth', `${mem.tamerName}'s partner was reborn at Primary Village as ${ns.name} (carrying memory echo of ${st.name}).`);
          closeModal();
          toast('Reborn as ' + ns.name + '!');
          refreshHUD(); save();
        };
      });
    });
  }

  // --- Reusable Modal (Lore Archive + Chronicle, World Dex, AI Hearts Settings, Status + DNA) ---
  function closeModal() {
    $('modalOverlay').style.display = 'none';
    input.enabled = loggedIn;
  }
  function openModal(title, html, onMount) {
    if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch {} }
    input.enabled = false;
    $('modalTitle').textContent = title;
    $('modalBody').innerHTML = html;
    $('modalOverlay').style.display = 'flex';
    if (onMount) onMount($('modalBody'));
  }
  if ($('modalClose')) $('modalClose').onclick = closeModal;

  function openArchiveModal() {
    const d = worldSim.getDecree();
    const loreHtml = LORE_ENTRIES.map((e) => e.credits
      ? '<div class="card"><h4>' + esc(e.title) + '</h4><p>' + esc(MODEL_CREDITS_NOTICE) + '</p><ul>' +
        MODEL_CREDITS.map((c) => '<li><a href="' + esc(c.source) + '" target="_blank" rel="noopener noreferrer" style="color:#38bdf8">' + esc(c.name) + ' — RigModels</a></li>').join('') +
        '</ul></div>'
      : '<div class="card"><h4>' + esc(e.title) + '</h4><p>' + esc(e.body) + '</p><small>Source: ' + esc(e.source) + '</small></div>').join('');
    const chronHtml = [...worldSim.state.chronicle].reverse().slice(0, 25).map((c) => `<div class="chron-row"><span class="tag">${esc(c.kind)}</span> ${esc(c.text)}</div>`).join('');
    const html = `
      <div class="card" style="border-color:#38bdf8">
        <b>Active Host Decree:</b> ${esc(d.title)} — ${esc(d.effect)}<br>
        <small>Server Attribute Balance: Vaccine ${worldSim.state.balance.Vaccine}% · Virus ${worldSim.state.balance.Virus}% · Data ${worldSim.state.balance.Data}% | Tamer Rep: Kindness ${worldSim.state.reputation.kindness} · Valor ${worldSim.state.reputation.valor} · Wisdom ${worldSim.state.reputation.wisdom}</small>
      </div>
      <h3>Digital World Chronicle (Live Sim Feed)</h3>
      <div class="chron-list">${chronHtml}</div>
      <h3 style="margin-top:14px">What Makes a Digimon? (Verified Lore)</h3>
      ${loreHtml}
    `;
    openModal('Kernel Nexus Archive & Chronicle', html);
  }

  function openAISettingsModal() {
    const hasGpu = speech.hasWebGPU();
    const html = `
      <p>Every Digimon runs a <b>DigimonAI Heart</b> (traits, feelings, 100-event memory, relationships). Choose how they speak:</p>
      <div class="card">
        <label><input type="radio" name="aiMode" value="procedural" ${speech.cfg.mode === 'procedural' ? 'checked' : ''}> <b>Procedural Heart Speech</b> (Instant, works on phones & desktop, 0 MB download)</label>
      </div>
      <div class="card">
        <label><input type="radio" name="aiMode" value="webllm" ${speech.cfg.mode === 'webllm' ? 'checked' : ''} ${hasGpu ? '' : 'disabled'}> <b>In-Browser WebLLM (WebGPU)</b> ${hasGpu ? '— WebGPU detected!' : '— WebGPU not available on this browser'}</label>
        <div style="margin-top:6px">
          <select id="webllmModelSel">
            <option value="Qwen2.5-0.5B-Instruct-q4f16_1-MLC" ${speech.cfg.webllmModel.includes('Qwen') ? 'selected' : ''}>Qwen2.5-0.5B-Instruct (~400–600 MB)</option>
            <option value="Llama-3.2-1B-Instruct-q4f16_1-MLC" ${speech.cfg.webllmModel.includes('Llama') ? 'selected' : ''}>Llama-3.2-1B-Instruct (~800 MB–1 GB)</option>
          </select>
          <button id="wakeWebLLM" ${hasGpu ? '' : 'disabled'}>Wake AI Hearts (Download Model)</button>
          <div id="webllmStatus" style="font-size:12px;margin-top:4px;color:#93c5fd">${speech.isWebLLMReady() ? 'Loaded & ready!' : 'Opt-in only.'}</div>
        </div>
      </div>
      <div class="card">
        <label><input type="radio" name="aiMode" value="ollama" ${speech.cfg.mode === 'ollama' ? 'checked' : ''}> <b>Local Ollama</b> (for laptop/desktop)</label>
        <div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">
          <input id="ollamaUrl" value="${esc(speech.cfg.ollamaUrl)}" placeholder="http://localhost:11434" style="flex:1">
          <input id="ollamaModel" value="${esc(speech.cfg.ollamaModel)}" placeholder="llama3.2" style="width:120px">
          <button id="testOllamaBtn">Test</button>
        </div>
        <small>Note: Start Ollama with <code>OLLAMA_ORIGINS=* ollama serve</code> so GitHub Pages can connect (CORS).</small>
        <div id="ollamaStatus" style="font-size:12px;margin-top:4px;color:#93c5fd"></div>
      </div>
      <div style="margin-top:10px;display:flex;gap:8px;justify-content:flex-end">
        <button id="saveAISettings">Save AI Settings</button>
      </div>
    `;
    openModal('AI Hearts & Speech Backends', html, (el) => {
      el.querySelector('#wakeWebLLM').onclick = async () => {
        speech.cfg.webllmModel = el.querySelector('#webllmModelSel').value;
        el.querySelector('#webllmStatus').textContent = 'Downloading & initializing WebLLM…';
        try {
          await speech.initWebLLM((msg) => { el.querySelector('#webllmStatus').textContent = msg; });
          el.querySelector('#webllmStatus').textContent = 'WebLLM ready! Digimon hearts are awake.';
          el.querySelector('input[value="webllm"]').checked = true;
          save();
        } catch (e) {
          el.querySelector('#webllmStatus').textContent = 'Failed: ' + (e.message || e);
        }
      };
      el.querySelector('#testOllamaBtn').onclick = async () => {
        speech.cfg.ollamaUrl = el.querySelector('#ollamaUrl').value.trim();
        speech.cfg.ollamaModel = el.querySelector('#ollamaModel').value.trim();
        el.querySelector('#ollamaStatus').textContent = 'Testing…';
        try {
          const models = await speech.testOllama();
          el.querySelector('#ollamaStatus').textContent = 'Connected! Models: ' + (models.slice(0, 5).join(', ') || 'none listed');
        } catch (e) {
          el.querySelector('#ollamaStatus').textContent = 'Could not reach Ollama: ' + (e.message || e);
        }
      };
      el.querySelector('#saveAISettings').onclick = () => {
        const sel = el.querySelector('input[name="aiMode"]:checked');
        if (sel) speech.cfg.mode = sel.value;
        speech.cfg.ollamaUrl = el.querySelector('#ollamaUrl').value.trim();
        speech.cfg.ollamaModel = el.querySelector('#ollamaModel').value.trim();
        save();
        toast('AI Speech backend: ' + speech.cfg.mode);
        closeModal();
      };
    });
  }

  function openDexModal() {
    const all = Object.entries(rules.species).filter(([, s]) => s.version !== 0);
    const metCount = Object.keys(worldSim.state.dexMet).length;
    const renderList = (q, stFilter, attrFilter) => {
      const ql = (q || '').toLowerCase();
      const rows = all.filter(([id, s]) => {
        if (stFilter && s.stage !== stFilter) return false;
        if (attrFilter && s.attribute !== attrFilter) return false;
        if (ql && !s.name.toLowerCase().includes(ql) && !s.field.toLowerCase().includes(ql)) return false;
        return true;
      }).slice(0, 80);
      return rows.map(([id, s]) => {
        const m = worldSim.state.dexMet[id];
        return `<div class="dex-card ${m ? 'met' : ''}"><img src="${spriteURL(id)}" loading="lazy"><div><b>${esc(s.name)}</b><br><small>${s.stage} · ${s.attribute} · ${esc(s.field)}</small></div></div>`;
      }).join('');
    };
    const html = `
      <p><b>${all.length}</b> official V-Pet Digimon live in this Digital World (Met: <b>${metCount}</b>). <small>Stats are game-balance estimates; names/stages/attributes/links from humulos.com.</small></p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px">
        <input id="dexQ" placeholder="Search name or field…" style="flex:1;min-width:140px">
        <select id="dexSt"><option value="">All Stages</option><option value="baby1">Baby I</option><option value="baby2">Baby II</option><option value="child">Child</option><option value="adult">Adult</option><option value="perfect">Perfect</option><option value="ultimate">Ultimate</option><option value="superUltimate">Super Ultimate</option></select>
        <select id="dexAt"><option value="">All Attributes</option><option value="Vaccine">Vaccine</option><option value="Virus">Virus</option><option value="Data">Data</option><option value="Free">Free</option></select>
      </div>
      <div id="dexGrid" class="dex-grid">${renderList('', '', '')}</div>
    `;
    openModal('Digital World Dex (348 Digimon)', html, (el) => {
      const upd = () => { el.querySelector('#dexGrid').innerHTML = renderList(el.querySelector('#dexQ').value, el.querySelector('#dexSt').value, el.querySelector('#dexAt').value); };
      el.querySelector('#dexQ').oninput = upd;
      el.querySelector('#dexSt').onchange = upd;
      el.querySelector('#dexAt').onchange = upd;
    });
  }

  function openStatusModal() {
    const st = engine.getStatus();
    const spec = rules.species[st.species] || {};
    const evos = engine.possibleEvolutions ? engine.possibleEvolutions() : [];
    const dna = (rules.dnaPairs || []).filter((p) => p.a === st.species || p.b === st.species);
    const canDna = (st.bond || 0) >= 35 && (mem.dataLoad || 0) >= 50;
    const traitsStr = Object.entries(partnerAI.traits).map(([k, v]) => `${k}: ${Math.round(v * 100)}%`).join(' · ');
    const feelStr = Object.entries(partnerAI.feelings).map(([k, v]) => `${k}: ${Math.round(v * 100)}%`).join(' · ');
    const memLines = partnerAI.recentMemorySummary(6).split('\n').map((l) => `<div>${esc(l)}</div>`).join('');
    const html = `
      <div style="display:flex;gap:12px;align-items:center;margin-bottom:10px">
        <img src="${spriteURL(st.species)}" style="width:64px;height:64px;image-rendering:pixelated;background:rgba(255,255,255,0.06);border-radius:10px;padding:4px">
        <div>
          <h3 style="margin:0">${esc(st.name)} <small>(${spec.stage || st.stage} · ${spec.attribute || 'Free'} · ${esc(spec.field || '')})</small></h3>
          <div>Bond: <b>${st.bond}</b> · Training: <b>${st.training}</b> · Data Load: <b>${mem.dataLoad || 0}%</b> · Care Mistakes: <b>${st.careMistakes}</b></div>
          <div><small>Bond Voice: <i>${esc(worldSim.partnerVoiceStyle(partnerAI))}</i></small></div>
        </div>
      </div>
      <div class="card"><b>AI Heart Traits:</b> ${traitsStr}<br><b>Current Feelings:</b> ${feelStr}</div>
      <div class="card"><b>Recent Digicore Memory:</b> ${memLines}</div>
      <div class="card"><b>Possible Evolutions:</b> ${evos.length ? evos.map((e) => esc(e.name || e.to)).join(', ') : 'Keep training, caring, and loading data to unlock next stage.'}</div>
      ${dna.length ? `<div class="card"><b>DNA Digivolution Resonance:</b> ${dna.map((d) => `<button data-dna="${d.to}" ${canDna ? '' : 'disabled'}>DNA → ${esc(d.label)}</button>`).join(' ')}<br><small>${canDna ? 'Ready! (Bond ≥ 35 & Data Load ≥ 50%)' : 'Needs Bond ≥ 35 & Data Load ≥ 50% (win wild battles to load data).'}</small></div>` : ''}
      <div class="card"><b>Time Speed (Testing):</b> <button data-spd="1">1x</button> <button data-spd="5">5x</button> <button data-spd="20">20x</button> <small>(Current: ${mem.speed || 1}x)</small></div>
      <div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">
        <button id="talkPartnerBtn">Talk to ${esc(st.name)}</button>
        <button id="forceRebirthBtn">Primary Village Rebirth</button>
      </div>
    `;
    openModal('Partner Digicore & Status', html, (el) => {
      el.querySelector('#talkPartnerBtn').onclick = () => {
        closeModal();
        partnerAI.speak(`Tamer ${mem.tamerName} opened a heart-to-heart chat with you in ${TERMINAL_META[currentTerminal].name}. Your bond voice is ${worldSim.partnerVoiceStyle(partnerAI)}.`, (p, a, s) => speech.generate(p, a, s, { priority: true }))
          .then((reply) => openDialog({ name: st.name, portrait: spriteURL(st.species), text: reply, ai: partnerAI, buttons: [{ t: 'Close', fn: closeDialog }] }));
      };
      el.querySelector('#forceRebirthBtn').onclick = () => { closeModal(); openRebirthModal(); };
      el.querySelectorAll('[data-dna]').forEach((b) => {
        b.onclick = () => {
          const toId = b.dataset.dna;
          const toSpec = rules.species[toId];
          if (!toSpec) return;
          const raw = engine.serialize();
          if (raw && raw.pet) { raw.pet.species = toId; raw.pet.stage = toSpec.stage; engine.load(raw); }
          lastSpec = toId;
          const h = speciesHeight(toId, toSpec.stage);
          setDigiSpecies(partnerSprite, toId, h);
          tryAttachGLB(toId, partnerGroup, partnerSprite, h);
          ensurePartnerAI();
          partnerAI.recordEvent('DNA Digivolved into ' + toSpec.name + '!', 'dna evolution', { joy: 0.4, fear: -0.25 });
          worldSim.markDex(toId, { evolved: true });
          worldSim.logChronicle('evolution', `${mem.tamerName}'s partner achieved DNA Digivolution into ${toSpec.name}!`);
          triggerEvoBurst(pPos.x, pPos.y, pPos.z, 0xfbbf24);
          showEvoBanner('DNA DIGIVOLUTION!', toSpec.name);
          closeModal(); refreshHUD(); save();
        };
      });
      el.querySelectorAll('[data-spd]').forEach((b) => {
        b.onclick = () => {
          const s = Number(b.dataset.spd) || 1;
          mem.speed = s;
          if (engine.setSpeed) engine.setSpeed(s);
          toast('Game clock speed: ' + s + 'x');
          closeModal(); save();
        };
      });
    });
  }

  // --- Interaction Handler (E key / Ⓔ button) ---
  function findInteractTarget() {
    const px = player.pos.x, pz = player.pos.z;
    // Check terminal gates
    const tObj = netTerminals[currentTerminal];
    const gates = currentTerminal === 'kingdom' ? [kingdomGate] : (tObj?.gates || []);
    for (const gt of gates) {
      if (gt && Math.hypot(gt.position.x - px, gt.position.z - pz) < 6.5) {
        return { kind: 'gate', gate: gt, label: `[E] Enter Gate → ${gt.userData.label}` };
      }
    }
    if (story && story.interactGazimon()) return { kind: 'gazimon', label: '[E] Approach the corrupted Gazimon' };
    // Check Mirei Mikagura & her partners in Hub
    if (currentTerminal === 'hub' && Math.hypot(mireiPos.x - px, mireiPos.z - pz) < 6.0) {
      return { kind: 'mirei', label: '[E] Speak with Mirei Mikagura (+ Angewomon & LadyDevimon)' };
    }
    // Lost Digi-Egg for the escort quest (next to the Lore Archive kiosk)
    if (currentTerminal === 'hub' && quests.state.active.kd_escort && !quests.state.carryingEgg && eggProp && Math.hypot(eggProp.position.x - px, eggProp.position.z - pz) < 4.5) {
      return { kind: 'egg', label: '[E] Pick up the lost Digi-Egg' };
    }
    if (currentTerminal === 'darkarea' && quests.state.carryingEgg && tObj?.rebirthPad && Math.hypot(tObj.rebirthPad.position.x - px, tObj.rebirthPad.position.z - pz) < 12) {
      return { kind: 'deliver', label: '[E] Deliver the lost Digi-Egg to Primary Village' };
    }
    // Check Lore Archive Kiosk in Hub
    if (currentTerminal === 'hub' && tObj?.kiosk && Math.hypot(tObj.kiosk.position.x - px, tObj.kiosk.position.z - pz) < 6) {
      return { kind: 'archive', label: '[E] Open Kernel Nexus Archive & Chronicle' };
    }
    // Check Primary Village Rebirth Pad in Dark Area
    if (currentTerminal === 'darkarea' && tObj?.rebirthPad && Math.hypot(tObj.rebirthPad.position.x - px, tObj.rebirthPad.position.z - pz) < 11) {
      return { kind: 'rebirth', label: '[E] Primary Village — Digi-Egg Rebirth' };
    }
    // Check Network Host (King Drasil, Homeros, Kunlun)
    if (tObj?.host && Math.hypot(tObj.host.position.x - px, tObj.host.position.z - pz) < 9.5) {
      const h = HOSTS[tObj.host.userData.hostId];
      return { kind: 'host', hostId: h.id, label: `[E] Speak with ${h.name}` };
    }
    // Check Royal Kingdom Yggdrasil & Royal Knights
    if (currentTerminal === 'kingdom') {
      if (Math.hypot(yggPos.x - px, yggPos.z - pz) < 8) return { kind: 'ygg', label: '[E] Speak with Yggdrasil' };
      for (const k of knightObjs) {
        if (Math.hypot(k.pos.x - px, k.pos.z - pz) < 6.5) return { kind: 'knight', knight: k, label: `[E] Speak with ${k.name}` };
      }
    }
    // Check nearest wild Digimon
    const w = nearestWild(px, pz, 7.5);
    if (w) return { kind: 'wild', wild: w, label: `[E] ${w.spec.name} [${w.spec.attribute}] — Talk or Battle` };
    return null;
  }

  input.onInteract = () => {
    if (!loggedIn || dlgOpen || performance.now() < interactBlockedUntil) return;
    const tgt = findInteractTarget();
    if (!tgt) return;
    if (story && story.onInteract(tgt.kind, tgt)) return;
    if (tgt.kind === 'gate') enterTerminal(tgt.gate.userData.targetId);
    else if (tgt.kind === 'mirei') {
      const gossip = worldSim.randomGossipLine('Mirei Mikagura');
      const intro = "I am Mirei Mikagura. I exist between servers — kept anchored only by the light and shadow of my partners, Angewomon and LadyDevimon. Your partner's Phase Electron waveform is unusually clear." + (story ? story.npcReaction('mirei') : '') + (gossip ? " Even across terminals, data whispers: " + gossip + "." : "");
      mireiAI.recordEvent(`Spoke with Tamer ${mem.tamerName} at Kernel Nexus`, 'tamer chat', { loneliness: -0.18, curiosity: 0.08 });
      openDialog({
        name: 'Mirei Mikagura (Threshold Theater)',
        portrait: spriteURL('angewomon'),
        text: intro,
        ai: mireiAI,
        buttons: [
          { t: 'Talk to Angewomon', fn: () => mireiAngeAI.speak(`Tamer ${mem.tamerName} greeted you beside Mirei at Kernel Nexus.`, (p, a, s) => speech.generate(p, a, s, { priority: true })).then((r) => openDialog({ name: "Angewomon (Mirei's Partner)", portrait: spriteURL('angewomon'), text: r, ai: mireiAngeAI, buttons: [{ t: 'Close', fn: closeDialog }] })) },
          { t: 'Talk to LadyDevimon', fn: () => mireiLadyAI.speak(`Tamer ${mem.tamerName} greeted you beside Mirei at Kernel Nexus.`, (p, a, s) => speech.generate(p, a, s, { priority: true })).then((r) => openDialog({ name: "LadyDevimon (Mirei's Partner)", portrait: spriteURL('lady_devimon'), text: r, ai: mireiLadyAI, buttons: [{ t: 'Close', fn: closeDialog }] })) },
          ...questButtonsFor('mirei'),
          { t: 'Leave', fn: closeDialog },
        ],
      });
      save();
    }
    else if (tgt.kind === 'egg') { questEvent({ type: 'pickupEgg' }); if (eggProp) eggProp.visible = false; toast('You picked up the lost Digi-Egg. Carry it to Primary Village (Dark Area).'); save(); }
    else if (tgt.kind === 'archive') openArchiveModal();
    else if (tgt.kind === 'deliver') { questEvent({ type: 'deliverEgg' }); if (eggProp) eggProp.visible = quests.state.active.kd_escort ? true : false; toast('The lost Digi-Egg is safe at Primary Village.'); save(); }
    else if (tgt.kind === 'rebirth') openRebirthModal();
    else if (tgt.kind === 'host') talkToHost(tgt.hostId);
    else if (tgt.kind === 'ygg') talkToYggdrasil();
    else if (tgt.kind === 'knight') {
      const k = tgt.knight;
      const gossip = worldSim.randomGossipLine(k.name);
      const sit = `Tamer ${mem.tamerName} approached you at the Royal Kingdom castle.${gossip ? ' You heard: ' + gossip : ''}`;
      k.ai.speak(sit, (p, a, s) => speech.generate(p, a, s, { priority: true })).then((reply) => {
        openDialog({ name: k.name + ' (Royal Knight)', portrait: spriteURL(k.id), text: reply, ai: k.ai, buttons: [{ t: 'Salute', fn: closeDialog }] });
      });
    } else if (tgt.kind === 'wild') {
      const w = tgt.wild;
      worldSim.markDex(w.species);
      const gossip = worldSim.randomGossipLine(w.spec.name);
      const sit = `Tamer ${mem.tamerName} approached you in ${TERMINAL_META[currentTerminal].name}.${gossip ? ' You heard gossip: ' + gossip : ''}`;
      w.ai.speak(sit, (p, a, s) => speech.generate(p, a, s, { priority: true })).then((reply) => {
        openDialog({
          name: `Wild ${w.spec.name} [${w.spec.attribute}]`,
          portrait: spriteURL(w.species),
          text: reply,
          ai: w.ai,
          buttons: [
            { t: 'Battle (Absorb Data)', fn: () => { closeDialog(); startBattle(w); } },
            { t: 'Befriend (+Kindness)', fn: () => {
              w.ai.updateRelationship('tamer', mem.tamerName, 0.35, 'chat');
              w.ai.recordEvent(`Tamer ${mem.tamerName} greeted me kindly in ${TERMINAL_META[currentTerminal].name}`, 'befriend', { joy: 0.25, fear: -0.2 });
              worldSim.state.reputation.kindness += 1;
              worldSim.addGossip(w.spec.name, `you showed kindness in ${TERMINAL_META[currentTerminal].name}`, currentTerminal);
              engine.act('adjustBond', { amount: 3 });
              toast(`Befriended ${w.spec.name}!`);
              questEvent({ type: 'befriend', terminal: currentTerminal });
              closeDialog(); save();
            }},
            { t: 'Leave', fn: closeDialog },
          ],
        });
      });
    }
  };

  // --- Care & UI Buttons ---
  function refreshHUD() {
    const st = engine.getStatus();
    const spec = rules.species[st.species] || {};
    if ($('pImg')) $('pImg').src = spriteURL(st.species);
    if ($('pName')) $('pName').textContent = `${st.name} [${spec.attribute || 'Free'}]`;
    if ($('pSub')) $('pSub').textContent = `${spec.stage || st.stage} · Bond ${st.bond} · Data ${mem.dataLoad || 0}%`;
    if ($('pBars')) $('pBars').textContent = `Hunger ${st.hunger ?? 0} | Strength ${st.strength ?? 0} | Bond ${st.bond ?? 0}`;
    const db = $('decreeBadge');
    if (db) db.textContent = '' + worldSim.getDecree().title;
  }

  document.querySelectorAll('[data-act]').forEach((btn) => {
    btn.onclick = () => {
      if (!loggedIn) return;
      const act = btn.dataset.act;
      SFX.beep();
      if (act === 'status') { openStatusModal(); return; }
      if (act === 'talk' && story && story.onPartnerTalk()) return;
      if (act === 'talk') {
        const st = engine.getStatus();
        partnerAI.speak(`Tamer ${mem.tamerName} wants to chat in ${TERMINAL_META[currentTerminal].name}. Bond voice: ${worldSim.partnerVoiceStyle(partnerAI)}.`, (p, a, s) => speech.generate(p, a, s, { priority: true }))
          .then((reply) => openDialog({ name: st.name, portrait: spriteURL(st.species), text: reply, ai: partnerAI, buttons: [{ t: 'Close', fn: closeDialog }] }));
        return;
      }
      if (act === 'ai') { openAISettingsModal(); return; }
      if (act === 'dex') { openDexModal(); return; }
      if (act === 'archive') { openArchiveModal(); return; }
      if (act === 'quests') { openQuestLog(); return; }
      if (act === 'story') { story.openJournal(); return; }
      if (act === 'amb') { const on = Ambience.toggle(); btn.textContent = on ? 'Ambience: ON' : 'Ambience: OFF'; return; }
      if (act === 'models') { const m = setModelMode(getModelMode() === '3d' ? 'sprite' : '3d'); btn.textContent = m === '3d' ? 'Models: 3D' : 'Models: Sprites'; toast(m === '3d' ? '3D figures ON' : 'Sprite billboards ON'); return; }
    if (act === 'quiet') { mem.quiet = !mem.quiet; btn.textContent = mem.quiet ? 'Quiet: ON' : 'Quiet: OFF'; toast(mem.quiet ? 'Partner quiet mode ON' : 'Partner chatter ON'); save(); return; }
      if (act === 'sfx') { const m = SFX.toggle(); btn.textContent = m ? 'SFX: OFF' : 'SFX: ON'; Ambience.syncMute(); return; }
      engine.act(act);
      partnerAI.recordEvent(`Tamer performed care action: ${act}`, 'care', { joy: 0.12, loneliness: -0.15 });
      if (act === 'feed' || act === 'clean' || act === 'heal') worldSim.state.reputation.kindness += 1;
      toast(`${engine.getStatus().name}: ${act}!`);
      refreshHUD(); save();
    };
  });

  if ($('termSelect')) {
    $('termSelect').onchange = (e) => enterTerminal(e.target.value);
  }
  if ($('viewBtn')) {
    $('viewBtn').onclick = () => { const m = player.toggleView(); toast(m === 'fp' ? 'First-Person POV' : 'Third-Person View'); };
  }

  // --- Login Screen Setup ---
  function setupLoginScreen() {
    const ov = $('loginOverlay');
    if (!ov) { loggedIn = true; enterTerminal(new URLSearchParams(location.search).get('t') || mem.terminal || 'hub', true); return; }
    input.enabled = false;
    $('tamerNameInput').value = mem.tamerName || 'RG';
    const eggSel = $('eggSelect');
    if (eggSel) {
      eggSel.innerHTML = (rules.starters || []).map((s) => `<option value="${s.id}">${esc(s.label)}</option>`).join('');
    }
    const contBtn = $('continueBtn');
    if (contBtn) {
      contBtn.style.display = hasExistingSave ? 'inline-block' : 'none';
      if (hasExistingSave) contBtn.textContent = `▶ Continue (${engine.getStatus().name})`;
    }
    const gBtn = $('googleLoginBtn'), gHint = $('firebaseHint');
    if (gHint) gHint.textContent = isFirebaseConfigured ? 'Firebase configured — Google Cloud Sync ready.' : 'Local Save Mode (add free Firebase config in world/firebase-config.js for Google Sign-In).';
    if (gBtn) {
      gBtn.onclick = async () => {
        const res = await signInWithGoogle();
        if (!res.ok) { if (gHint) gHint.textContent = res.reason; return; }
        $('tamerNameInput').value = res.user.name;
        const cs = await cloudLoad();
        if (cs && hydrateSave(cs)) { ensurePartnerAI(); toast('Loaded cloud save!'); }
        if (gHint) gHint.textContent = 'Signed in as ' + res.user.name;
      };
    }

    const startWorld = (isNew) => {
      mem.tamerName = ($('tamerNameInput').value || 'RG').trim();
      if (isNew) {
        engine.newGame(eggSel ? eggSel.value : 'botamon');
        mem.hearts.partner = null;
        mem.dataLoad = 0;
        ensurePartnerAI();
      }
      ov.style.display = 'none';
      loggedIn = true;
      input.enabled = true;
      const urlTerm = new URLSearchParams(location.search).get('t');
      enterTerminal(urlTerm || mem.terminal || 'hub', true);
      refreshHUD();

      // Living world while away summary!
      const away = worldSim.simulateAway();
      if (away && away.events.length) {
        openModal(`While You Were Away (${away.elapsedMin} min)`,
          `<p>The Digital World kept evolving while you were offline:</p><ul>${away.events.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`);
      }
      story.onGameStart(isNew);
      save();
    };

    if (contBtn) contBtn.onclick = () => startWorld(false);
    $('newGameBtn').onclick = () => startWorld(true);
  }
  setupLoginScreen();

  // --- Main Game Loop ---
  let simAcc = 0, saveAcc = 0, chatAcc = 24;
  function update(dt) {
    if (!loggedIn) return;
    simAcc += dt;
    saveAcc += dt;
    chatAcc -= dt;

    if (simAcc >= 1.0) {
      simAcc = 0;
      engine.syncTime();
      const st = engine.getStatus();
      // Detect evolution!
      if (st.species !== lastSpec) {
        const oldName = (rules.species[lastSpec] && rules.species[lastSpec].name) || lastSpec;
        lastSpec = st.species;
        const h = speciesHeight(st.species, st.stage);
        setDigiSpecies(partnerSprite, st.species, h);
        tryAttachGLB(st.species, partnerGroup, partnerSprite, h);
        ensurePartnerAI();
        partnerAI.recordEvent(`Evolved from ${oldName} into ${st.name}!`, 'evolution', { joy: 0.35, fear: -0.2 });
        worldSim.markDex(st.species, { evolved: true });
        worldSim.logChronicle('evolution', `${mem.tamerName}'s ${oldName} digivolved into ${st.name}!`);
        triggerEvoBurst(pPos.x, pPos.y, pPos.z, 0x38bdf8); showEvoBanner('DIGIVOLUTION!', `${oldName} → ${st.name}`);
        setPartnerBubble(`I digivolved into ${st.name}!`, 7);
        toast(`DIGIVOLUTION! ${oldName} → ${st.name}!`);
        save();
      }
      // Detect death -> Primary Village rebirth notice
      if (!st.alive && !mem._deathNotified) {
        mem._deathNotified = true;
        worldSim.logChronicle('rebirth', `${st.name}'s data scattered — a Digi-Egg awaits at Primary Village.`);
        toast('Partner data scattered! Visit Primary Village (Dark Area terminal) for Digi-Egg rebirth.');
      } else if (st.alive) {
        mem._deathNotified = false;
      }
      refreshHUD();
    }

    if (saveAcc >= 25) { saveAcc = 0; save(); }

    // Partner follows Tamer smoothly
    const tx = player.pos.x + Math.cos(player.yaw) * 1.25 - Math.sin(player.yaw) * 1.35;
    const tz = player.pos.z - Math.sin(player.yaw) * 1.25 - Math.cos(player.yaw) * 1.35;
    const dx = tx - pPos.x, dz = tz - pPos.z, d = Math.hypot(dx, dz);
    let pvx = 0, pvz = 0;
    if (d > 1.2) {
      const spd = Math.min(13, d * 2.6);
      pvx = (dx / d) * spd; pvz = (dz / d) * spd;
      pPos.x += pvx * dt; pPos.z += pvz * dt;
    }
    const gy = getTerminalGround(currentTerminal, pPos.x, pPos.z);
    pPos.y = gy;
    partnerGroup.position.copy(pPos);
    faceSprite(partnerSprite, pvx, pvz, camera);
    updateGLBSkins(dt, camera, player.pos, dlgOpen, performance.now() / 1000);

    if (partnerBubbleTimer > 0) {
      partnerBubbleTimer -= dt;
      if (partnerBubbleTimer <= 0 && partnerBubble) { partnerGroup.remove(partnerBubble); partnerBubble = null; }
    }

    // Autonomous partner thoughts (respects Quiet toggle)
    if (chatAcc <= 0) {
      chatAcc = 32 + Math.random() * 25;
      if (!mem.quiet && !dlgOpen && engine.getStatus().alive) {
        const sit = `Walking beside Tamer ${mem.tamerName} in ${TERMINAL_META[currentTerminal].name} (ambient). Bond voice: ${worldSim.partnerVoiceStyle(partnerAI)}.`;
        partnerAI.speak(sit, (p, a, s) => speech.generate(p, a, s)).then((line) => setPartnerBubble(line, 5.5));
      }
    }

    // Update 3D Evolution Data-Burst particles
    if (activeBurst) {
      activeBurst.t += dt;
      const p = activeBurst.pts.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        p.setX(i, p.getX(i) + activeBurst.vel[i * 3] * dt);
        p.setY(i, p.getY(i) + activeBurst.vel[i * 3 + 1] * dt);
        p.setZ(i, p.getZ(i) + activeBurst.vel[i * 3 + 2] * dt);
      }
      p.needsUpdate = true;
      activeBurst.pts.material.opacity = Math.max(0, 1 - activeBurst.t / activeBurst.dur);
      if (activeBurst.t >= activeBurst.dur) {
        scene.remove(activeBurst.pts);
        activeBurst.pts.geometry.dispose();
        activeBurst.pts.material.dispose();
        activeBurst = null;
      }
    }

    Ambience.update(dt);
    refreshEggProp();
    if (story) story.update(dt);

    if (dlgOpen && talkAnchor && Math.hypot(player.pos.x - talkAnchor.x, player.pos.z - talkAnchor.z) > 4) closeDialog();

    // Update wild Digimon
    const isNight = sky && (sky.timeOfDay < 0.22 || sky.timeOfDay > 0.78);
    updateWilds(dt, player.pos, camera, isNight);

    // Update interact prompt
    const tgt = findInteractTarget();
    const pr = $('prompt');
    if (pr) {
      pr.style.display = tgt && !dlgOpen ? 'block' : 'none';
      if (tgt) pr.textContent = tgt.label;
    }
  }

  return {
    engine,
    speech,
    worldSim,
    get partnerAI() { return partnerAI; },
    get currentTerminal() { return currentTerminal; },
    enterTerminal,
    save,
    update,
    openArchiveModal,
    openAISettingsModal,
    openDexModal,
    openStatusModal,
    closeDialog,
    closeTopUI,
    chatTest: { talkToHost, talkToYggdrasil, get hosts() { return hostAIs; }, mirei: mireiAI, ange: mireiAngeAI, lady: mireiLadyAI, knights: () => knightAIs },
    startWorldForTest: () => { loggedIn = true; input.enabled = true; enterTerminal('hub', true); },
    get story() { return story; },
  };
}
