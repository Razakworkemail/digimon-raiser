import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getHeight, slopeAt, distToRoad } from './terrain.js';
import { CASTLE, VILLAGES, BRIDGE, PASTURES, HALF } from './config.js';
import { fbm, noise2, mulberry32 } from './noise.js';
import { addCollider } from './colliders.js';

const rnd = mulberry32(4242);
export const windMaterials = [];
export const instanced = []; // {mesh, full} for quality toggling

function windy(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    material.userData.shader = shader;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n' +
      'float wph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;\n' +
      'transformed.x += sin(uTime * 1.7 + wph) * ' + strength.toFixed(3) + ' * max(position.y, 0.0);\n' +
      'transformed.z += cos(uTime * 1.3 + wph) * ' + (strength * 0.6).toFixed(3) + ' * max(position.y, 0.0);');
  };
  windMaterials.push(material);
  return material;
}

function blocked(x, z, margin = 0) {
  if (Math.abs(x) > HALF - 20 || Math.abs(z) > HALF - 20) return true;
  if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < CASTLE.r + 12 + margin) return true;
  for (const v of VILLAGES) if (Math.hypot(x - v.x, z - v.z) < v.r + 4 + margin) return true;
  for (const p of PASTURES) if (Math.hypot(x - p.x, z - p.z) < p.r + 3) return true;
  if (Math.abs(z - BRIDGE.z1) < 10 && x > BRIDGE.x1 - 8 && x < BRIDGE.x2 + 8) return true;
  return false;
}

function makeInstanced(geo, material, list, castShadow, colourFn) {
  const mesh = new THREE.InstancedMesh(geo, material, list.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
  const c = new THREE.Color();
  list.forEach((it, i) => {
    e.set(it.tilt || 0, it.ry, it.tiltZ || 0); q.setFromEuler(e);
    s.set(it.sx || it.s, it.sy || it.s, it.sz || it.s); p.set(it.x, it.y, it.z);
    m.compose(p, q, s); mesh.setMatrixAt(i, m);
    if (colourFn) { colourFn(it, c); mesh.setColorAt(i, c); }
  });
  mesh.castShadow = castShadow; mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  instanced.push({ mesh, full: list.length });
  return mesh;
}

export function buildScatter(scene) {
  // ---------- trees ----------
  const pines = [], oaks = [];
  let tries = 0;
  while ((pines.length < 3600 || oaks.length < 2600) && tries < 120000) {
    tries++;
    const x = (rnd() * 2 - 1) * (HALF - 25), z = (rnd() * 2 - 1) * (HALF - 25);
    const h = getHeight(x, z);
    if (h < 2.5 || h > 92 || blocked(x, z, 6) || distToRoad(x, z) < 7) continue;
    if (slopeAt(x, z) > 0.75) continue;
    const forest = fbm(x * 0.006 + 50, z * 0.006, 3);
    if (forest < 0.08 && rnd() > 0.05) continue;
    const s = 0.7 + rnd() * 0.7;
    const t = { x, y: h - 0.3, z, s, ry: rnd() * 6.28, hue: rnd() };
    if (h > 28 || (forest > 0.25 && rnd() < 0.6)) { if (pines.length < 3600) pines.push(t); else continue; }
    else { if (oaks.length < 2600) oaks.push(t); else continue; }
    addCollider(x, z, 0.6 * s);
  }
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x6a4a2c, flatShading: true, roughness: 1 });
  const leafM = windy(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 0.9 }), 0.025);
  // pine = 3 stacked cones
  const pineLeaf = mergeGeometries([
    new THREE.ConeGeometry(3.2, 5, 7).translate(0, 4.5, 0),
    new THREE.ConeGeometry(2.6, 4.4, 7).translate(0, 7.2, 0),
    new THREE.ConeGeometry(1.8, 3.8, 7).translate(0, 9.8, 0)].map(g => g.toNonIndexed()));
  const trunk = new THREE.CylinderGeometry(0.35, 0.55, 4, 6).translate(0, 2, 0);
  const pineCol = (it, c) => c.setHSL(0.30 + it.hue * 0.06, 0.45, 0.22 + it.hue * 0.08);
  const pineTrunkMesh = makeInstanced(trunk, trunkM, pines, true); pineTrunkMesh.name = 'pineTrunk'; pineTrunkMesh.userData.items = pines; scene.add(pineTrunkMesh);
  const pineLeafMesh = makeInstanced(pineLeaf, leafM, pines, true, pineCol); pineLeafMesh.name = 'pineLeaf'; pineLeafMesh.userData.items = pines; scene.add(pineLeafMesh);
  // oak = lumpy blobs
  const oakLeaf = mergeGeometries([
    new THREE.IcosahedronGeometry(2.8, 0).translate(0, 5.6, 0),
    new THREE.IcosahedronGeometry(2.1, 0).translate(1.6, 4.9, 0.6),
    new THREE.IcosahedronGeometry(2.0, 0).translate(-1.4, 5.2, -0.8),
    new THREE.IcosahedronGeometry(1.8, 0).translate(0.2, 7.3, 0.3)]);
  const oakTrunk = new THREE.CylinderGeometry(0.4, 0.6, 4.4, 6).translate(0, 2.2, 0);
  const oakCol = (it, c) => c.setHSL(0.2 + it.hue * 0.09, 0.5, 0.32 + it.hue * 0.1);
  const oakTrunkMesh = makeInstanced(oakTrunk, trunkM, oaks, true); oakTrunkMesh.name = 'oakTrunk'; oakTrunkMesh.userData.items = oaks; scene.add(oakTrunkMesh);
  const oakLeafMesh = makeInstanced(oakLeaf, leafM, oaks, true, oakCol); oakLeafMesh.name = 'oakLeaf'; oakLeafMesh.userData.items = oaks; scene.add(oakLeafMesh);

  // ---------- rocks ----------
  const rocks = [];
  tries = 0;
  while (rocks.length < 1100 && tries < 30000) {
    tries++;
    const x = (rnd() * 2 - 1) * (HALF - 15), z = (rnd() * 2 - 1) * (HALF - 15);
    const h = getHeight(x, z);
    if (blocked(x, z) || distToRoad(x, z) < 5 || h < 0.5) continue;
    const sl = slopeAt(x, z);
    const mountain = h > 40 || sl > 0.5;
    if (!mountain && rnd() > 0.35) continue;
    const s = mountain ? 1 + rnd() * 3.5 : 0.3 + rnd() * 1.4;
    rocks.push({ x, y: h - s * 0.3, z, s, sx: s * (0.8 + rnd() * 0.6), sy: s * (0.5 + rnd() * 0.5), sz: s * (0.8 + rnd() * 0.6), ry: rnd() * 6.28, tilt: rnd() * 0.4, g: rnd() });
    if (s > 1.2) addCollider(x, z, s * 0.8);
  }
  const rockM = new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true, roughness: 1 });
  const rockMesh = makeInstanced(new THREE.DodecahedronGeometry(1, 0), rockM, rocks, true, (it, c) => c.setHSL(0.09, 0.06, 0.38 + it.g * 0.2)); rockMesh.name = 'rocks'; rockMesh.userData.items = rocks; scene.add(rockMesh);

  // ---------- flowers ----------
  const flowers = [];
  const fcols = [0xe04050, 0xf2d040, 0xf5f5f5, 0x9a60d0, 0x5080e0, 0xf08a30];
  tries = 0;
  while (flowers.length < 6000 && tries < 80000) {
    tries++;
    const r = Math.sqrt(rnd()) * 560, a = rnd() * 6.28;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (noise2(x * 0.02, z * 0.02) < 0.25) continue;
    const h = getHeight(x, z);
    if (h < 2 || h > 50 || blocked(x, z, -8) || distToRoad(x, z) < 4 || slopeAt(x, z) > 0.5) continue;
    flowers.push({ x, y: h, z, s: 0.8 + rnd() * 0.6, ry: rnd() * 6.28, c: fcols[Math.floor(rnd() * fcols.length)] });
  }
  const flowerGeo = mergeGeometries([new THREE.CylinderGeometry(0.03, 0.03, 0.5, 3).translate(0, 0.25, 0).toNonIndexed(), new THREE.OctahedronGeometry(0.16, 0).translate(0, 0.55, 0)]);
  const flowerM = windy(new THREE.MeshStandardMaterial({ color: 0xffffff, flatShading: true }), 0.12);
  const flowerMesh = makeInstanced(flowerGeo, flowerM, flowers, false, (it, c) => c.setHex(it.c)); flowerMesh.name = 'flowers'; flowerMesh.userData.items = flowers; scene.add(flowerMesh);

  // ---------- grass tufts ----------
  const grass = [];
  tries = 0;
  while (grass.length < 32000 && tries < 400000) {
    tries++;
    const r = Math.sqrt(rnd()) * 600, a = rnd() * 6.28;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const h = getHeight(x, z);
    if (h < 2 || h > 60 || distToRoad(x, z) < 3.5 || slopeAt(x, z) > 0.6) continue;
    if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < CASTLE.half + 2) continue;
    grass.push({ x, y: h - 0.05, z, s: 0.7 + rnd() * 0.9, ry: rnd() * 6.28, g: rnd() });
  }
  const blades = [];
  for (let k = 0; k < 3; k++) {
    const g = new THREE.BufferGeometry();
    // both faces written out (front + back) so every blade is lit the same from any side
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.045, 0, 0, 0.045, 0, 0, 0.012, 0.34, 0.03, 0.045, 0, 0, -0.045, 0, 0, 0.012, 0.34, 0.03], 3));
    g.computeVertexNormals();
    g.rotateY(k * Math.PI / 3); g.translate((k - 1) * 0.15, 0, (k % 2) * 0.12);
    blades.push(g);
  }
  const grassGeo = mergeGeometries(blades);
  { const nrm = grassGeo.attributes.normal; for (let i = 0; i < nrm.count; i++) nrm.setXYZ(i, 0, 1, 0); }
  // instance colours were not tinting the blades (they rendered pale/white), so bake a grass green into the material
  // unlit: lit materials flip the normal on back faces, which turned half the blades into near-black shards
  const grassM = windy(new THREE.MeshBasicMaterial({ color: 0x356e24, side: THREE.DoubleSide }), 0.12);
  grassM.fog = true;
  const grassMesh = makeInstanced(grassGeo, grassM, grass, false, null);
  grassMesh.userData.items = grass;
  grassMesh.name = 'grass';
  scene.add(grassMesh);
  return { grassMesh, counts: { pines: pines.length, oaks: oaks.length, rocks: rocks.length, flowers: flowers.length, grass: grass.length } };
}

export function setScatterQuality(high, mobile = false) {
  mobileScatterCull = mobile;
  for (const it of instanced) {
    // mobile LOW: far fewer grass tufts (budget ~1.2% of 32k, distance-culled to the nearest ones)
    const frac = it.mesh.name === 'grass' ? (mobile ? (high ? 0.05 : 0.012) : (high ? 1 : 0.3)) : (high ? 1 : mobile ? (high ? 0.35 : 0.22) : 0.6);
    it.mesh.count = Math.floor(it.full * frac);
    if (it.mesh.name === 'grass') { grassBudget = it.mesh.count; grassRadius = mobile ? (high ? 80 : 42) : (high ? Infinity : 140); lastCull = null; }
    else if (it.mesh.userData.items) { it.budget = it.mesh.count; }
  }
  scatterRadius = mobile ? (high ? 260 : 170) : Infinity;
  lastScatterCull = null;
}
let mobileScatterCull = false, scatterRadius = Infinity, lastScatterCull = null;
// Distance culling: keep only grass within `radius` of the player, nearest first, capped by the quality budget.
let grassBudget = Infinity, grassRadius = Infinity, lastCull = null;
const _m = new THREE.Matrix4();
export function cullGrass(px, pz, force = false) {
  const g = instanced.find((it) => it.mesh.name === 'grass');
  if (!g || !isFinite(grassRadius)) return;
  if (!force && lastCull && Math.hypot(px - lastCull[0], pz - lastCull[1]) < 4) return;
  lastCull = [px, pz];
  const items = g.mesh.userData.items;
  if (!g.mesh.userData.mats) { g.mesh.userData.mats = items.map((_, i) => { const m = new THREE.Matrix4(); g.mesh.getMatrixAt(i, m); return m; }); }
  const near = [];
  for (let i = 0; i < items.length; i++) { const d = (items[i].x - px) ** 2 + (items[i].z - pz) ** 2; if (d < grassRadius * grassRadius) near.push([d, i]); }
  near.sort((a, b) => a[0] - b[0]);
  const n = Math.min(near.length, grassBudget);
  for (let k = 0; k < n; k++) g.mesh.setMatrixAt(k, g.mesh.userData.mats[near[k][1]]);
  g.mesh.count = n;
  g.mesh.instanceMatrix.needsUpdate = true;
  cullScatter(px, pz);
}
export function updateWind(t) { for (const m of windMaterials) if (m.userData.shader) m.userData.shader.uniforms.uTime.value = t; }

// Mobile: keep only trees, rocks and flowers within `scatterRadius` of the player (nearest first, capped by the quality budget).
function cullScatter(px, pz) {
  if (!mobileScatterCull || !isFinite(scatterRadius)) return;
  if (lastScatterCull && Math.hypot(px - lastScatterCull[0], pz - lastScatterCull[1]) < 6) return;
  lastScatterCull = [px, pz];
  const r2 = scatterRadius * scatterRadius;
  for (const it of instanced) {
    const mesh = it.mesh;
    if (mesh.name === 'grass' || !mesh.userData.items) continue;
    const items = mesh.userData.items;
    if (!mesh.userData.mats) mesh.userData.mats = items.map((_, i) => { const m = new THREE.Matrix4(); mesh.getMatrixAt(i, m); return m; });
    const cols = mesh.instanceColor ? items.map((_, i) => { const c = new THREE.Color(); mesh.getColorAt(i, c); return c; }) : null;
    if (cols && !mesh.userData.cols) mesh.userData.cols = cols;
    const near = [];
    for (let i = 0; i < items.length; i++) { const d = (items[i].x - px) ** 2 + (items[i].z - pz) ** 2; if (d < r2) near.push([d, i]); }
    near.sort((a, b) => a[0] - b[0]);
    const n = Math.min(near.length, it.budget ?? mesh.count);
    for (let k = 0; k < n; k++) {
      const i = near[k][1];
      mesh.setMatrixAt(k, mesh.userData.mats[i]);
      if (mesh.userData.cols) mesh.setColorAt(k, mesh.userData.cols[i]);
    }
    mesh.count = n;
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
