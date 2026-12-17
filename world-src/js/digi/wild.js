import * as THREE from 'three';
import { getHeight, getGroundHeight } from '../terrain.js';
import { CASTLE, VILLAGES, MOUNTAINS, WATER_LEVEL, HALF } from '../config.js';
import { mulberry32 } from '../noise.js';
import { makeDigiSprite, faceSprite, setDigiSpecies } from './billboards.js';

// Wild Digimon: wander, occasionally scuffle with each other, stronger ones at the dragon peaks.
export const STAGE_HEIGHT = { baby1: 1.0, baby2: 1.2, child: 1.7, adult: 2.6, perfect: 3.3, ultimate: 3.8, superUltimate: 4.2 };
export const wilds = [];
const rnd = Math.random;
let scene, rules, pools, onEvent = () => {};

export function inPeakZone(x, z) {
  for (const m of MOUNTAINS) if (Math.hypot(x - m.x, z - m.z) < m.r * 0.75 && getHeight(x, z) > 30) return true;
  return false;
}
function speciesPools(rules) {
  const by = {};
  for (const [id, s] of Object.entries(rules.species)) {
    if (s.version === 0) continue; // example/placeholder species (e.g. DNA example) are not wild
    (by[s.stage] = by[s.stage] || []).push(id);
  }
  return by;
}
function randomLandPoint(zone) {
  for (let i = 0; i < 200; i++) {
    let x, z;
    if (zone === 'peak') {
      const m = MOUNTAINS[Math.floor(rnd() * MOUNTAINS.length)];
      const a = rnd() * Math.PI * 2, r = m.r * (0.15 + rnd() * 0.55);
      x = m.x + Math.cos(a) * r; z = m.z + Math.sin(a) * r;
      if (getHeight(x, z) < 35) continue;
    } else {
      x = (rnd() * 2 - 1) * (HALF - 60); z = (rnd() * 2 - 1) * (HALF - 60);
      const h = getHeight(x, z);
      if (h < WATER_LEVEL + 0.8 || h > 32) continue;
      if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < CASTLE.r + 25) continue;
      if (VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < v.r * 0.8)) continue;
      if (inPeakZone(x, z)) continue;
    }
    return { x, z };
  }
  return { x: 60, z: 60 };
}
function chooseSpecies(zone) {
  const r = rnd();
  let stage;
  if (zone === 'peak') stage = r < 0.45 ? 'adult' : 'perfect';
  else stage = r < 0.62 ? 'child' : r < 0.95 ? 'adult' : 'perfect';
  const list = pools[stage] || pools.child;
  return list[Math.floor(rnd() * list.length)];
}

export function initWilds(s, r, count, peakCount, cb) {
  scene = s; rules = r; pools = speciesPools(r); onEvent = cb || onEvent;
  for (let i = 0; i < count; i++) spawn(i < peakCount ? 'peak' : 'field');
}
const shadowGeo = new THREE.CircleGeometry(0.5, 12).rotateX(-Math.PI / 2);
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.25, depthWrite: false });
function spawn(zone, w) {
  const species = chooseSpecies(zone);
  const stage = rules.species[species].stage;
  const h = STAGE_HEIGHT[stage] || 2;
  const pt = randomLandPoint(zone);
  if (!w) {
    w = { sprite: makeDigiSprite(species, h), shadow: new THREE.Mesh(shadowGeo, shadowMat) };
    scene.add(w.sprite); scene.add(w.shadow); wilds.push(w);
  } else setDigiSpecies(w.sprite, species, h);
  Object.assign(w, {
    species, stage, zone, power: zone === 'peak' ? 1.5 : 1, h,
    pos: new THREE.Vector3(pt.x, getGroundHeight(pt.x, pt.z), pt.z), home: new THREE.Vector3(pt.x, 0, pt.z),
    target: null, wait: rnd() * 4, speed: 1.2 + rnd() * 1.4, state: 'wander', t: rnd() * 10, foe: null, fightT: 0, goneT: 0, alpha: 1, faceRight: false,
  });
  w.shadow.scale.setScalar(h * 0.55);
  w.sprite.visible = w.shadow.visible = true;
  w.sprite.material.opacity = 1;
  return w;
}
export function defeat(w, respawnIn = 45) { w.state = 'gone'; w.goneT = respawnIn; w.poofT = 0.6; }
export function scare(w, from) {
  const dx = w.pos.x - from.x, dz = w.pos.z - from.z, d = Math.hypot(dx, dz) || 1;
  w.target = new THREE.Vector3(w.pos.x + dx / d * 25, 0, w.pos.z + dz / d * 25); w.wait = 0; w.state = 'wander'; w.speed = 4;
}
export function nearestWild(pos, maxD) {
  let best = null, bd = maxD;
  for (const w of wilds) {
    if (w.state !== 'wander') continue;
    const d = Math.hypot(w.pos.x - pos.x, w.pos.z - pos.z);
    if (d < bd) { bd = d; best = w; }
  }
  return best;
}

let fightTimer = 12;
const camRight = new THREE.Vector3();
export function updateWilds(dt, t, camera, playerPos, nightDim) {
  camRight.setFromMatrixColumn(camera.matrixWorld, 0);
  // occasionally start a scuffle between two nearby wanderers
  fightTimer -= dt;
  if (fightTimer <= 0) {
    fightTimer = 10 + rnd() * 15;
    const cand = wilds.filter((w) => w.state === 'wander');
    for (let i = 0; i < 8 && cand.length > 1; i++) {
      const a = cand[Math.floor(rnd() * cand.length)];
      let b = null, bd = 45;
      for (const c of cand) if (c !== a) { const d = a.pos.distanceTo(c.pos); if (d < bd) { bd = d; b = c; } }
      if (b) { a.state = b.state = 'approach'; a.foe = b; b.foe = a; break; }
    }
  }
  for (const w of wilds) {
    w.t += dt;
    const s = w.sprite;
    if (w.state === 'gone') {
      if (w.poofT > 0) { w.poofT -= dt; const k = Math.max(0, w.poofT / 0.6); s.scale.set(w.h * k, w.h * (0.3 + 0.7 * k), 1); if (w.poofT <= 0) { s.visible = w.shadow.visible = false; } }
      w.goneT -= dt;
      if (w.goneT <= 0) spawn(w.zone, w);
      continue;
    }
    // far away: freeze (cheap)
    const pd = Math.hypot(w.pos.x - playerPos.x, w.pos.z - playerPos.z);
    let moving = false, dx = 0, dz = 0;
    if (w.state === 'wander') {
      if (pd < 260) {
        if (!w.target) {
          w.wait -= dt;
          if (w.wait <= 0) { const a = rnd() * 6.283, r = 4 + rnd() * 22; w.target = new THREE.Vector3(w.home.x + Math.cos(a) * r, 0, w.home.z + Math.sin(a) * r); w.speed = 1.2 + rnd() * 1.4; }
        } else {
          dx = w.target.x - w.pos.x; dz = w.target.z - w.pos.z; const d = Math.hypot(dx, dz);
          if (d < 0.5) { w.target = null; w.wait = 2 + rnd() * 6; }
          else {
            const nx = w.pos.x + dx / d * w.speed * dt, nz = w.pos.z + dz / d * w.speed * dt;
            if (getHeight(nx, nz) > WATER_LEVEL + 0.4) { w.pos.x = nx; w.pos.z = nz; moving = true; } else { w.target = null; w.wait = 1; }
          }
        }
      }
    } else if (w.state === 'approach') {
      const f = w.foe;
      if (!f || f.state === 'gone') { w.state = 'wander'; w.foe = null; }
      else {
        dx = f.pos.x - w.pos.x; dz = f.pos.z - w.pos.z; const d = Math.hypot(dx, dz);
        if (d < (w.h + f.h) * 0.45) { w.state = f.state = 'fight'; w.fightT = f.fightT = 3.5; onEvent('wildFight', { a: w, b: f }); }
        else { w.pos.x += dx / d * 3 * dt; w.pos.z += dz / d * 3 * dt; moving = true; }
      }
    } else if (w.state === 'fight') {
      w.fightT -= dt;
      const f = w.foe;
      dx = f ? f.pos.x - w.pos.x : 0; dz = f ? f.pos.z - w.pos.z : 0;
      w.jx = Math.sin(w.t * 37) * 0.25; w.jy = Math.abs(Math.sin(w.t * 23)) * 0.5;
      if (w.fightT <= 0 && f && f.state === 'fight') {
        // decide loser: higher stage tends to win, some randomness
        const order = ['child', 'adult', 'perfect', 'ultimate'];
        const sa = order.indexOf(w.stage) * w.power + rnd() * 1.5, sb = order.indexOf(f.stage) * f.power + rnd() * 1.5;
        const loser = sa >= sb ? f : w, winner = loser === w ? f : w;
        defeat(loser, 40 + rnd() * 30); winner.state = 'wander'; winner.foe = null; winner.target = null; winner.wait = 3;
        onEvent('wildFightEnd', { winner, loser });
      }
    }
    w.pos.y = getGroundHeight(w.pos.x, w.pos.z);
    // face movement direction on screen
    if (Math.abs(dx) + Math.abs(dz) > 0.01) w.faceRight = (dx * camRight.x + dz * camRight.z) > 0;
    faceSprite(s, w.faceRight);
    const bob = moving ? Math.abs(Math.sin(w.t * 9)) * 0.18 : Math.sin(w.t * 2) * 0.03;
    const fx = w.state === 'fight' ? w.jx || 0 : 0, fy = w.state === 'fight' ? w.jy || 0 : 0;
    s.position.set(w.pos.x + fx, w.pos.y + bob + fy, w.pos.z);
    w.shadow.position.set(w.pos.x, w.pos.y + 0.05, w.pos.z);
  }
}
