import * as THREE from 'three';
import { getHeight } from '../terrain.js';
import { CASTLE, MOUNTAINS, WATER_LEVEL } from '../config.js';
import { TERMINAL_META, getTerminalGround } from '../terminals.js';
import { makeDigiSprite, faceSprite, setDigiSpecies, textSprite, bubbleSprite } from './billboards.js';
import { tryAttachGLB } from './glb-loader.js';
import { DigimonAI, defaultTraitsFor } from '../ai/heart.js';

// Real-life 1:1 scale heights in meters (1 unit = 1 m)
export const STAGE_HEIGHT = {
  baby1: 0.28, baby2: 0.42, child: 0.85, adult: 2.1,
  perfect: 3.4, ultimate: 5.2, superUltimate: 7.5,
};
const HUMANOID_RX = /ange|devi|lady|knight|gallant|alpha|magna|beelze|crusader|sakuya|rose|lilith|lucemon|mastemon|wizarmon|myotis|vamde/i;
const GIANT_RX = /grey|dra|tyrano|whale|seadra|exam|chaos|omni|omega|imperial|machinedra|mugendra/i;
export function speciesHeight(id, stage) {
  let h = STAGE_HEIGHT[stage] || 1.2;
  if (HUMANOID_RX.test(id)) {
    if (stage === 'perfect') h = 2.3;
    else if (stage === 'ultimate') h = 3.1;
    else if (stage === 'superUltimate') h = 3.8;
  } else if (GIANT_RX.test(id)) {
    if (stage === 'adult') h = 2.9;
    else if (stage === 'perfect') h = 4.6;
    else if (stage === 'ultimate') h = 6.6;
    else if (stage === 'superUltimate') h = 8.5;
  }
  return h;
}

export const wilds = [];
const rnd = Math.random;
let sceneRef = null, rulesRef = null, activeTerminal = 'hub', speechRef = null, onEventRef = () => {};
let wildGroup = null;
let bubbleCooldown = 0;

export function inPeakZone(x, z) {
  if (activeTerminal !== 'kingdom') return false;
  for (const m of MOUNTAINS) if (Math.hypot(x - m.x, z - m.z) < m.r * 0.75 && getHeight(x, z) > 30) return true;
  return false;
}

function poolForTerminal(rules, termId) {
  const meta = TERMINAL_META[termId] || TERMINAL_META.hub;
  const preferred = [];
  const fallback = [];
  for (const [id, s] of Object.entries(rules.species)) {
    if (s.version === 0) continue;
    if (!meta.stages.includes(s.stage)) continue;
    if (meta.fields.includes(s.field)) preferred.push(id);
    else fallback.push(id);
  }
  return { preferred: preferred.length ? preferred : fallback, fallback: fallback.length ? fallback : preferred };
}

function spawnPoint(termId) {
  const meta = TERMINAL_META[termId] || TERMINAL_META.hub;
  const lim = Math.min(meta.half - 10, termId === 'kingdom' ? 250 : meta.half - 8);
  for (let i = 0; i < 40; i++) {
    const x = (rnd() * 2 - 1) * lim;
    const z = (rnd() * 2 - 1) * lim;
    if (termId === 'kingdom') {
      if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < 28) continue;
      if (getHeight(x, z) < WATER_LEVEL + 1.2) continue;
    } else if (termId === 'hub') {
      if (Math.hypot(x, z + 10) < 16) continue;
      if (Math.hypot(x, z - 26) < 10) continue;
    } else {
      if (Math.hypot(x, z + 32) < 16) continue;
      if (Math.hypot(x, z - 44) < 12) continue;
      if (termId === 'darkarea' && x > 10 && z > 8) continue; // keep Primary Village peaceful
    }
    return { x, z };
  }
  return { x: 18, z: -18 };
}

export function clearWilds() {
  if (wildGroup && sceneRef) sceneRef.remove(wildGroup);
  wildGroup = null;
  wilds.length = 0;
}

export function initWilds(scene, rules, termId, isMobile, speechEngine, onEvent, savedHearts = {}) {
  sceneRef = scene;
  rulesRef = rules;
  activeTerminal = termId;
  speechRef = speechEngine;
  onEventRef = onEvent || (() => {});
  clearWilds();

  wildGroup = new THREE.Group();
  scene.add(wildGroup);

  const count = termId === 'hub' ? (isMobile ? 10 : 16) : (isMobile ? 16 : 26);
  const { preferred, fallback } = poolForTerminal(rules, termId);
  const allPool = preferred.length ? preferred : Object.keys(rules.species);

  // Create 3-4 territory/pack anchors
  const anchors = [];
  for (let a = 0; a < 4; a++) anchors.push(spawnPoint(termId));

  const residents = FEATURED_WILDS[termId] || [];
  for (let i = 0; i < count + residents.length; i++) {
    const usePref = rnd() < 0.8 || !fallback.length;
    const pool = usePref ? preferred : fallback;
    const featured = i >= count ? residents[i - count] : null;
    const sid = featured ? featured.id : (pool[Math.floor(rnd() * pool.length)] || allPool[0]);
    const spec = EXTRA_WILDS[sid] || rules.species[sid];
    if (!spec) continue;

    const anchor = anchors[i % anchors.length];
    const pt = featured ? featuredPoint(termId, featured, i - count) : (i % 3 === 0 ? spawnPoint(termId) : {
      x: anchor.x + (rnd() - 0.5) * 26,
      z: anchor.z + (rnd() - 0.5) * 26,
    });
    const h = speciesHeight(sid, spec.stage);
    const g = new THREE.Group();
    const spr = makeDigiSprite(sid, h);
    g.add(spr);

    const attrTag = spec.attribute === 'Vaccine' ? '[VAC]' : spec.attribute === 'Virus' ? '[VIR]' : spec.attribute === 'Data' ? '[DAT]' : '[FREE]';
    const lbl = textSprite(`${spec.name} ${attrTag}`, 0.44, {
      color: spec.attribute === 'Vaccine' ? '#bae6fd' : spec.attribute === 'Virus' ? '#fdba74' : '#fef3c7',
      bg: 'rgba(10,16,28,0.72)',
    });
    lbl.position.y = h + 0.48;
    g.add(lbl);

    const y = (sid === 'cutemon' ? cuteGround(pt.x, pt.z) : getTerminalGround(termId, pt.x, pt.z));
    g.position.set(pt.x, y, pt.z);
    wildGroup.add(g);
    tryAttachGLB(sid, g, spr, h);

    const heartKey = `wild_${termId}_${sid}_${i}`;
    const ai = savedHearts[heartKey]
      ? DigimonAI.fromJSON(savedHearts[heartKey])
      : new DigimonAI(spec.name, `${spec.stage} ${spec.attribute} Digimon`, defaultTraitsFor(spec, sid, rnd), {
          id: heartKey, stage: spec.stage, attribute: spec.attribute, field: spec.field,
        });

    wilds.push({
      uid: heartKey,
      species: sid,
      spec,
      group: g,
      sprite: spr,
      label: lbl,
      bubble: null,
      bubbleTimer: 0,
      ai,
      x: pt.x, z: pt.z,
      homeX: pt.x, homeZ: pt.z,
      vx: 0, vz: 0,
      state: 'wander',
      timer: 1 + rnd() * 4,
      target: null,
      respawn: 0,
      dataLoaded: 0,
      peak: inPeakZone(pt.x, pt.z),
      featured: !!featured,
    });
  }
}


// Additional wild-only species; the original 348-species raising roster is unchanged.
export const EXTRA_WILDS = {
  // Cutemon: Child, Vaccine, Virus Busters (Wikimon). Stats are game estimates.
  cutemon: { name: 'Cutemon', stage: 'child', version: 0, attribute: 'Vaccine', field: 'Virus Busters',
    power: 22, hp: 80, ageToEvolve: 45, evolutions: [], statsEstimated: true },
};

// Ensure visitors can meet some of the detailed models near each terminal entrance.
const FEATURED_WILDS = {
  hub: [{ id: 'agumon' }, { id: 'gabumon' }, { id: 'palmon' }],
  kingdom: [{ id: 'greymon' }, { id: 'coredramon_blue' }, { id: 'coredramon_green' }, { id: 'wingdramon' }],
  iliad: [{ id: 'griffomon' }],
  shambala: [{ id: 'growmon' }, { id: 'xv_mon' }],
  darkarea: [{ id: 'murmukusmon', x: -8, z: 12 }, { id: 'cutemon', x: 27, z: 18 }],
};
function featuredPoint(termId, featured, index) {
  if (featured.x !== undefined) return { x: featured.x, z: featured.z };
  const sp = TERMINAL_META[termId].spawn;
  const yaw = sp.yaw || 0;
  const side = (index - ((FEATURED_WILDS[termId].length - 1) / 2)) * 5.5;
  const ahead = 13 + (index % 2) * 3;
  return {
    x: sp.x - Math.sin(yaw) * ahead + Math.cos(yaw) * side,
    z: sp.z - Math.cos(yaw) * ahead - Math.sin(yaw) * side,
  };
}

// The Primary Village floor and its rebirth sanctuary are raised above the terrain.
function cuteGround(x, z) {
  const base = getTerminalGround('darkarea', x, z);
  return Math.hypot(x - 24, z - 18) <= 11.5 ? Math.max(base, 0.355) : Math.max(base, 0.1);
}
function setBubble(w, text, secs = 5.5) {
  if (w.bubble) { w.group.remove(w.bubble); w.bubble = null; }
  const b = bubbleSprite(text, 0.56);
  const h = speciesHeight(w.species, w.spec.stage);
  b.position.y = h + 1.15;
  w.group.add(b);
  w.bubble = b;
  w.bubbleTimer = secs;
}

function tryWildEvolve(w) {
  const evos = (w.spec.evolutions || []).map((e) => e.to).filter((id) => rulesRef.species[id]);
  if (!evos.length) return false;
  const nextId = evos[Math.floor(rnd() * evos.length)];
  const nextSpec = rulesRef.species[nextId];
  const oldName = w.spec.name;
  w.species = nextId;
  w.spec = nextSpec;
  const h = speciesHeight(nextId, nextSpec.stage);
  setDigiSpecies(w.sprite, nextId, h);
  tryAttachGLB(nextId, w.group, w.sprite, h);
  w.group.remove(w.label);
  const attrTag = nextSpec.attribute === 'Vaccine' ? '[VAC]' : nextSpec.attribute === 'Virus' ? '[VIR]' : nextSpec.attribute === 'Data' ? '[DAT]' : '[FREE]';
  w.label = textSprite(`${nextSpec.name} ${attrTag}`, 0.44, { color: '#fef08a', bg: 'rgba(10,16,28,0.8)' });
  w.label.position.y = h + 0.48;
  w.group.add(w.label);
  w.ai.name = nextSpec.name;
  w.ai.stage = nextSpec.stage;
  w.ai.attribute = nextSpec.attribute;
  w.ai.recordEvent(`Evolved from ${oldName} into ${nextSpec.name} after absorbing wild data`, 'wild evolution', { joy: 0.25, fear: -0.15 });
  setBubble(w, `I evolved into ${nextSpec.name}!`, 6.5);
  onEventRef('wildEvolve', { oldName, newName: nextSpec.name, x: w.x, z: w.z });
  return true;
}

export function updateWilds(dt, playerPos, camera, isNight = false) {
  bubbleCooldown = Math.max(0, bubbleCooldown - dt);
  const meta = TERMINAL_META[activeTerminal] || TERMINAL_META.hub;
  const lim = meta.half - 6;

  for (const w of wilds) {
    if (w.bubbleTimer > 0) {
      w.bubbleTimer -= dt;
      if (w.bubbleTimer <= 0 && w.bubble) { w.group.remove(w.bubble); w.bubble = null; }
    }
    if (w.respawn > 0) {
      w.respawn -= dt;
      if (w.respawn <= 0) {
        const pt = w.featured ? { x: w.homeX, z: w.homeZ } : spawnPoint(activeTerminal);
        w.x = pt.x; w.z = pt.z; w.group.visible = true; w.state = 'wander';
      }
      continue;
    }

    // Day/night ecosystem schedule: nocturnal Nightmare Soldiers/Virus thrive at night; others slow down
    const nocturnal = w.spec.field === 'Nightmare Soldiers' || w.spec.attribute === 'Virus';
    const activityMult = isNight ? (nocturnal ? 1.25 : 0.45) : (nocturnal ? 0.7 : 1.0);

    w.timer -= dt;
    if (w.timer <= 0) {
      if (w.state === 'scuffle' && w.target) {
        const foe = w.target;
        const myPow = (w.spec.power || 20) * (0.85 + rnd() * 0.35);
        const foePow = (foe.spec.power || 20) * (0.85 + rnd() * 0.35);
        if (myPow >= foePow) {
          w.dataLoaded++;
          w.ai.recordEvent(`Won a wild clash against ${foe.spec.name} and absorbed data`, 'wild scuffle', { joy: 0.12 });
          w.ai.updateRelationship(foe.uid, foe.spec.name, -0.15, 'fight');
          foe.ai.recordEvent(`Lost a wild clash to ${w.spec.name}`, 'wild scuffle', { fear: 0.15, joy: -0.1 });
          if (w.dataLoaded >= 2 && rnd() < 0.55) tryWildEvolve(w);
        }
        w.target = null;
        w.state = 'wander';
        w.timer = 3 + rnd() * 4;
      } else {
        // Check nearby wild for pack chat or rivalry scuffle
        const near = wilds.find((o) => o !== w && o.respawn <= 0 && Math.hypot(o.x - w.x, o.z - w.z) < 11);
        if (near && rnd() < 0.28) {
          const sameField = near.spec.field === w.spec.field;
          if (!sameField && w.species !== 'cutemon' && near.species !== 'cutemon' && (w.ai.traits.aggression > 0.5 || rnd() < 0.35) && activeTerminal !== 'hub') {
            w.state = 'scuffle';
            w.target = near;
            w.timer = 2.6;
            const dx = near.x - w.x, dz = near.z - w.z, d = Math.hypot(dx, dz) || 1;
            w.vx = (dx / d) * 3.2; w.vz = (dz / d) * 3.2;
          } else {
            // Friendly pack interaction
            w.ai.updateRelationship(near.uid, near.spec.name, 0.15, 'chat');
            near.ai.updateRelationship(w.uid, w.spec.name, 0.15, 'chat');
            w.state = 'idle';
            w.vx = w.vz = 0;
            w.timer = 2.5 + rnd() * 3;
            if (bubbleCooldown <= 0 && Math.hypot(w.x - playerPos.x, w.z - playerPos.z) < 28) {
              bubbleCooldown = 5.5;
              w.ai.speak(`Wild banter with ${near.spec.name} in ${meta.name}`, (p, ai, sit) => speechRef.generate(p, ai, sit))
                .then((line) => setBubble(w, line, 5.2));
            }
          }
        } else {
          // Wander around home territory
          const ang = rnd() * Math.PI * 2;
          const pullX = (w.homeX - w.x) * 0.04;
          const pullZ = (w.homeZ - w.z) * 0.04;
          const spd = (0.9 + rnd() * 1.2) * activityMult;
          w.vx = Math.cos(ang) * spd + pullX;
          w.vz = Math.sin(ang) * spd + pullZ;
          w.state = rnd() < 0.3 ? 'idle' : 'wander';
          if (w.state === 'idle') { w.vx = w.vz = 0; }
          w.timer = 2 + rnd() * 4.5;
        }
      }
    }

    // Gentle obstacle avoidance around central host / castle
    const centerZ = activeTerminal === 'kingdom' ? CASTLE.z : (activeTerminal === 'hub' ? -10 : -32);
    const centerX = activeTerminal === 'kingdom' ? CASTLE.x : 0;
    const distC = Math.hypot(w.x - centerX, w.z - centerZ);
    const minR = activeTerminal === 'kingdom' ? 24 : 11;
    if (distC < minR && distC > 0.1) {
      w.vx += ((w.x - centerX) / distC) * 4 * dt;
      w.vz += ((w.z - centerZ) / distC) * 4 * dt;
    }

    w.x = Math.max(-lim, Math.min(lim, w.x + w.vx * dt));
    w.z = Math.max(-lim, Math.min(lim, w.z + w.vz * dt));
    if (w.species === 'cutemon') {
      w.x = Math.max(14, Math.min(40, w.x));
      w.z = Math.max(11, Math.min(34, w.z));
    }
    const y = (w.species === 'cutemon' ? cuteGround(w.x, w.z) : getTerminalGround(activeTerminal, w.x, w.z));
    const hop = w.state === 'scuffle' ? Math.abs(Math.sin(performance.now() * 0.015)) * 0.32 : 0;
    w.group.position.set(w.x, y + hop, w.z);
    faceSprite(w.sprite, w.vx, w.vz, camera);

    // Ambient speech bubble when Tamer walks close
    if (bubbleCooldown <= 0 && !w.bubble && Math.hypot(w.x - playerPos.x, w.z - playerPos.z) < 13 && rnd() < 0.012) {
      bubbleCooldown = 7.0;
      w.ai.nudgeFeelings({ loneliness: -0.1, curiosity: 0.08 });
      w.ai.speak(`A human Tamer walked near you in ${meta.name} (ambient).`, (p, ai, sit) => speechRef.generate(p, ai, sit))
        .then((line) => setBubble(w, line, 5.0));
    }
  }
}

export function nearestWild(x, z, maxD = 8.5) {
  let best = null, bd = maxD;
  for (const w of wilds) {
    if (w.respawn > 0) continue;
    const d = Math.hypot(w.x - x, w.z - z);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
}

export function defeat(w) {
  w.respawn = 45;
  w.group.visible = false;
  w.state = 'defeated';
}

export function scare(w, px, pz) {
  const dx = w.x - px, dz = w.z - pz, d = Math.hypot(dx, dz) || 1;
  w.vx = (dx / d) * 6; w.vz = (dz / d) * 6;
  w.state = 'flee'; w.timer = 3;
}
