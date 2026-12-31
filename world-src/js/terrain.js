import * as THREE from 'three';
import { fbm, ridge, noise2, smoothstep } from './noise.js';
import { HALF, SEGMENTS, WATER_LEVEL, CASTLE, VILLAGES, LAKE, riverX, RIVER, MOUNTAINS, ROADS } from './config.js';

const N = SEGMENTS;
const CELL = (HALF * 2) / N;
export const heights = new Float32Array((N + 1) * (N + 1));

// ---------- height maths ----------
export function baseHeight(x, z) {
  const n = (fbm(x * 0.0035, z * 0.0035, 4) + 1) * 0.5;
  let h = 3 + 20 * Math.pow(n, 1.4) + fbm(x * 0.02 + 100, z * 0.02, 2) * 1.5;
  for (const m of MOUNTAINS) {
    const dx = x - m.x, dz = z - m.z;
    const g = Math.exp(-(dx * dx + dz * dz) / (m.r * m.r));
    if (g > 0.001) h += m.h * g * (0.75 + 0.45 * ridge(x * 0.012 + m.x, z * 0.012));
  }
  const e = Math.max(Math.abs(x), Math.abs(z)) / HALF;
  h += smoothstep(0.74, 1.0, e) * 120 * (0.6 + 0.4 * ridge(x * 0.01, z * 0.01));
  return h;
}
for (const v of VILLAGES) v.ground = baseHeight(v.x, v.z);

export function heightAt(x, z) {
  let h = baseHeight(x, z);
  const dc = Math.hypot(x - CASTLE.x, z - CASTLE.z);
  const w = 1 - smoothstep(CASTLE.r, CASTLE.r + 60, dc);
  h += (CASTLE.height - h) * w;
  for (const v of VILLAGES) {
    const w2 = 1 - smoothstep(v.r, v.r + 40, Math.hypot(x - v.x, z - v.z));
    if (w2 > 0) h += (v.ground - h) * w2;
  }
  const ld = Math.hypot((x - LAKE.x) / LAKE.rx, (z - LAKE.z) / LAKE.rz);
  const wl = 1 - smoothstep(0.55, 1.0, ld);
  if (wl > 0) h += (-5 - h) * wl;
  if (z > RIVER.zStart - 40) {
    const d = Math.abs(x - riverX(z));
    let wr = 1 - smoothstep(RIVER.width * 0.5, RIVER.width * 0.5 + 30, d);
    wr *= smoothstep(RIVER.zStart - 40, RIVER.zStart + 20, z);
    if (wr > 0) h += (-3.5 - h) * wr;
  }
  return h;
}

// ---------- roads ----------
const segs = [];
for (const road of ROADS) for (let i = 0; i < road.length - 1; i++) segs.push([road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]]);
export function distToRoad(x, z) {
  let best = 1e9;
  for (const s of segs) {
    const dx = s[2] - s[0], dz = s[3] - s[1];
    let t = ((x - s[0]) * dx + (z - s[1]) * dz) / (dx * dx + dz * dz);
    t = Math.max(0, Math.min(1, t));
    const px = s[0] + dx * t - x, pz = s[1] + dz * t - z;
    const d = px * px + pz * pz;
    if (d < best) best = d;
  }
  return Math.sqrt(best);
}

// ---------- sampling the actual mesh ----------
export function getHeight(x, z) {
  let fx = (x + HALF) / CELL, fz = (z + HALF) / CELL;
  fx = Math.min(N - 1e-4, Math.max(0, fx)); fz = Math.min(N - 1e-4, Math.max(0, fz));
  const ix = Math.floor(fx), iz = Math.floor(fz);
  const tx = fx - ix, tz = fz - iz;
  const W = N + 1;
  const ha = heights[iz * W + ix], hb = heights[(iz + 1) * W + ix];
  const hc = heights[(iz + 1) * W + ix + 1], hd = heights[iz * W + ix + 1];
  if (tx + tz <= 1) return ha + (hd - ha) * tx + (hb - ha) * tz;
  return hc + (hb - hc) * (1 - tx) + (hd - hc) * (1 - tz);
}
export function slopeAt(x, z) { // 0 = flat, 1 = 45 degrees
  const e = 2;
  const dx = getHeight(x + e, z) - getHeight(x - e, z);
  const dz = getHeight(x, z + e) - getHeight(x, z - e);
  return Math.hypot(dx, dz) / (2 * e);
}
// Extra walkable surfaces (e.g. the bridge deck)
const surfaces = [];
export function addGroundSurface(fn) { surfaces.push(fn); }
export function getGroundHeight(x, z) {
  let h = getHeight(x, z);
  for (const f of surfaces) { const s = f(x, z); if (s !== null && s > h - 1.5) h = Math.max(h, s); }
  return h;
}

// ---------- colours ----------
const C = (h) => new THREE.Color(h);
const SAND = C(0xd2c28a), WETSAND = C(0x8f8058), SNOW = C(0xf2f4f7), ROCK1 = C(0x8a867d), ROCK2 = C(0x625f59),
  DIRT = C(0x9b7b52), DIRT2 = C(0x86683f), G1 = C(0x4f8a34), G2 = C(0x79a845), G3 = C(0x46772a), DRY = C(0xa9ad52), COBBLE = C(0x9a9384);
const tmp = new THREE.Color();
export function colourAt(x, z, h, ny, out) {
  const n = noise2(x * 0.05, z * 0.05) * 0.5 + 0.5;
  const n2 = noise2(x * 0.009 + 30, z * 0.009) * 0.5 + 0.5;
  if (h < -0.6) return out.copy(WETSAND);
  if (h < 1.7) return out.copy(SAND);
  if (h > 118 && ny > 0.5) return out.copy(SNOW);
  if ((ny < 0.74 && h > 6) || h > 80) return out.lerpColors(ROCK1, ROCK2, n);
  if (Math.hypot(x - CASTLE.x, z - CASTLE.z) < CASTLE.half - 2) return out.lerpColors(COBBLE, DIRT2, n * 0.5);
  const rd = distToRoad(x, z);
  if (rd < 3.6) return out.lerpColors(DIRT, DIRT2, n);
  for (const v of VILLAGES) if (Math.hypot(x - v.x, z - v.z) < 9) return out.lerpColors(DIRT, DIRT2, n);
  out.lerpColors(G1, G2, n2);
  out.lerp(G3, n * 0.45);
  if (n2 > 0.78) out.lerp(DRY, (n2 - 0.78) * 3);
  if (h > 55) out.lerp(tmp.copy(ROCK1), smoothstep(55, 80, h) * 0.5);
  return out;
}

// ---------- build mesh ----------
// mobile: draw a coarser mesh (every 2nd grid vertex, 1/4 of the triangles); heights[] stays full-res for walking/placement
export function buildTerrain(mobile = false) {
  const W = N + 1;
  for (let iz = 0; iz <= N; iz++) for (let ix = 0; ix <= N; ix++)
    heights[iz * W + ix] = heightAt(-HALF + ix * CELL, -HALF + iz * CELL);

  const pos = new Float32Array(N * N * 6 * 3);
  const col = new Float32Array(N * N * 6 * 3);
  const c = new THREE.Color();
  const A = new THREE.Vector3(), B = new THREE.Vector3(), Cc = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3();
  let p = 0;
  const pushTri = (ax, az, bx, bz, cx, cz, ha, hb, hc) => {
    A.set(ax, ha, az); B.set(bx, hb, bz); Cc.set(cx, hc, cz);
    e1.subVectors(B, A); e2.subVectors(Cc, A); e1.cross(e2).normalize();
    const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, mh = (ha + hb + hc) / 3;
    colourAt(mx, mz, mh, e1.y, c);
    const j = (noise2(mx * 0.3, mz * 0.3)) * 0.03; // tiny per-face variation = low-poly sparkle
    for (const v of [A, B, Cc]) {
      pos[p] = v.x; pos[p + 1] = v.y; pos[p + 2] = v.z;
      col[p] = Math.max(0, c.r + j); col[p + 1] = Math.max(0, c.g + j); col[p + 2] = Math.max(0, c.b + j);
      p += 3;
    }
  };
  const S = mobile ? 2 : 1;
  for (let iz = 0; iz < N; iz += S) for (let ix = 0; ix < N; ix += S) {
    const jx = Math.min(N, ix + S), jz = Math.min(N, iz + S);
    const x0 = -HALF + ix * CELL, x1 = -HALF + jx * CELL, z0 = -HALF + iz * CELL, z1 = -HALF + jz * CELL;
    const ha = heights[iz * W + ix], hb = heights[jz * W + ix], hc = heights[jz * W + jx], hd = heights[iz * W + jx];
    pushTri(x0, z0, x0, z1, x1, z0, ha, hb, hd);
    pushTri(x0, z1, x1, z1, x1, z0, hb, hc, hd);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(p < pos.length ? pos.slice(0, p) : pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(p < col.length ? col.slice(0, p) : col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true; mesh.castShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

export function buildWater() {
  const geo = new THREE.PlaneGeometry(4000, 4000, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: 0x3f86b5, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.82 });
  const water = new THREE.Mesh(geo, mat);
  water.position.y = WATER_LEVEL;
  water.receiveShadow = true;
  water.name = 'water';
  water.userData.update = (t) => { water.position.y = WATER_LEVEL + Math.sin(t * 0.8) * 0.06; };
  return water;
}
