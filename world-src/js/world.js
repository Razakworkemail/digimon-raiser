import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getHeight, addGroundSurface, distToRoad } from './terrain.js';
import { CASTLE, VILLAGES, BRIDGE, ROADS, PASTURES, WATER_LEVEL } from './config.js';
import { addCollider, addWallCollider } from './colliders.js';
import { mat, glowMat, addGlow } from './materials.js';
import { mulberry32 } from './noise.js';

const rnd = mulberry32(777);
export const pointLights = [];
export const dynamicProps = []; // things with update(dt, t)
let S; // static group (merged at the end for speed)

// ---- tiny geometry helpers ----
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
const cone = (r, h, s = 8) => new THREE.ConeGeometry(r, h, s);
function add(geo, m, x, y, z, parent = S, ry = 0) {
  const me = new THREE.Mesh(geo, m);
  me.position.set(x, y, z); me.rotation.y = ry;
  me.castShadow = true; me.receiveShadow = true;
  parent.add(me); return me;
}
function prism(w, h, d) { // triangular roof, ridge along z
  const s = new THREE.Shape(); s.moveTo(-w / 2, 0); s.lineTo(w / 2, 0); s.lineTo(0, h); s.lineTo(-w / 2, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  g.translate(0, 0, -d / 2); return g;
}

// ---- materials ----
const STONE = mat(0x9c9a92), STONE2 = mat(0x85827a), DARK = mat(0x3b3631), ROOF_RED = mat(0x9a3a2c), ROOF_BLUE = mat(0x3c5a8a),
  WOOD = mat(0x6b4a2b), WOOD2 = mat(0x8a6238), THATCH = mat(0xc9a55a), THATCH2 = mat(0xb08d48), WHITE = mat(0xeee3c8),
  CREAM = mat(0xe6d3a8), SAIL = mat(0xf1ead8, { side: THREE.DoubleSide }), FLAG = mat(0xb0262a, { side: THREE.DoubleSide }), HAY = mat(0xd8b45a);
const LANTERN = glowMat(0xffe0a0, 0xffa040), WINDOW = glowMat(0x403a30, 0xffb050), FLAME = glowMat(0xffa030, 0xff7a10);

function light(x, y, z) {
  const l = new THREE.PointLight(0xffa850, 0, 45, 2);
  l.position.set(x, y, z); pointLights.push(l); return l;
}
function lantern(x, z, h = 3.2) {
  const y = getHeight(x, z);
  add(cyl(0.1, 0.14, h + 1, 5), WOOD, x, y + h / 2 - 0.5, z);
  add(box(0.45, 0.55, 0.45), LANTERN, x, y + h + 0.25, z);
  add(cone(0.4, 0.35, 4), DARK, x, y + h + 0.7, z);
  addGlow(S.parent, x, y + h + 0.25, z, 4);
}
function torch(parent, x, y, z) {
  add(cyl(0.08, 0.1, 0.9, 5), WOOD, x, y, z, parent);
  add(cone(0.18, 0.45, 5), FLAME, x, y + 0.65, z, parent);
  addGlow(S.parent, x, y + 0.7, z, 3.5);
}
function flag(x, y, z, col = FLAG) {
  add(cyl(0.08, 0.08, 4, 5), WOOD, x, y + 2, z);
  const g = new THREE.PlaneGeometry(2.6, 1.5, 6, 1); g.translate(1.3, 0, 0);
  const f = new THREE.Mesh(g, col); f.position.set(x, y + 3.2, z); f.castShadow = true;
  S.parent.add(f);
  const base = g.attributes.position.array.slice();
  dynamicProps.push({ update: (dt, t) => {
    const a = g.attributes.position.array;
    for (let i = 0; i < a.length; i += 3) a[i + 2] = base[i + 2] + Math.sin(t * 4 + base[i] * 1.8) * 0.18 * base[i] / 2.6;
    g.attributes.position.needsUpdate = true;
  } });
}

// ================= CASTLE =================
function buildCastle() {
  const { x: cx, z: cz, height: by, half: H } = CASTLE;
  const wallH = 11, th = 3, gate = 6;
  const wallY = by + (wallH - 5) / 2, wallTot = wallH + 5;
  // curtain walls
  add(box(2 * H, wallTot, th), STONE, cx, wallY, cz - H);
  add(box(th, wallTot, 2 * H), STONE, cx - H, wallY, cz);
  add(box(th, wallTot, 2 * H), STONE, cx + H, wallY, cz);
  const segL = H - gate;
  add(box(segL, wallTot, th), STONE, cx - gate - segL / 2, wallY, cz + H);
  add(box(segL, wallTot, th), STONE, cx + gate + segL / 2, wallY, cz + H);
  add(box(gate * 2 + 1, 4, th + 1), STONE2, cx, by + wallH - 2, cz + H); // lintel over gate
  add(box(gate * 2 - 1, 0.4, 0.3), DARK, cx, by + 7.2, cz + H + 1.6); // portcullis bar (raised)
  // walkway crenellations
  const merlon = box(1.3, 1.5, th);
  for (let i = -H + 1.5; i <= H - 1.5; i += 2.6) {
    add(merlon, STONE2, cx + i, by + wallH + 0.75, cz - H);
    if (Math.abs(i) > gate + 0.5) add(merlon, STONE2, cx + i, by + wallH + 0.75, cz + H);
    add(merlon, STONE2, cx - H, by + wallH + 0.75, cz + i, S, Math.PI / 2);
    add(merlon, STONE2, cx + H, by + wallH + 0.75, cz + i, S, Math.PI / 2);
  }
  addWallCollider(cx - H, cz - H, cx + H, cz - H, th);
  addWallCollider(cx - H, cz - H, cx - H, cz + H, th);
  addWallCollider(cx + H, cz - H, cx + H, cz + H, th);
  addWallCollider(cx - H, cz + H, cx - gate - 0.5, cz + H, th);
  addWallCollider(cx + gate + 0.5, cz + H, cx + H, cz + H, th);
  // corner towers
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const tx = cx + sx * H, tz = cz + sz * H, th2 = wallH + 11;
    add(cyl(5.2, 5.8, th2 + 5, 12), STONE, tx, by + th2 / 2 - 2.5, tz);
    add(cyl(6.1, 6.1, 1.6, 12), STONE2, tx, by + th2, tz);
    add(cone(6.6, 8, 12), sz < 0 ? ROOF_BLUE : ROOF_RED, tx, by + th2 + 4.8, tz);
    flag(tx, by + th2 + 8.5, tz);
    addCollider(tx, tz, 6);
    // arrow slits
    for (let a = 0; a < 4; a++) { const ang = a * Math.PI / 2 + Math.PI / 4; add(box(0.4, 1.6, 0.4), DARK, tx + Math.sin(ang) * 5.3, by + th2 * 0.6, tz + Math.cos(ang) * 5.3); }
  }
  // gatehouse towers
  for (const sx of [-1, 1]) {
    const tx = cx + sx * (gate + 2.5), tz = cz + H + 1;
    add(cyl(3.6, 4, wallH + 11, 10), STONE, tx, by + (wallH + 11) / 2 - 2.5, tz);
    add(cone(4.4, 5, 10), ROOF_RED, tx, by + wallH + 11, tz);
    addCollider(tx, tz, 4);
    torch(S, tx - sx * 2.2, by + 4.5, tz + 3.6);
  }
  light(cx, by + 5, cz + H + 6);
  // keep
  const kx = cx, kz = cz - 8;
  add(box(20, 24, 18), STONE, kx, by + 10, kz);
  add(box(4, 6, 0.6), WOOD, kx, by + 3, kz + 9.1);
  for (let i = -9; i <= 9; i += 2.5) {
    add(box(1.2, 1.4, 1.2), STONE2, kx + i, by + 22.7, kz - 9);
    add(box(1.2, 1.4, 1.2), STONE2, kx + i, by + 22.7, kz + 9);
  }
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    add(cyl(2.3, 2.5, 28, 8), STONE2, kx + sx * 10, by + 12, kz + sz * 9);
    add(cone(3, 5, 8), ROOF_BLUE, kx + sx * 10, by + 28.5, kz + sz * 9);
  }
  add(cyl(4.2, 4.6, 14, 10), STONE, kx, by + 28, kz);
  add(cone(5.4, 11, 10), ROOF_RED, kx, by + 40.5, kz);
  flag(kx, by + 46, kz);
  for (let w = 0; w < 6; w++) add(box(0.9, 1.8, 0.3), WINDOW, kx - 6 + w * 2.4, by + 15, kz + 9.05);
  addCollider(kx - 5, kz, 9); addCollider(kx + 5, kz, 9);
  torch(S, kx - 3, by + 4, kz + 9.6); torch(S, kx + 3, by + 4, kz + 9.6);
  light(kx, by + 5, kz + 13);
  // courtyard bits: well + hay + stable roof
  add(cyl(1.6, 1.6, 1.2, 10), STONE2, cx + 18, by + 0.4, cz + 16);
  add(box(10, 0.5, 6), WOOD2, cx - 22, by + 4, cz + 20);
  for (const [px, pz] of [[-26.5, 17.5], [-17.5, 17.5], [-26.5, 22.5], [-17.5, 22.5]]) add(box(0.4, 4, 0.4), WOOD, cx + px, by + 2, cz + pz);
  add(cyl(0.8, 0.8, 1.6, 8), HAY, cx - 22, by + 0.8, cz + 20).rotation.z = Math.PI / 2;
}

// ================= VILLAGES =================
function house(x, z, ry, w, d, h) {
  const g = new THREE.Group();
  g.position.set(x, getHeight(x, z), z); g.rotation.y = ry; S.add(g);
  const wallM = rnd() < 0.5 ? CREAM : WHITE;
  add(box(w, h + 2, d), wallM, 0, h / 2 - 1, 0, g);
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) add(box(0.3, h + 2, 0.3), WOOD, sx * w / 2, h / 2 - 1, sz * d / 2, g);
  add(box(w + 0.1, 0.25, d + 0.1), WOOD, 0, h * 0.55, 0, g);
  add(box(w + 0.1, 0.3, d + 0.1), WOOD, 0, h, 0, g);
  const rh = 2.2 + w * 0.2;
  add(prism(w + 1.2, rh, d + 1.2), rnd() < 0.6 ? THATCH : THATCH2, 0, h + 0.1, 0, g).rotation.y = 0;
  // the prism ridge runs along z; houses face +z so turn the roof to run along x
  g.children[g.children.length - 1].rotation.y = Math.PI / 2;
  g.children[g.children.length - 1].geometry = prism(d + 1.2, rh, w + 1.2);
  add(box(1.3, 2.2, 0.15), WOOD, 0, 1.1, d / 2 + 0.05, g);
  add(box(0.8, 0.8, 0.12), WINDOW, -w / 3.2, h * 0.62, d / 2 + 0.06, g);
  add(box(0.8, 0.8, 0.12), WINDOW, w / 3.2, h * 0.62, d / 2 + 0.06, g);
  add(box(0.9, 3, 0.9), STONE2, w / 4, h + rh * 0.55, -d / 5, g);
  addCollider(x, z, Math.max(w, d) * 0.55);
}
function well(x, z) {
  const y = getHeight(x, z);
  add(cyl(1.7, 1.8, 1.3, 10), STONE2, x, y + 0.5, z);
  add(cyl(1.3, 1.3, 0.1, 10), mat(0x2d5c7c), x, y + 1.0, z);
  add(box(0.25, 2.8, 0.25), WOOD, x - 1.5, y + 1.6, z); add(box(0.25, 2.8, 0.25), WOOD, x + 1.5, y + 1.6, z);
  const r = add(prism(4, 1.4, 2.6), THATCH2, x, y + 3, z); r.rotation.y = Math.PI / 2; r.geometry = prism(2.6, 1.4, 4);
  r.rotation.y = 0;
  addCollider(x, z, 2);
}
function fence(cx, cz, r, gapAngle) {
  const n = Math.round(2 * Math.PI * r / 3.2);
  let prev = null;
  for (let i = 0; i <= n; i++) {
    const a = i / n * Math.PI * 2;
    const gap = Math.abs(Math.atan2(Math.sin(a - gapAngle), Math.cos(a - gapAngle))) < 0.12;
    const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, y = getHeight(x, z);
    if (!gap) { add(box(0.22, 1.6, 0.22), WOOD, x, y + 0.5, z); addCollider(x, z, 0.8); }
    if (prev && !gap && !prev.gap) {
      const mx = (x + prev.x) / 2, mz = (z + prev.z) / 2, len = Math.hypot(x - prev.x, z - prev.z);
      const ang = Math.atan2(x - prev.x, z - prev.z);
      for (const hh of [0.55, 1.05]) add(box(0.1, 0.14, len), WOOD2, mx, (y + prev.y) / 2 + hh, mz, S, ang);
      addCollider(mx, mz, 0.8);
    }
    prev = { x, z, y, gap };
  }
}
function windmill(x, z) {
  const y = getHeight(x, z);
  add(cyl(2.4, 3.4, 13, 8), WHITE, x, y + 5.5, z);
  add(cone(3.6, 4.5, 8), THATCH2, x, y + 14.2, z);
  add(box(1.4, 2.2, 0.2), WOOD, x, y + 1.1, z + 3.15);
  addCollider(x, z, 3.6);
  const hub = new THREE.Group(); hub.position.set(x, y + 11.5, z + 3.4); S.parent.add(hub);
  const arm = new THREE.Mesh(box(0.3, 18, 0.25), WOOD); arm.castShadow = true; hub.add(arm);
  const arm2 = arm.clone(); arm2.rotation.z = Math.PI / 2; hub.add(arm2);
  for (let k = 0; k < 4; k++) {
    const sail = new THREE.Mesh(box(1.8, 6.5, 0.06), SAIL); sail.castShadow = true;
    const a = k * Math.PI / 2; sail.position.set(Math.sin(a) * 5.5 + Math.cos(a) * 1.1, Math.cos(a) * 5.5 - Math.sin(a) * 1.1, 0.12); sail.rotation.z = -a;
    hub.add(sail);
  }
  dynamicProps.push({ update: (dt) => { hub.rotation.z += dt * 0.6; } });
}
function stall(x, z, ry, col) {
  const g = new THREE.Group(); g.position.set(x, getHeight(x, z), z); g.rotation.y = ry; S.add(g);
  add(box(3.2, 1, 1.6), WOOD2, 0, 0.5, 0, g);
  for (const [px, pz] of [[-1.5, -0.7], [1.5, -0.7], [-1.5, 0.7], [1.5, 0.7]]) add(box(0.15, 2.6, 0.15), WOOD, px, 1.3, pz, g);
  const roof = add(box(3.6, 0.15, 2.2), mat(col), 0, 2.6, 0.1, g); roof.rotation.x = 0.2;
  for (let i = 0; i < 4; i++) add(new THREE.IcosahedronGeometry(0.22, 0), mat([0xd04020, 0xe0b030, 0x70a030, 0xa05020][i]), -1.1 + i * 0.7, 1.15, 0.2, g);
  addCollider(x, z, 1.8);
}
function buildVillage(v) {
  well(v.x, v.z);
  light(v.x, getHeight(v.x, v.z) + 6, v.z);
  let placed = 0, tries = 0;
  while (placed < v.houses && tries < 400) {
    tries++;
    const a = rnd() * Math.PI * 2, r = 16 + rnd() * (v.r - 22);
    const x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
    if (distToRoad(x, z) < 8) continue;
    if (S.userData.houses.some(h => Math.hypot(h[0] - x, h[1] - z) < 13)) continue;
    const w = 6 + rnd() * 3, d = 5 + rnd() * 2, h = 3.3 + rnd() * 0.8;
    house(x, z, Math.atan2(v.x - x, v.z - z), w, d, h);
    S.userData.houses.push([x, z]); placed++;
  }
  // stalls, lanterns and hay around the square
  stall(v.x + 8, v.z + 3, -Math.PI / 2, 0xb03030); stall(v.x - 7, v.z - 5, Math.PI / 3, 0x3060a0);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; lantern(v.x + Math.cos(a) * 11, v.z + Math.sin(a) * 11); }
  for (let i = 0; i < 5; i++) {
    const a = rnd() * 6.28, r = v.r * 0.8 + rnd() * 10, x = v.x + Math.cos(a) * r, z = v.z + Math.sin(a) * r;
    if (distToRoad(x, z) < 5 || getHeight(x, z) < 2) continue;
    const hb = add(cyl(0.9, 0.9, 1.4, 8), HAY, x, getHeight(x, z) + 0.8, z); hb.rotation.z = Math.PI / 2; hb.rotation.y = rnd() * 3;
  }
  if (v.windmill) windmill(v.x + 44, v.z + 34);
}

// ================= BRIDGE =================
function buildBridge() {
  const { x1, z1, x2, z2, width } = BRIDGE;
  const hA = getHeight(x1, z1), hB = getHeight(x2, z2);
  const len = Math.hypot(x2 - x1, z2 - z1), ang = Math.atan2(x2 - x1, z2 - z1);
  const deck = (t) => hA + (hB - hA) * t + Math.sin(Math.PI * t) * 1.6 + 0.3;
  const n = Math.ceil(len / 1.0);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x1 + (x2 - x1) * t, z = z1 + (z2 - z1) * t;
    const p = add(box(width, 0.25, 0.9), i % 2 ? WOOD : WOOD2, x, deck(t) - 0.12, z, S, ang);
    if (i % 4 === 0) {
      for (const s of [-1, 1]) {
        const ox = Math.cos(ang) * s * width / 2, oz = -Math.sin(ang) * s * width / 2;
        add(box(0.25, 1.2, 0.25), WOOD, x + ox, deck(t) + 0.5, z + oz);
      }
      if (i > 2 && i < n - 3) add(box(0.6, 8, 0.6), WOOD, x, deck(t) - 4.3, z);
    }
  }
  for (const s of [-1, 1]) {
    const ox = Math.cos(ang) * s * width / 2, oz = -Math.sin(ang) * s * width / 2;
    for (let i = 0; i < 8; i++) {
      const ta = i / 8, tb = (i + 1) / 8;
      const xa = x1 + (x2 - x1) * ta + ox, za = z1 + (z2 - z1) * ta + oz, xb = x1 + (x2 - x1) * tb + ox, zb = z1 + (z2 - z1) * tb + oz;
      const ya = deck(ta) + 1.05, yb = deck(tb) + 1.05;
      const seg = len / 8;
      const r = add(box(0.15, 0.15, Math.hypot(seg, yb - ya)), WOOD2, (xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, S, ang);
      r.rotation.order = 'YXZ'; r.rotation.x = -Math.atan2(yb - ya, seg);
    }
    addWallCollider(x1 + ox, z1 + oz, x2 + ox, z2 + oz, 0.5);
  }
  addGroundSurface((x, z) => {
    const dx = x2 - x1, dz = z2 - z1;
    const t = ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz);
    if (t < 0 || t > 1) return null;
    const px = x1 + dx * t - x, pz = z1 + dz * t - z;
    if (Math.hypot(px, pz) > width / 2 + 0.3) return null;
    return deck(t);
  });
  const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
  light(mx, deck(0.5) + 4, mz);
  lantern(x1 - 2, z1 + 4); lantern(x2 + 2, z2 - 4);
}

// lanterns along roads
function roadLanterns() {
  for (const road of ROADS) {
    let acc = 20;
    for (let i = 0; i < road.length - 1; i++) {
      const [ax, az] = road[i], [bx, bz] = road[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      while (acc < L) {
        const t = acc / L, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        const nx = -(bz - az) / L * 3.8, nz = (bx - ax) / L * 3.8;
        const lx = x + nx, lz = z + nz;
        const nearV = VILLAGES.some(v => Math.hypot(v.x - lx, v.z - lz) < v.r) || Math.hypot(lx - CASTLE.x, lz - CASTLE.z) < CASTLE.half + 8;
        const onBridge = Math.abs(lz - BRIDGE.z1) < 6 && lx > BRIDGE.x1 - 4 && lx < BRIDGE.x2 + 4;
        if (!nearV && !onBridge && getHeight(lx, lz) > WATER_LEVEL + 1.5) lantern(lx, lz);
        acc += 48;
      }
      acc -= L;
    }
  }
}

// Merge all static meshes that share a material into one mesh (hundreds of draw calls become ~20)
function bakeStatic(group, scene) {
  group.updateMatrixWorld(true);
  const byMat = new Map();
  group.traverse(o => {
    if (!o.isMesh) return;
    let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.applyMatrix4(o.matrixWorld);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
  });
  for (const [m, list] of byMat) {
    const merged = mergeGeometries(list, false);
    const mesh = new THREE.Mesh(merged, m);
    mesh.castShadow = true; mesh.receiveShadow = true;
    scene.add(mesh);
    list.forEach(g => g.dispose());
  }
  scene.remove(group);
}

export function buildWorld(scene) {
  S = new THREE.Group(); S.userData.houses = [];
  scene.add(S);
  buildCastle();
  VILLAGES.forEach(buildVillage);
  for (const p of PASTURES) { const v = VILLAGES.reduce((a, b) => Math.hypot(a.x - p.x, a.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? a : b); fence(p.x, p.z, p.r, Math.atan2(v.z - p.z, v.x - p.x)); }
  buildBridge();
  roadLanterns();
  pointLights.forEach(l => scene.add(l));
  bakeStatic(S, scene);
  return { houses: S.userData.houses };
}
