// Story engine + UI for "The Silence of Primary Village". See story-data.js for chapters and scenes.
import * as THREE from 'three';
import { spriteURL, makeDigiSprite } from './billboards.js';
import { ASSETS } from '../assets.gen.js';
import { CAST, PLACES, CHAPTERS, SCENES, STORY_TITLE } from './story-data.js';

const SIDE_NAME = { drasil: 'King Drasil', homeros: 'Homeros', kunlun: 'Kunlun' };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const CSS = `
#storyCut { position: fixed; inset: 0; z-index: 100; display: none; pointer-events: auto; cursor: pointer; }
#storyCut.on { display: block; }
#storyCut .bar { position: absolute; left: 0; right: 0; height: 9vh; background: #000; transition: transform .5s; }
#storyCut .bar.top { top: 0; } #storyCut .bar.bot { bottom: 0; }
#storyCut .chap { position: absolute; top: calc(9vh + 10px); left: 0; right: 0; text-align: center; color: #fde68a; font-weight: 700; letter-spacing: .06em; font-size: 14px; text-shadow: 0 2px 6px #000; pointer-events: none; }
#storyCut .skip { position: absolute; top: calc(9vh + 6px); right: 12px; z-index: 2; font-size: 13px; padding: 7px 12px; background: rgba(0,0,0,.7); }
#storyBox { position: absolute; left: 50%; transform: translateX(-50%); bottom: calc(9vh + 12px); width: min(760px, calc(100vw - 20px));
  display: flex; gap: 12px; align-items: flex-start; background: rgba(8,15,28,.97); border: 1px solid rgba(56,189,248,.45); border-radius: 14px; padding: 12px 14px; }
#storyPortrait { width: 76px; height: 76px; flex: 0 0 76px; border-radius: 12px; background: #e6edf7; object-fit: contain; image-rendering: pixelated; padding: 3px; }
#storyPortrait.glyph { display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 26px; color: #0b1220; image-rendering: auto; }
#storyWho { font-weight: 800; font-size: 14px; margin-bottom: 4px; }
#storyText { font-size: 16px; line-height: 1.5; color: #f8fafc; min-height: 48px; }
#storyNext { margin-top: 6px; font-size: 12px; color: #94a3b8; text-align: right; }
#storyChoices { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }
#storyChoices button { text-align: left; font-size: 14px; padding: 10px 12px; border-color: #f59e0b; }
#storyTracker { position: absolute; top: 96px; left: 10px; width: 250px; background: rgba(8,15,28,.82); border: 1px solid rgba(245,158,11,.45);
  border-radius: 10px; padding: 7px 10px; pointer-events: auto; cursor: pointer; font-size: 12px; line-height: 1.35; }
#storyTracker b { color: #fde68a; display: block; font-size: 12px; }
#storyTracker .obj { color: #eef6ff; }
#storyTracker .hint { color: #7dd3fc; margin-top: 2px; font-weight: 600; }
@media (max-width: 680px) {
  #storyTracker { top: 146px; left: 6px; width: 62vw; max-width: 250px; font-size: 11.5px; padding: 5px 8px; }
  #storyBox { flex-wrap: nowrap; padding: 10px; gap: 9px; bottom: calc(9vh + 8px); }
  #storyPortrait { width: 54px; height: 54px; flex-basis: 54px; }
  #storyText { font-size: 15px; }
  #storyCut .bar { height: 7vh; }
  #storyCut .chap { top: calc(7vh + 8px); font-size: 12.5px; padding: 0 70px; }
  #storyCut .skip { top: calc(7vh + 4px); }
}
`;

export function createStory(ctx) {
  const { scene, player, camera, isMobile, toast } = ctx;
  const st = Object.assign({ started: false, introDone: false, chapter: 1, step: 0, flags: {}, journal: [], done: false, sealsOff: false, legacy: false }, ctx.saved || {});
  st.flags = st.flags || {}; st.journal = st.journal || [];

  // ---- DOM ----
  const style = document.createElement('style'); style.textContent = CSS; document.body.appendChild(style);
  const cut = document.createElement('div'); cut.id = 'storyCut';
  cut.innerHTML = '<div class="bar top"></div><div class="bar bot"></div><div class="chap" id="storyChap"></div><button class="skip" id="storySkip" type="button">Skip ⏭</button>' +
    '<div id="storyBox"><div id="storyPortrait"></div><div style="flex:1;min-width:0"><div id="storyWho"></div><div id="storyText"></div><div id="storyChoices"></div><div id="storyNext">Tap to continue ▸</div></div></div>';
  document.body.appendChild(cut);
  const tracker = document.createElement('div'); tracker.id = 'storyTracker'; tracker.style.display = 'none';
  const ui = document.getElementById('ui'); (ui || document.body).appendChild(tracker);
  tracker.onclick = () => openJournal();
  const IDS = { '.skip': 'storySkip', '.chap': 'storyChap' };
  const $c = (sel) => document.getElementById(IDS[sel] || sel.slice(1));

  // ---- Marker beacon ----
  const beacon = new THREE.Group();
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 14, 12, 1, true), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false }));
  beam.position.y = 7; beacon.add(beam);
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xfde68a }));
  diamond.position.y = 5.2; beacon.add(diamond);
  beacon.visible = false; scene.add(beacon);

  // Story NPC: corrupted Gazimon near Primary Village
  let gazi = null;
  if (ctx.darkRoot) {
    gazi = new THREE.Group();
    const spr = makeDigiSprite('gazimon', 1.3);
    gazi.add(spr);
    gazi.position.set(PLACES.gazimon.x, ctx.ground('darkarea', PLACES.gazimon.x, PLACES.gazimon.z), PLACES.gazimon.z);
    gazi.visible = false;
    ctx.darkRoot.add(gazi);
  }

  let playing = null; // { scene, lines, i, chars, onDone, choiceMade }
  let typeTimer = null;

  const chapter = () => CHAPTERS.find((c) => c.id === st.chapter) || CHAPTERS[CHAPTERS.length - 1];
  const curStep = () => (st.started && !st.done ? chapter().steps[st.step] : null);

  function partnerName() { return ctx.partnerName() || 'Partner'; }

  // ---------- Cutscene player ----------
  function portraitFor(who) {
    const c = CAST[who] || CAST.narrator;
    const el = $c('#storyPortrait');
    el.className = ''; el.textContent = ''; el.style.background = '';
    if (c.partner) { el.src = spriteURL(ctx.partnerSpecies()); return; }
    if (c.sprite) { el.src = spriteURL(c.sprite); return; }
    if (c.ygg) { el.src = ASSETS.yggdrasil; return; }
    if (el.removeAttribute) el.removeAttribute('src'); else el.src = '';
    el.className = 'glyph'; el.textContent = c.glyph || '✦'; el.style.background = c.color;
  }

  function focusOn(key) {
    if (!key) return;
    let p = PLACES[key];
    if (key === 'partner') { const pp = ctx.partnerPos(); p = { terminal: ctx.terminal(), x: pp.x, z: pp.z }; }
    if (!p || (p.terminal !== '*' && p.terminal !== ctx.terminal())) return;
    const dx = p.x - player.pos.x, dz = p.z - player.pos.z;
    if (Math.hypot(dx, dz) < 0.5) return;
    player.place(player.pos.x, player.pos.z, Math.atan2(-dx, -dz));
  }

  function showLine() {
    const ln = playing.lines[playing.i];
    const c = CAST[ln.who] || CAST.narrator;
    $c('#storyWho').textContent = c.partner ? partnerName() : c.name;
    $c('#storyWho').style.color = c.color;
    portraitFor(ln.who);
    focusOn(ln.focus);
    const full = ln.text.replace(/\{partner\}/g, partnerName());
    playing.full = full; playing.chars = 0;
    const tx = $c('#storyText'); tx.textContent = '';
    clearInterval(typeTimer);
    typeTimer = setInterval(() => {
      playing.chars += 2;
      tx.textContent = full.slice(0, playing.chars);
      if (playing.chars >= full.length) clearInterval(typeTimer);
    }, 18);
    $c('#storyChoices').innerHTML = '';
    $c('#storyNext').style.display = 'block';
  }

  function renderChoices() {
    const box = $c('#storyChoices'); box.innerHTML = '';
    $c('#storyNext').style.display = 'none';
    for (const ch of playing.scene.choices) {
      const b = document.createElement('button'); b.type = 'button'; b.textContent = ch.t;
      b.onclick = (e) => { e.stopPropagation(); choose(ch); };
      box.appendChild(b);
    }
  }

  function choose(ch) {
    st.flags[ch.flag] = ch.value;
    ctx.save();
    playing.choiceMade = ch.value;
    const after = (playing.scene.after && playing.scene.after[ch.value]) || [];
    playing.lines = playing.lines.concat(after);
    playing.i++;
    if (playing.i < playing.lines.length) showLine(); else endScene(false);
  }

  function advance() {
    if (!playing) return;
    if (playing.chars < playing.full.length) { clearInterval(typeTimer); playing.chars = playing.full.length; $c('#storyText').textContent = playing.full; return; }
    const isLast = playing.i >= playing.lines.length - 1;
    if (isLast && playing.scene.choices && !playing.choiceMade) { renderChoices(); return; }
    if (isLast) { endScene(false); return; }
    playing.i++; showLine();
  }

  function endScene(skipped) {
    if (!playing) return;
    clearInterval(typeTimer);
    const p = playing; playing = null;
    if (skipped && p.scene.choices && !p.choiceMade) {
      // Skipping never chooses for you: show the choice.
      playing = p; playing.i = playing.lines.length - 1; playing.chars = 1e9;
      cut.classList.add('on');
      showLine();
      clearInterval(typeTimer); playing.chars = playing.full.length; $c('#storyText').textContent = playing.full;
      renderChoices();
      return;
    }
    if (skipped && p.scene.choices && p.choiceMade) {
      const after = (p.scene.after && p.scene.after[p.choiceMade]) || [];
      for (const ln of after) journalLine(ln);
    }
    cut.classList.remove('on');
    tracker.style.visibility = '';
    if (ui) ui.style.visibility = '';
    ctx.setInputEnabled(true);
    if (p.onDone) p.onDone(p.choiceMade, skipped);
    refreshTracker();
    ctx.save();
  }

  function journalLine(ln) {
    const c = CAST[ln.who] || CAST.narrator;
    st.journal.push({ ch: st.chapter, who: c.partner ? partnerName() : c.name, text: ln.text });
    if (st.journal.length > 200) st.journal = st.journal.slice(-200);
  }

  function branchLines(scene) {
    const side = st.flags.side, fate = st.flags.fate;
    if (scene.branch === 'climax') {
      const ally = {
        drasil: { who: 'king_drasil', text: 'Royal Knights, form the quarantine ring! Tamer, hold the line.' },
        homeros: { who: 'homeros', text: 'Olympos XII, charge! Iliad fights beside you, Tamer!' },
        kunlun: { who: 'kunlun', text: 'Tentei Hachibushu, steady the flow. Let balance hold you, Tamer.' },
      }[side] || { who: 'yggdrasil', text: 'Royal Knights, protect the Tamer!' };
      const out = [ally];
      if (fate === 'saved') out.push({ who: 'gazimon', text: 'Hey! You saved me, remember? I\'m not running this time!' });
      else out.push({ who: 'narrator', text: 'For a moment you hear a small voice, like Gazimon\'s, lost somewhere in the noise.' });
      out.push(
        { who: 'mirei', text: 'It feeds on emptiness! Fill it with something it can\'t delete. Your memories!' },
        { who: 'partner', text: 'Tamer... I remember everything. When you fed me. When we lost. When you said my name.', focus: 'partner' },
        { who: 'partner', text: 'I\'m not data to be erased. I\'m your partner!' },
        { who: 'narrator', text: 'Light bursts from your partner\'s Digicore. The Ø symbols crack and scatter.' },
        { who: 'echo', text: '...remembered ... cannot ... delete ...' },
        { who: 'narrator', text: 'The Null Echo folds in on itself and fades. The streams to Primary Village begin to flow again.' },
      );
      return out;
    }
    if (scene.branch === 'epilogue') {
      const out = [];
      out.push({
        drasil: { who: 'king_drasil', text: 'You stood with my quarantine. I will admit: deletion was not the only answer.' },
        homeros: { who: 'homeros', text: 'You fought as Iliad hoped. Courage opened the way.' },
        kunlun: { who: 'kunlun', text: 'You chose balance. The wound is healing, not merely closed.' },
      }[side] || { who: 'yggdrasil', text: 'You chose with your own heart.' });
      if (fate === 'saved') out.push({ who: 'gazimon', text: 'Look! New eggs! I\'ll guard them. Promise!' });
      else out.push({ who: 'narrator', text: 'One small egg near the edge glows faintly, as if carrying a memory of Gazimon.' });
      out.push(
        { who: 'mirei', text: 'Thank you for not hating me. I\'ll watch the Threshold, so this never happens again.' },
        { who: 'yggdrasil', text: 'The Digital World will remember you, Tamer. And so will I.' },
        { who: 'partner', text: 'We did it together. Wherever you go, I\'m coming too!', focus: 'partner' },
        { who: 'narrator', text: '— End of ' + STORY_TITLE + ' — Thank you for playing.' },
      );
      return out;
    }
    return [];
  }

  function playScene(id, onDone, titleOverride) {
    const sc = SCENES[id];
    if (!sc) { if (onDone) onDone(); return; }
    if (ctx.closeDialog) ctx.closeDialog();
    const lines = sc.lines.concat(branchLines(sc));
    for (const ln of lines) journalLine(ln);
    playing = { id, scene: sc, lines, i: 0, chars: 0, full: '', onDone, choiceMade: null };
    $c('.chap').textContent = titleOverride || (sc.title ? STORY_TITLE + ' · ' + sc.title : chapter().title);
    cut.classList.add('on');
    tracker.style.visibility = 'hidden';
    if (ui) ui.style.visibility = 'hidden';
    ctx.setInputEnabled(false);
    if (document.pointerLockElement && document.exitPointerLock) { try { document.exitPointerLock(); } catch {} }
    showLine();
  }

  cut.addEventListener('pointerdown', (e) => { if (e.target.closest && (e.target.closest('.skip') || e.target.closest('#storyChoices') || e.target.closest('button'))) return; if ($c('#storyChoices').children.length) return; advance(); });
  $c('.skip').onclick = (e) => { e.stopPropagation(); if (!playing) return; for (const ln of playing.lines.slice(playing.i + 1)) {} endScene(true); };
  if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('keydown', (e) => {
    if (!playing) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); advance(); }
  });

  // ---------- Progression ----------
  function log(kind, text) { ctx.chronicle(kind, text); }

  function completeStep(choiceMade) {
    const step = curStep();
    if (!step) return;
    st.step++;
    const ch = chapter();
    if (st.step >= ch.steps.length) completeChapter(ch);
    refreshTracker();
    ctx.save();
  }

  function completeChapter(ch) {
    log('story', ch.title + ' complete.');
    if (ch.id === 1) { ctx.reward({ bond: 6 }); toast('Chapter 1 complete! Royal Kingdom, Iliad and Shambala await in Chapter 2.'); }
    if (ch.id === 2) { ctx.reward({ bond: 8 }); toast('Chapter 2 complete! The Dark Area gate is open.'); }
    if (ch.id === 3) { ctx.reward({ bond: 8, data: 40 }); toast('Chapter 3 complete! Evolution boost: +40% Data Load.'); ctx.partnerSay('I feel stronger... like I could digivolve soon!'); }
    if (ch.id === 4) { ctx.reward({ bond: 6 }); toast('Chapter 4 complete. The Null Echo waits in the Dark Area.'); }
    if (ch.id === 5) { ctx.reward({ bond: 12, data: 30 }); ctx.evolvePartner(); toast('Chapter 5 complete!'); }
    if (ch.id === 6) { st.done = true; ctx.reward({ bond: 10 }); toast('Story complete! Title earned: Keeper of the Village.'); log('story', ctx.tamer() + ' completed "' + STORY_TITLE + '".'); }
    if (ch.id < 6) { st.chapter = ch.id + 1; st.step = 0; log('story', chapter().title + ' begins: ' + chapter().goal); }
    recordChoiceMemories(ch.id);
  }

  function recordChoiceMemories(chId) {
    const side = st.flags.side, fate = st.flags.fate;
    if (chId === 2 && side) {
      ctx.remember('partner', 'Tamer chose to side with ' + SIDE_NAME[side] + ' about the silence of Primary Village.', { loyalty: 0 });
      ctx.gossip(SIDE_NAME[side], 'you sided with ' + SIDE_NAME[side] + ' at the Host Council');
    }
    if (chId === 3 && fate) {
      ctx.remember('partner', fate === 'saved' ? 'We saved the corrupted Gazimon near Primary Village by sharing our data.' : 'Tamer chose to delete the corrupted Gazimon near Primary Village.', fate === 'saved' ? { joy: 0.15 } : { fear: 0.12, joy: -0.1 });
      ctx.gossip('Gazimon', fate === 'saved' ? 'you saved a corrupted Gazimon at Primary Village' : 'you deleted a corrupted Gazimon at Primary Village');
      ctx.reputation(fate === 'saved' ? { kindness: 4 } : { valor: 3 });
    }
  }

  function runStepScene(step) {
    playScene(step.scene, (choice) => {
      afterScene(step, choice);
      completeStep(choice);
    });
  }

  function afterScene(step, choice) {
    const say = {
      c1_drasil: 'No more eggs? That\'s so sad... Let\'s help them!',
      c1_mirei: 'Mirei looked lonely. And she\'s hiding something, right?',
      c1_archive: 'Human-side relay... Is that from your world, Tamer?',
      c1_end: 'Three hosts! Let\'s go meet them all.',
      c2_choose: 'I\'ll follow your choice, Tamer.',
      c3_gazi: st.flags.fate === 'saved' ? 'I\'m glad we saved Gazimon.' : '...I hope we did the right thing.',
      c4_partner: 'I almost forgot you... I never want to feel that again.',
      c5_echo: 'Did you see me?! I digivolved!',
    }[step.id];
    if (say) ctx.partnerSay(say);
    if (step.id === 'c1_drasil') ctx.remember('king_drasil', 'Told Tamer ' + ctx.tamer() + ' about the missing Digi-Eggs.');
    if (step.id === 'c4_partner') ctx.remember('partner', 'The Null Echo tried to delete me, but Tamer called my name and I remembered.', { fear: 0.2 });
  }

  // Called by game.js before default interaction. Returns true if the story handled it.
  function onInteract(kind, info = {}) {
    if (playing) return true;
    const step = curStep();
    if (!step || step.type !== 'talk') return false;
    const map = { host: info.hostId, mirei: 'mirei', archive: 'archive', ygg: 'yggdrasil', gazimon: 'gazimon', partner: 'partner' };
    const target = map[kind];
    if (!target || target !== step.target) return false;
    const place = PLACES[step.target];
    if (place && place.terminal !== '*' && place.terminal !== ctx.terminal()) return false;
    runStepScene(step);
    return true;
  }

  function onPartnerTalk() {
    const step = curStep();
    if (step && step.type === 'talk' && step.target === 'partner' && !playing) { runStepScene(step); return true; }
    return false;
  }

  // Gate seals: returns a reason string if the gate to targetId is sealed by the story.
  function gateLocked(targetId) {
    if (!st.started || st.done || st.sealsOff) return null;
    if (targetId === 'hub') return null;
    const open = new Set(['hub']);
    for (const c of CHAPTERS) if (c.id <= st.chapter) for (const u of c.unlocks) open.add(u);
    // Chapter 1 unlocks nothing; finishing ch1 sets chapter 2 whose unlocks open the three worlds.
    if (st.chapter === 1) return ['kingdom', 'iliad', 'shambala', 'darkarea'].includes(targetId) ? 'This gate is sealed until Chapter 1 is complete. (Story seals can be turned off in the Story Journal.)' : null;
    if (!open.has(targetId)) return targetId === 'darkarea' ? 'The Dark Area gate is sealed until Chapter 2 is complete.' : 'This gate is sealed for now.';
    return null;
  }

  function update(dt) {
    if (gazi) {
      const s = curStep();
      gazi.visible = !!s && (s.id === 'c3_village' || s.id === 'c3_gazi' || (st.flags.fate === 'saved' && st.chapter >= 5));
    }
    const s = curStep();
    if (!s || playing) { beacon.visible = false; if (!s) tracker.style.display = st.done ? '' : tracker.style.display; updateHint(null); return; }
    const place = PLACES[s.target];
    const here = place && (place.terminal === '*' || place.terminal === ctx.terminal());
    if (here && s.target !== 'partner') {
      beacon.visible = true;
      beacon.position.set(place.x, ctx.ground(ctx.terminal(), place.x, place.z), place.z);
      diamond.rotation.y += dt * 1.5;
      diamond.position.y = 5.2 + Math.sin(performance.now() / 400) * 0.3;
    } else beacon.visible = false;
    if (s.type === 'goto' && here && Math.hypot(place.x - player.pos.x, place.z - player.pos.z) < (s.radius || 12)) {
      runStepScene(s);
    }
    updateHint(s);
  }

  let hintAcc = 0;
  function updateHint(s) {
    tracker.style.display = st.started && !playing ? '' : 'none';
    if (!st.started) return;
    if (st.done) { tracker.innerHTML = '<b>📖 ' + esc(STORY_TITLE) + '</b><div class="obj">Story complete. Tap to read the journal.</div>'; return; }
    const ch = chapter();
    let hint = '';
    if (s) {
      const place = PLACES[s.target];
      if (place && place.terminal !== '*' && place.terminal !== ctx.terminal()) {
        hint = '➤ Go to ' + ({ hub: 'Kernel Nexus', kingdom: 'Royal Kingdom', iliad: 'Iliad', shambala: 'Shambala', darkarea: 'Dark Area' }[place.terminal]);
      } else if (place) {
        const pp = s.target === 'partner' ? ctx.partnerPos() : place;
        const dx = pp.x - player.pos.x, dz = pp.z - player.pos.z;
        const dist = Math.hypot(dx, dz);
        // relative bearing: camera forward is (-sin yaw, -cos yaw)
        const fwd = -dx * Math.sin(player.yaw) - dz * Math.cos(player.yaw);
        const right = dx * Math.cos(player.yaw) - dz * Math.sin(player.yaw);
        const ang = Math.atan2(right, fwd);
        const arrow = Math.abs(ang) < 0.5 ? '↑ ahead' : Math.abs(ang) > 2.6 ? '↓ behind' : ang > 0 ? '→ right' : '← left';
        hint = '➤ ' + arrow + ' · ' + Math.round(dist) + ' m · ' + place.label;
      }
    }
    tracker.innerHTML = '<b>📖 ' + esc(ch.title) + '</b><div class="obj">' + esc(s ? s.text : '') + '</div><div class="hint">' + esc(hint) + '</div>';
  }

  // ---------- Start / intro ----------
  function startIntro(forceHub) {
    st.started = true; st.legacy = false;
    if (forceHub && ctx.terminal() !== 'hub') ctx.enterTerminal('hub');
    log('story', STORY_TITLE + ' begins: a Tamer arrives in the Kernel Nexus.');
    playScene('intro', () => { st.introDone = true; ctx.partnerSay('Let\'s go talk to King Drasil!'); refreshTracker(); ctx.save(); }, STORY_TITLE + ' · Prologue');
  }

  function onGameStart(isNew) {
    if (isNew) { Object.assign(st, { started: false, introDone: false, chapter: 1, step: 0, flags: {}, journal: [], done: false, legacy: false }); startIntro(true); return; }
    if (!st.started) { st.legacy = true; toast('📖 A story awaits: open "Story" to begin ' + STORY_TITLE + '.'); }
    refreshTracker();
  }

  // ---------- Journal ----------
  function openJournal() {
    if (playing) return;
    const ch = chapter();
    let html = '<p><b>' + esc(STORY_TITLE) + '</b></p>';
    if (!st.started) {
      html += '<p>A corruption from the Dark Area is deleting Digicores before they can be reborn. Begin the main story?</p><button data-story="begin" class="btn-primary">▶ Begin the story</button>';
    } else {
      html += '<div class="card"><b>' + esc(st.done ? 'Story complete' : ch.title) + '</b><br>' + esc(ch.goal) + (curStep() ? '<br><b>Objective:</b> ' + esc(curStep().text) : '') + '<br><small>Reward: ' + esc(ch.reward) + '</small></div>';
      const fl = [];
      if (st.flags.side) fl.push('You sided with <b>' + SIDE_NAME[st.flags.side] + '</b>.');
      if (st.flags.fate) fl.push(st.flags.fate === 'saved' ? 'You <b>saved</b> the corrupted Gazimon.' : 'You <b>deleted</b> the corrupted Gazimon.');
      if (fl.length) html += '<div class="card">' + fl.join('<br>') + '</div>';
      html += '<h3>Chapters</h3>' + CHAPTERS.map((c) => '<div class="card">' + (c.id < st.chapter || st.done ? '✅ ' : c.id === st.chapter ? '▶ ' : '🔒 ') + esc(c.title) + '</div>').join('');
      html += '<h3>Journal</h3>' + (st.journal.length ? st.journal.slice().reverse().map((j) => '<div class="card"><b>' + esc(j.who) + ':</b> ' + esc(j.text) + '</div>').join('') : '<p>Nothing recorded yet.</p>');
      html += '<button data-story="seals">Story gate seals: ' + (st.sealsOff ? 'OFF' : 'ON') + '</button> ';
      if (st.introDone && !playing) html += '<button data-story="replay">↻ Replay prologue</button>';
    }
    ctx.openModal('Story Journal', html, (el) => {
      const b = el.querySelector('[data-story="begin"]'); if (b) b.onclick = () => { ctx.closeModal(); startIntro(false); };
      const s = el.querySelector('[data-story="seals"]'); if (s) s.onclick = () => { st.sealsOff = !st.sealsOff; ctx.save(); openJournal(); };
      const r = el.querySelector('[data-story="replay"]'); if (r) r.onclick = () => { ctx.closeModal(); playScene('intro', null, STORY_TITLE + ' · Prologue'); };
    });
  }

  function refreshTracker() { updateHint(curStep()); }

  // Lines NPCs add to normal conversation, based on remembered choices.
  function npcReaction(npc) {
    if (!st.started) return '';
    const side = st.flags.side, fate = st.flags.fate;
    if (st.done) return ' Primary Village sings again, thanks to you.';
    if (npc === 'king_drasil' && side) return side === 'drasil' ? ' You stood with my quarantine. Do not waver.' : ' You chose another host\'s path. Prove it was wise.';
    if (npc === 'homeros' && side) return side === 'homeros' ? ' Iliad is proud to fight beside you.' : ' Iliad still believes the sword is needed.';
    if (npc === 'kunlun' && side) return side === 'kunlun' ? ' You walk the path of balance. Good.' : ' Force alone will not heal this wound.';
    if (npc === 'mirei' && fate) return fate === 'saved' ? ' I heard you saved that Gazimon. That was kind.' : ' I heard about the Gazimon you deleted. I wonder if it could have been saved.';
    if (npc === 'yggdrasil' && st.chapter >= 3) return ' Whatever you chose, protect your partner\'s heart.';
    return '';
  }

  function closeIfPlaying() { if (playing) { endScene(true); return true; } return false; }

  // Debug / test helpers
  function debugState() { return JSON.parse(JSON.stringify(st)); }
  function debugAdvance() { if (playing) { advance(); return; } const s = curStep(); if (s) runStepScene(s); }

  return {
    state: st, onInteract, onPartnerTalk, gateLocked, update, onGameStart, openJournal, npcReaction, closeIfPlaying,
    isPlaying: () => !!playing, serialize: () => JSON.parse(JSON.stringify(st)), refreshTracker,
    debugAdvance, debugState, playScene,
    interactGazimon: () => {
      if (!gazi || !gazi.visible || ctx.terminal() !== 'darkarea') return false;
      return Math.hypot(gazi.position.x - player.pos.x, gazi.position.z - player.pos.z) < 5;
    },
  };
}
