// Multi-Terminal Digital World builder:
// 5 distinct terminals sharing the same origin/save:
//   1. hub      - Kernel Nexus (Central Network Server, Host: King Drasil_7D6, Lore Archive, 4 Terminal Gates)
//   2. kingdom  - Royal Kingdom (Yggdrasil Server, existing medieval terrain + Yggdrasil + Royal Knights)
//   3. iliad    - Digital World: Iliad (Homeros Server, golden-azure acropolis & sky ruins)
//   4. shambala - Digital World: Shambala (Kunlun Server, jade cyber-peaks & pagoda server towers)
//   5. darkarea - Dark Area & Primary Village (Corrupted virus sector + Digi-Egg Rebirth Sanctuary)

import * as THREE from 'three';
import { getGroundHeight as getKingdomGround } from './terrain.js';
import { textSprite } from './digi/billboards.js';
import { HOSTS } from './digi/lore.js';

export const TERMINAL_META = {
  hub: {
    id: 'hub',
    name: 'Kernel Nexus',
    subtitle: 'Central Network Hub — King Drasil_7D6',
    hostId: 'king_drasil',
    danger: 0.6,
    dataMult: 1.0,
    color: '#38bdf8',
    skyTop: 0x06101f,
    skyHorizon: 0x0f2a4a,
    fogColor: 0x0b1d35,
    fogFar: 260,
    ambient: 0x67b7f7,
    sun: 0xbae6fd,
    spawn: { x: 0, z: 26, yaw: 0 },
    half: 88,
    fields: ['Virus Busters', 'Nature Spirits', 'Wind Guardians'],
    stages: ['baby1', 'baby2', 'child'],
  },
  kingdom: {
    id: 'kingdom',
    name: 'Royal Kingdom',
    subtitle: 'Yggdrasil Server — Medieval Training Grounds',
    hostId: 'yggdrasil',
    danger: 1.0,
    dataMult: 1.1,
    color: '#f59e0b',
    spawn: { x: -14, z: 18, yaw: 0.3 },
    half: 360,
    fields: ['Virus Busters', "Dragon's Roar", 'Nature Spirits'],
    stages: ['child', 'adult', 'perfect', 'ultimate'],
  },
  iliad: {
    id: 'iliad',
    name: 'Digital World: Iliad',
    subtitle: 'Homeros Server — Sunlit Data Acropolis',
    hostId: 'homeros',
    danger: 1.2,
    dataMult: 1.25,
    color: '#fbbf24',
    skyTop: 0x164e8c,
    skyHorizon: 0x93c5fd,
    fogColor: 0x60a5fa,
    fogFar: 280,
    ambient: 0xfef3c7,
    sun: 0xfde68a,
    spawn: { x: 0, z: 32, yaw: 0 },
    half: 110,
    fields: ['Wind Guardians', 'Deep Savers', 'Nature Spirits'],
    stages: ['child', 'adult', 'perfect', 'ultimate'],
  },
  shambala: {
    id: 'shambala',
    name: 'Digital World: Shambala',
    subtitle: 'Kunlun Server — Misty Cyber-Peaks',
    hostId: 'kunlun',
    danger: 1.38,
    dataMult: 1.4,
    color: '#14b8a6',
    skyTop: 0x072629,
    skyHorizon: 0x155e63,
    fogColor: 0x0f3d42,
    fogFar: 260,
    ambient: 0x99f6e4,
    sun: 0xfcd34d,
    spawn: { x: 0, z: 32, yaw: 0 },
    half: 110,
    fields: ['Metal Empire', "Dragon's Roar", 'Virus Busters'],
    stages: ['adult', 'perfect', 'ultimate', 'superUltimate'],
  },
  darkarea: {
    id: 'darkarea',
    name: 'Dark Area & Primary Village',
    subtitle: 'Corrupted Sector + Digi-Egg Rebirth Sanctuary',
    hostId: null,
    danger: 1.55,
    dataMult: 1.65,
    color: '#f97316',
    skyTop: 0x120612,
    skyHorizon: 0x3b1219,
    fogColor: 0x1f0b14,
    fogFar: 230,
    ambient: 0xfda4af,
    sun: 0xf97316,
    spawn: { x: 18, z: 28, yaw: 0.4 },
    half: 110,
    fields: ['Nightmare Soldiers', 'Metal Empire', "Dragon's Roar"],
    stages: ['adult', 'perfect', 'ultimate', 'superUltimate'],
  },
};

export function getTerminalGround(terminalId, x, z) {
  if (terminalId === 'kingdom') return getKingdomGround(x, z);
  if (terminalId === 'hub') return 0;
  if (terminalId === 'iliad') {
    const r = Math.hypot(x, z);
    if (r < 22) return 0;
    return Math.sin(x * 0.045) * Math.cos(z * 0.045) * 3.2 + Math.max(0, (r - 55) * 0.12);
  }
  if (terminalId === 'shambala') {
    const r = Math.hypot(x, z);
    if (r < 20) return 0;
    const raw = Math.sin(x * 0.055) * 2.4 + Math.cos(z * 0.055) * 2.4 + Math.max(0, (r - 48) * 0.16);
    const terr = Math.round(raw * 1.2) / 1.2; // terraced cyber-peaks
    // keep the spawn bowl and the path to Kunlun flat so the first-person view looks across the land
    const ds = Math.hypot(x - 0, z - 32);
    const wSpawn = 1 - Math.min(1, Math.max(0, (ds - 22) / 18));
    const wPath = (Math.abs(x) < 14 && z < 36 && z > -40) ? 1 - Math.min(1, Math.max(0, (Math.abs(x) - 8) / 6)) : 0;
    const w = Math.max(wSpawn, wPath);
    return terr * (1 - w);
  }
  if (terminalId === 'darkarea') {
    // Primary Village sanctuary on SE (x>10, z>8) is gentle & flat; NW Dark Area is jagged
    if (x > 8 && z > 6) return 0;
    return Math.sin(x * 0.08) * Math.sin(z * 0.08) * 2.2;
  }
  return 0;
}

function makeGate(targetId, label, x, y, z, colorHex) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const col = new THREE.Color(colorHex);
  const torus = new THREE.Mesh(
    new THREE.TorusGeometry(2.7, 0.22, 12, 32),
    new THREE.MeshBasicMaterial({ color: col })
  );
  torus.position.y = 3.2;
  g.add(torus);

  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(2.45, 28),
    new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.24, side: THREE.DoubleSide })
  );
  inner.position.y = 3.2;
  g.add(inner);

  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.6, 0.4, 24),
    new THREE.MeshStandardMaterial({ color: 0x162235, metalness: 0.6, roughness: 0.3 })
  );
  base.position.y = 0.2;
  g.add(base);

  const lbl = textSprite('⟐ ' + label, 0.9, { bold: true, color: '#ffffff', bg: 'rgba(8,16,30,0.86)', border: colorHex });
  lbl.position.y = 6.6;
  g.add(lbl);

  g.userData = { targetId, label, torus, inner };
  return g;
}

let softDot = null;
export function softDotTexture() {
  if (softDot) return softDot;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  softDot = new THREE.CanvasTexture(c);
  return softDot;
}

function makeDataParticles(count, spread, height, colorHex) {
  count = Math.round(count * 0.35);
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (Math.random() - 0.5) * spread;
    pos[i * 3 + 1] = Math.random() * height;
    pos[i * 3 + 2] = (Math.random() - 0.5) * spread;
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({ color: colorHex, size: 0.22, map: softDotTexture(), transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending });
  const pts = new THREE.Points(geo, mat);
  pts.userData = { height, speed: 3.5 + Math.random() * 2 };
  return pts;
}

function makeHostCore(hostDef, x, y, z) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const col = new THREE.Color(hostDef.color);
  const acc = new THREE.Color(hostDef.accent);

  const ped = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 4.2, 1.0, 8),
    new THREE.MeshStandardMaterial({ color: 0x162133, metalness: 0.7, roughness: 0.25 })
  );
  ped.position.y = 0.5;
  g.add(ped);

  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.9, 1),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, wireframe: false, metalness: 0.4, roughness: 0.2 })
  );
  core.position.y = 4.2;
  g.add(core);

  const wire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(2.6, 1),
    new THREE.MeshBasicMaterial({ color: acc, wireframe: true, transparent: true, opacity: 0.55 })
  );
  wire.position.y = 4.2;
  g.add(wire);

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 0.08, 8, 40),
    new THREE.MeshBasicMaterial({ color: col })
  );
  ring.position.y = 4.2;
  ring.rotation.x = Math.PI * 0.42;
  g.add(ring);

  const lbl = textSprite(hostDef.name, 0.95, { bold: true, color: '#ffffff', bg: 'rgba(6,14,28,0.88)', border: hostDef.color });
  lbl.position.y = 7.7;
  g.add(lbl);

  g.userData = { hostId: hostDef.id, core, wire, ring };
  return g;
}

function makeFloorGrid(size, div, floorColor, gridColor, groundFn) {
  const grp = new THREE.Group();
  const geo = new THREE.PlaneGeometry(size, size, 48, 48);
  geo.rotateX(-Math.PI / 2);
  if (groundFn) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, groundFn(p.getX(i), p.getZ(i)));
    geo.computeVertexNormals();
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: floorColor, roughness: 0.82, metalness: 0.25 }));
  mesh.receiveShadow = true;
  grp.add(mesh);
  const grid = new THREE.GridHelper(size, div, gridColor, gridColor);
  grid.position.y = 0.08;
  grid.material.transparent = true;
  grid.material.opacity = 0.28;
  grp.add(grid);
  return grp;
}

function makeServerTower(x, y, z, h, bodyCol, ledCol) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, h, 4.2),
    new THREE.MeshStandardMaterial({ color: bodyCol, metalness: 0.6, roughness: 0.35 })
  );
  body.position.y = h / 2;
  g.add(body);
  for (let i = 1; i <= 4; i++) {
    const band = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.35, 4.4),
      new THREE.MeshBasicMaterial({ color: ledCol })
    );
    band.position.y = (h / 5) * i;
    g.add(band);
  }
  return g;
}

export function buildNetworkTerminals(scene) {
  const terminals = {};

  // --- 1. KERNEL NEXUS (HUB) ---
  {
    const root = new THREE.Group();
    root.add(makeFloorGrid(190, 48, 0x0b1628, 0x38bdf8, null));
    // Server towers in an octagon
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      root.add(makeServerTower(Math.cos(a) * 56, 0, Math.sin(a) * 56, 22 + (i % 3) * 8, 0x102138, i % 2 ? 0x38bdf8 : 0xf59e0b));
    }
    // Wireframe sky dome ring
    const skyRing = new THREE.Mesh(
      new THREE.TorusGeometry(70, 0.4, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.35 })
    );
    skyRing.rotation.x = Math.PI / 2;
    skyRing.position.y = 32;
    root.add(skyRing);

    const host = makeHostCore(HOSTS.king_drasil, 0, 0, -10);
    root.add(host);

    // Lore Archive Kiosk
    const kiosk = new THREE.Group();
    kiosk.position.set(11, 0, 6);
    const kp = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3.2, 0.8), new THREE.MeshStandardMaterial({ color: 0x132a46, emissive: 0x0c4a6e, emissiveIntensity: 0.5 }));
    kp.position.y = 1.6;
    kiosk.add(kp);
    const kl = textSprite('Lore Archive: What Makes a Digimon?', 0.78, { bold: true, color: '#e0f2fe', bg: 'rgba(8,24,44,0.88)', border: '#38bdf8' });
    kl.position.y = 4.2;
    kiosk.add(kl);
    root.add(kiosk);

    const gates = [
      makeGate('kingdom', 'Royal Kingdom (Yggdrasil)', 0, 0, -34, '#f59e0b'),
      makeGate('iliad', 'Iliad (Homeros)', 32, 0, -4, '#fbbf24'),
      makeGate('shambala', 'Shambala (Kunlun)', -32, 0, -4, '#14b8a6'),
      makeGate('darkarea', 'Dark Area & Primary Village', 0, 0, 42, '#f97316'),
    ];
    gates.forEach((gt) => root.add(gt));
    const particles = makeDataParticles(220, 150, 42, 0x38bdf8);
    root.add(particles);

    root.visible = false;
    scene.add(root);
    terminals.hub = { root, gates, host, kiosk, particles };
  }

  // --- 2. DIGITAL WORLD: ILIAD (HOMEROS) ---
  {
    const root = new THREE.Group();
    const gFn = (x, z) => getTerminalGround('iliad', x, z);
    root.add(makeFloorGrid(240, 44, 0xdbeafe, 0xf59e0b, gFn));
    // Sunlit golden marble acropolis pillars
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      const px = Math.cos(a) * 40, pz = Math.sin(a) * 40;
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.3, 14, 12),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4, metalness: 0.15 })
      );
      col.position.set(px, gFn(px, pz) + 7, pz);
      root.add(col);
    }
    const ring = new THREE.Mesh(new THREE.TorusGeometry(42, 0.35, 8, 64), new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.5 }));
    ring.rotation.x = Math.PI / 2; ring.position.y = 22; root.add(ring);

    const host = makeHostCore(HOSTS.homeros, 0, gFn(0, -30), -30);
    root.add(host);
    const gates = [makeGate('hub', 'Return to Kernel Nexus', 0, gFn(0, 44), 44, '#38bdf8')];
    gates.forEach((gt) => root.add(gt));
    const particles = makeDataParticles(180, 180, 38, 0xfbbf24);
    root.add(particles);

    root.visible = false;
    scene.add(root);
    terminals.iliad = { root, gates, host, particles };
  }

  // --- 3. DIGITAL WORLD: SHAMBALA (KUNLUN) ---
  {
    const root = new THREE.Group();
    const gFn = (x, z) => getTerminalGround('shambala', x, z);
    root.add(makeFloorGrid(240, 44, 0x0f2f34, 0x14b8a6, gFn));
    // Jade pagoda server towers
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      const px = Math.cos(a) * 46, pz = Math.sin(a) * 46;
      root.add(makeServerTower(px, gFn(px, pz), pz, 20 + (i % 2) * 8, 0x114247, 0xfbbf24));
    }
    // Digital Torii Gate ahead of Kunlun
    const torii = new THREE.Group();
    torii.position.set(0, gFn(0, -10), -10);
    const tMat = new THREE.MeshStandardMaterial({ color: 0xd97706, emissive: 0x78350f, emissiveIntensity: 0.35 });
    const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 11, 10), tMat); p1.position.set(-4.5, 5.5, 0); torii.add(p1);
    const p2 = p1.clone(); p2.position.x = 4.5; torii.add(p2);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.9, 1.0), tMat); beam.position.y = 10.6; torii.add(beam);
    root.add(torii);

    const host = makeHostCore(HOSTS.kunlun, 0, gFn(0, -34), -34);
    root.add(host);
    const gates = [makeGate('hub', 'Return to Kernel Nexus', 0, gFn(0, 44), 44, '#38bdf8')];
    gates.forEach((gt) => root.add(gt));
    const particles = makeDataParticles(200, 180, 42, 0x2dd4bf);
    root.add(particles);

    root.visible = false;
    scene.add(root);
    terminals.shambala = { root, gates, host, particles };
  }

  // --- 4. DARK AREA & PRIMARY VILLAGE ---
  {
    const root = new THREE.Group();
    const gFn = (x, z) => getTerminalGround('darkarea', x, z);
    root.add(makeFloorGrid(240, 48, 0x190b16, 0xf97316, gFn));
    // Leaning corrupted server spires in NW Dark Area
    for (let i = 0; i < 6; i++) {
      const px = -22 - i * 11, pz = -18 - (i % 3) * 18;
      const t = makeServerTower(px, gFn(px, pz), pz, 18 + (i % 3) * 7, 0x260c1a, 0xf97316);
      t.rotation.z = (i % 2 ? 1 : -1) * 0.14;
      root.add(t);
    }
    // Primary Village (Village of Beginnings) Rebirth Sanctuary on SE (x=24, z=18)
    const pv = new THREE.Group();
    pv.position.set(24, 0, 18);
    const pad = new THREE.Mesh(
      new THREE.CylinderGeometry(11, 12, 0.35, 32),
      new THREE.MeshStandardMaterial({ color: 0xfbd5ea, emissive: 0xf9a8d4, emissiveIntensity: 0.12 })
    );
    pad.position.y = 0.18;
    pv.add(pad);
    // Floating glowing Digi-Eggs
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const egg = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 14, 12),
        new THREE.MeshStandardMaterial({ color: i % 2 ? 0xfef3c7 : 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.35 })
      );
      egg.scale.set(0.85, 1.25, 0.85);
      egg.position.set(Math.cos(a) * 5.2, 1.5 + (i % 2) * 0.4, Math.sin(a) * 5.2);
      pv.add(egg);
    }
    const pvLbl = textSprite('Primary Village — Digi-Egg Rebirth', 0.85, { bold: true, color: '#fef3c7', bg: 'rgba(10,36,36,0.88)', border: '#2dd4bf' });
    pvLbl.position.y = 4.6;
    pv.add(pvLbl);
    root.add(pv);

    const gates = [makeGate('hub', 'Return to Kernel Nexus', 0, gFn(0, 44), 44, '#38bdf8')];
    gates.forEach((gt) => root.add(gt));
    const particles = makeDataParticles(220, 180, 40, 0xf97316);
    root.add(particles);

    root.visible = false;
    scene.add(root);
    terminals.darkarea = { root, gates, host: null, rebirthPad: pv, particles };
  }

  function updateTerminals(dt, elapsed, activeId) {
    const t = terminals[activeId];
    if (!t) return;
    if (t.host) {
      t.host.userData.core.rotation.y += dt * 0.65;
      t.host.userData.wire.rotation.y -= dt * 0.4;
      t.host.userData.wire.rotation.x += dt * 0.25;
      t.host.userData.ring.rotation.z += dt * 0.5;
    }
    for (const gt of t.gates || []) {
      gt.userData.torus.rotation.z += dt * 0.7;
      gt.userData.inner.material.opacity = 0.2 + Math.sin(elapsed * 2.5) * 0.08;
    }
    if (t.particles) {
      const p = t.particles.geometry.attributes.position;
      const h = t.particles.userData.height;
      const spd = t.particles.userData.speed;
      for (let i = 0; i < p.count; i++) {
        let y = p.getY(i) + dt * spd;
        if (y > h) y = 0;
        p.setY(i, y);
      }
      p.needsUpdate = true;
    }
  }

  return { terminals, updateTerminals, makeGate };
}
