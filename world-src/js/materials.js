import * as THREE from 'three';
// Shared low-poly materials. flatShading gives the faceted look.
const cache = new Map();
export function mat(hex, opts = {}) {
  const k = hex + JSON.stringify(opts);
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial(Object.assign({ color: hex, roughness: 0.9, metalness: 0, flatShading: true }, opts)));
  return cache.get(k);
}
// Materials that glow at night (lanterns, windows, torches). sky.js turns them up after dark.
export const glowMaterials = [];
export function glowMat(hex, emissive) {
  const m = new THREE.MeshStandardMaterial({ color: hex, emissive, emissiveIntensity: 0.2, roughness: 0.6, flatShading: true });
  glowMaterials.push(m);
  return m;
}
let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0, 'rgba(255,220,150,1)'); grd.addColorStop(0.25, 'rgba(255,170,70,0.55)'); grd.addColorStop(1, 'rgba(255,120,30,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}
export const glowSprites = [];
export function addGlow(parent, x, y, z, size = 3) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffc070, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
  s.position.set(x, y, z); s.scale.set(size, size, 1);
  parent.add(s); glowSprites.push(s);
  return s;
}
