// Terminal ambience: detailed ground textures, data pools, holographic panels, landmarks,
// weather (data rain / glitch storms) and drifting ambient life. All procedural, no external assets.
import * as THREE from 'three';
import { getTerminalGround, softDotTexture } from './terminals.js';

function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------- ground textures ----------
function circuitTexture(base, line, accent, seed = 7) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const rnd = mulberry(seed);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  // panel seams
  g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3;
  for (let i = 0; i <= S; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  g.strokeStyle = line; g.lineWidth = 2; g.lineCap = 'round';
  for (let i = 0; i < 46; i++) {
    let x = Math.floor(rnd() * 16) * 32, y = Math.floor(rnd() * 16) * 32;
    g.beginPath(); g.moveTo(x, y);
    const steps = 2 + Math.floor(rnd() * 4);
    for (let s = 0; s < steps; s++) {
      if (rnd() < 0.5) x += (rnd() < 0.5 ? -1 : 1) * 32 * (1 + Math.floor(rnd() * 2));
      else y += (rnd() < 0.5 ? -1 : 1) * 32 * (1 + Math.floor(rnd() * 2));
      g.lineTo(x, y);
    }
    g.stroke();
    g.fillStyle = rnd() < 0.3 ? accent : line;
    g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.fill();
  }
  // chips / pads
  for (let i = 0; i < 10; i++) {
    const x = Math.floor(rnd() * 8) * 64 + 12, y = Math.floor(rnd() * 8) * 64 + 12;
    g.strokeStyle = accent; g.lineWidth = 2; g.strokeRect(x, y, 36, 24);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x, y, 36, 24);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function marbleTexture(base, vein, accent) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'); const rnd = mulberry(11);
  g.fillStyle = base; g.fillRect(0, 0, S, S);
  g.strokeStyle = 'rgba(120,100,60,0.35)'; g.lineWidth = 3;
  for (let i = 0; i <= S; i += 128) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
  g.strokeStyle = vein; g.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) {
    let x = rnd() * S, y = rnd() * S; g.beginPath(); g.moveTo(x, y);
    for (let s = 0; s < 6; s++) { x += (rnd() - 0.5) * 60; y += (rnd() - 0.5) * 60; g.lineTo(x, y); }
    g.stroke();
  }
  g.strokeStyle = accent; g.lineWidth = 2;
  for (let i = 0; i < 6; i++) { const x = rnd() * S, y = rnd() * S; g.strokeRect(x, y, 40, 40); }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function applyGroundTexture(root, tex, repeat) {
  const floor = root.children.find((o) => o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry');
  if (!floor) return;
  tex.repeat.set(repeat, repeat);
  floor.material.map = tex;
  floor.material.emissiveMap = tex;
  floor.material.emissive = new THREE.Color(0x2a3a55);
  floor.material.emissiveIntensity = 0.55;
  floor.material.color = new THREE.Color(0xffffff);
  floor.material.needsUpdate = true;
  // fade the plain grid helper so the circuit pattern reads
  const grid = root.children.find((o) => o.isLineSegments || o.type === 'GridHelper');
  if (grid) { grid.material.opacity = 0.08; }
}

// ---------- props ----------
function dataPool(x, y, z, r, color) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.32, depthWrite: false }));
  disc.rotation.x = -Math.PI / 2; disc.position.y = 0.06; g.add(disc);
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.92, r, 48), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.08; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.RingGeometry(r * 0.45, r * 0.5, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, side: THREE.DoubleSide }));
  ring2.rotation.x = -Math.PI / 2; ring2.position.y = 0.08; g.add(ring2);
  g.userData = { ring, ring2, disc };
  return g;
}

function holoTexture(color, seed) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 160;
  const g = c.getContext('2d'); const rnd = mulberry(seed);
  g.fillStyle = '#071a33'; g.fillRect(0, 0, 256, 160);
  g.strokeStyle = color; g.lineWidth = 3; g.strokeRect(3, 3, 250, 154);
  g.fillStyle = color; g.fillRect(12, 12, 90, 8);
  for (let i = 0; i < 7; i++) { g.globalAlpha = 0.35 + rnd() * 0.6; g.fillRect(12, 32 + i * 16, 40 + rnd() * 180, 5); }
  g.globalAlpha = 1;
  // mini bar chart
  for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? '#f59e0b' : color; g.fillRect(170 + i * 12, 140 - rnd() * 50, 8, 60); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function holoPanel(x, y, z, ry, color, seed, scale = 1) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(3.2 * scale, 2.0 * scale), new THREE.MeshBasicMaterial({ map: holoTexture(color, seed), transparent: true, opacity: 0.95, side: THREE.DoubleSide }));
  m.position.set(x, y, z); m.rotation.y = ry;
  m.userData = { baseY: y, phase: seed };
  return m;
}

function dataConduit(x1, z1, x2, z2, color) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.35, len), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
  m.rotation.x = -Math.PI / 2;
  const grp = new THREE.Group();
  grp.add(m);
  grp.position.set((x1 + x2) / 2, 0.07, (z1 + z2) / 2);
  grp.rotation.y = Math.atan2(x2 - x1, z2 - z1);
  return grp;
}

function crystal(x, y, z, h, color, tilt = 0) {
  const m = new THREE.Mesh(new THREE.OctahedronGeometry(h * 0.32, 0), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, transparent: true, opacity: 0.88, roughness: 0.2 }));
  m.scale.y = 2.2; m.position.set(x, y + h * 0.6, z); m.rotation.z = tilt;
  return m;
}

function lantern(x, y, z, color) {
  const g = new THREE.Group(); g.position.set(x, y, z);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x3b2a1a }));
  post.position.y = 1.1; g.add(post);
  const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.7, 0.55), new THREE.MeshBasicMaterial({ color }));
  lamp.position.y = 2.45; g.add(lamp);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.35, 4), new THREE.MeshStandardMaterial({ color: 0x1f2937 }));
  roof.position.y = 2.95; roof.rotation.y = Math.PI / 4; g.add(roof);
  return g;
}

function floatingRock(x, y, z, s, color) {
  const m = new THREE.Mesh(new THREE.DodecahedronGeometry(s, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.9, flatShading: true }));
  m.position.set(x, y, z); m.userData = { baseY: y, phase: x + z };
  return m;
}

function weatherField(kind, count, spread, color, size) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = Math.random() * 40; pos[i * 3 + 2] = (Math.random() - 0.5) * spread; }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color, size: size * 0.7, map: softDotTexture(), transparent: true, opacity: kind === 'glitch' ? 0.0 : 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData = { kind, spread };
  return pts;
}

// drifting ambient life: small glowing "bit" creatures circling
function bitSwarm(count, radius, color, y) {
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color, size: 0.35, map: softDotTexture(), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
  pts.frustumCulled = false;
  pts.userData = { count, radius, y, bits: true };
  return pts;
}

export function decorateTerminals(netTerminals, { isMobile = false } = {}) {
  const low = isMobile;
  const anim = { pools: [], holos: [], rocks: [], weather: [], swarms: [], glitchTimer: 6 };

  // HUB
  {
    const t = netTerminals.hub, root = t.root;
    applyGroundTexture(root, circuitTexture('#0a1426', '#1d6fa8', '#f59e0b', 3), 24);
    for (const [x, z, r] of [[-18, -22, 5], [20, -20, 5], [-22, 20, 4.5], [22, 22, 4.5], [0, 8, 7]]) {
      const p = dataPool(x, 0, z, r, x === 0 ? 0x38bdf8 : 0x22d3ee); root.add(p); anim.pools.push(p);
    }
    for (const gt of t.gates) {
      // offset sideways so the path to the Dark Area gate doesn't run straight under the spawn point
      const dx = gt.position.x - 0, dz = gt.position.z + 10, L = Math.hypot(dx, dz) || 1;
      const ox = (-dz / L) * 3.2, oz = (dx / L) * 3.2;
      root.add(dataConduit(ox, -10 + oz, gt.position.x + ox, gt.position.z + oz, 0x38bdf8));
    }
    const holoSpots = [[-8, 5.2, -20, 0.3], [8, 6.4, -20, -0.3], [-16, 4.6, 0, 1.2], [17, 5.6, 12, -1.0], [-6, 7.5, 16, 0.1], [6, 3.8, -30, 0]];
    holoSpots.forEach(([x, y, z, ry], i) => { const h = holoPanel(x, y, z, ry, i % 2 ? '#f59e0b' : '#38bdf8', 20 + i); root.add(h); anim.holos.push(h); });
    // landmark: Kernel Spire ring of light pillars
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const pil = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 9, 8), new THREE.MeshBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.35 }));
      pil.position.set(Math.cos(a) * 13, 4.5, -10 + Math.sin(a) * 13); root.add(pil);
    }
    const w = weatherField('data', low ? 104 : 245, 170, 0x7dd3fc, 0.28); root.add(w); anim.weather.push(w);
    const s = bitSwarm(low ? 18 : 40, 26, 0xfde68a, 3.2); root.add(s); anim.swarms.push(s);
    t.weather = w;
  }
  // ILIAD
  {
    const t = netTerminals.iliad, root = t.root;
    const gFn = (x, z) => getTerminalGround('iliad', x, z);
    applyGroundTexture(root, marbleTexture('#dbe7fb', 'rgba(150,130,90,0.35)', 'rgba(217,160,40,0.55)'), 18);
    for (const [x, z] of [[-26, 10], [26, 10], [0, 14]]) { const p = dataPool(x, gFn(x, z), z, 5, 0xfbbf24); root.add(p); anim.pools.push(p); }
    // landmark: floating sky ruins
    for (let i = 0; i < (low ? 5 : 9); i++) {
      const a = i * 0.9, r = 55 + (i % 3) * 12;
      const rock = floatingRock(Math.cos(a) * r, 16 + (i % 4) * 4, Math.sin(a) * r, 3 + (i % 3), 0xe8e2cf);
      root.add(rock); anim.rocks.push(rock);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 5, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
      col.position.set(rock.position.x, rock.position.y + 3.2, rock.position.z); root.add(col);
    }
    // golden data obelisks
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; const cx = Math.cos(a) * 34, cz = Math.sin(a) * 34 - 6; root.add(crystal(cx * 1.6, gFn(cx * 1.6, cz * 1.6), cz * 1.6, 0.9, 0xf59e0b)); }
    [[-12, 6, -18, 0.4], [12, 6, -18, -0.4]].forEach(([x, y, z, ry], i) => { const h = holoPanel(x, y + gFn(x, z), z, ry, '#f59e0b', 40 + i, 1.2); root.add(h); anim.holos.push(h); });
    const w = weatherField('motes', low ? 80 : 182, 200, 0xfde68a, 0.32); root.add(w); anim.weather.push(w);
    const s = bitSwarm(low ? 16 : 36, 34, 0xffffff, 4.5); root.add(s); anim.swarms.push(s);
    t.weather = w;
  }
  // SHAMBALA
  {
    const t = netTerminals.shambala, root = t.root;
    const gFn = (x, z) => getTerminalGround('shambala', x, z);
    applyGroundTexture(root, circuitTexture('#0d2a2e', '#1f8a86', '#fbbf24', 9), 20);
    for (const [x, z] of [[-20, 16], [20, 16], [-14, -22], [14, -22]]) root.add(lantern(x, gFn(x, z), z, 0xfcd34d));
    for (const [x, z] of [[-30, 0], [30, 0]]) { const p = dataPool(x, gFn(x, z), z, 5.5, 0x2dd4bf); root.add(p); anim.pools.push(p); }
    // landmark: jade crystal garden
    for (let i = 0; i < 12; i++) {
      const a = i * 1.7, r = 18 + (i % 4) * 6;
      const x = Math.cos(a) * r + 34 * (i % 2 ? 1 : -1) * 0.6, z = Math.sin(a) * r - 30;
      root.add(crystal(x, gFn(x, z), z, 1.6 + (i % 3) * 0.9, 0x34d399, (i % 2 ? 1 : -1) * 0.18));
    }
    const w = weatherField('mist', low ? 88 : 196, 200, 0xccfbf1, 0.3); root.add(w); anim.weather.push(w);
    const s = bitSwarm(low ? 14 : 30, 30, 0x99f6e4, 3.6); root.add(s); anim.swarms.push(s);
    t.weather = w;
  }
  // DARK AREA
  {
    const t = netTerminals.darkarea, root = t.root;
    const gFn = (x, z) => getTerminalGround('darkarea', x, z);
    applyGroundTexture(root, circuitTexture('#160a14', '#7f1d3a', '#f97316', 5), 20);
    for (let i = 0; i < 10; i++) {
      const x = -60 + i * 6.5, z = -40 + (i % 3) * 9;
      root.add(crystal(x, gFn(x, z), z, 2 + (i % 4), i % 2 ? 0xef4444 : 0xa855f7, (i % 2 ? 1 : -1) * 0.3));
    }
    const p = dataPool(-30, gFn(-30, 10), 10, 6, 0xef4444); root.add(p); anim.pools.push(p);
    const w = weatherField('glitch', low ? 96 : 224, 200, 0xfb7185, 0.34); root.add(w); anim.weather.push(w);
    const s = bitSwarm(low ? 12 : 26, 30, 0xfda4af, 3.0); root.add(s); anim.swarms.push(s);
    t.weather = w;
  }

  function update(dt, elapsed, activeId, playerPos) {
    for (const p of anim.pools) {
      if (!p.parent || !p.parent.visible) continue;
      const k = 1 + Math.sin(elapsed * 1.6 + p.position.x) * 0.04;
      p.userData.ring.scale.set(k, k, 1);
      p.userData.ring2.rotation.z += dt * 0.6;
      p.userData.disc.material.opacity = 0.26 + Math.sin(elapsed * 2.2) * 0.08;
    }
    for (const h of anim.holos) {
      if (!h.parent || !h.parent.visible) continue;
      h.position.y = h.userData.baseY + Math.sin(elapsed * 0.9 + h.userData.phase) * 0.25;
      h.material.opacity = 0.72 + Math.sin(elapsed * 7 + h.userData.phase) * 0.08;
    }
    for (const r of anim.rocks) { if (r.parent && r.parent.visible) r.position.y = r.userData.baseY + Math.sin(elapsed * 0.5 + r.userData.phase) * 0.8; }
    for (const w of anim.weather) {
      if (!w.parent || !w.parent.visible) continue;
      const a = w.geometry.attributes.position;
      const kind = w.userData.kind;
      if (kind === 'glitch') {
        anim.glitchTimer -= dt;
        if (anim.glitchTimer <= 0) { anim.glitchTimer = 5 + Math.random() * 9; w.userData.burst = 1.6; }
        w.userData.burst = Math.max(0, (w.userData.burst || 0) - dt);
        w.material.opacity = w.userData.burst > 0 ? 0.85 : 0.12;
      }
      const fall = kind === 'mist' ? 0.6 : kind === 'motes' ? -0.5 : kind === 'glitch' ? 0 : 7.5;
      for (let i = 0; i < a.count; i++) {
        let y = a.getY(i) - fall * dt;
        if (y < 0) y = 40; if (y > 40) y = 0;
        a.setY(i, y);
        if (kind === 'glitch') { let x = a.getX(i) + dt * 38; if (x > 100) x = -100; a.setX(i, x); }
        else if (kind === 'mist' || kind === 'motes') a.setX(i, a.getX(i) + Math.sin(elapsed + i) * dt * 0.6);
      }
      a.needsUpdate = true;
      if (playerPos) w.position.set(playerPos.x, 0, playerPos.z);
    }
    for (const s of anim.swarms) {
      if (!s.parent || !s.parent.visible) continue;
      const a = s.geometry.attributes.position;
      for (let i = 0; i < s.userData.count; i++) {
        const ang = elapsed * (0.25 + (i % 5) * 0.05) + i * 1.3;
        const r = s.userData.radius * (0.5 + ((i * 37) % 10) / 18);
        a.setXYZ(i, Math.cos(ang) * r, s.userData.y + Math.sin(elapsed * 1.3 + i) * 1.2 + (i % 4), Math.sin(ang) * r - 6);
      }
      a.needsUpdate = true;
    }
  }

  return { update };
}
