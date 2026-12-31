import * as THREE from 'three';
import { ASSETS } from '../assets.gen.js';

// Camera-facing pixel-art billboards.
// Sprites are lazy-loaded from ../sprites-png/<id>.png (transparent PNGs) with caching,
// keeping world/index.html small and fast on mobile.
export const tintable = [];
const texCache = new Map();

function nearest(tex) {
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function placeholderCanvas(id) {
  const c = document.createElement('canvas'); c.width = c.height = 36;
  const g = c.getContext('2d');
  let h = 0; for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const body = ['#2b6cb0', '#c05621', '#2f855a', '#6b46c1', '#b7791f'][Math.abs(h) % 5];
  g.fillStyle = body; g.fillRect(9, 6, 18, 6); g.fillRect(6, 12, 24, 16); g.fillRect(9, 28, 6, 6); g.fillRect(21, 28, 6, 6);
  g.fillStyle = '#fff'; g.fillRect(12, 15, 4, 4); g.fillRect(20, 15, 4, 4);
  g.fillStyle = '#f6e05e'; g.fillRect(14, 2, 8, 4);
  return c;
}

export function spriteURL(id) {
  if (id === 'cutemon') return '../world/models/hd/cutemon.png';
  if (ASSETS.sprites && ASSETS.sprites[id]) return ASSETS.sprites[id];
  if (typeof window !== 'undefined' && window.location && window.location.protocol !== 'file:') {
    return '../sprites-png/' + encodeURIComponent(id) + '.png';
  }
  return '../sprites-png/' + encodeURIComponent(id) + '.png';
}

function makePairFromImage(img) {
  const w = img.naturalWidth || img.width || 36;
  const h = img.naturalHeight || img.height || 36;
  const cL = document.createElement('canvas'); cL.width = w; cL.height = h;
  cL.getContext('2d').drawImage(img, 0, 0, w, h);
  const cR = document.createElement('canvas'); cR.width = w; cR.height = h;
  const gr = cR.getContext('2d'); gr.translate(w, 0); gr.scale(-1, 1); gr.drawImage(img, 0, 0, w, h);
  return [nearest(new THREE.CanvasTexture(cL)), nearest(new THREE.CanvasTexture(cR))];
}

function digiTextures(id) {
  if (texCache.has(id)) return texCache.get(id);
  const ph = placeholderCanvas(id);
  const tL = nearest(new THREE.CanvasTexture(ph));
  const tR = nearest(new THREE.CanvasTexture(ph));
  const entry = [tL, tR, []];
  texCache.set(id, entry);

  if (typeof Image !== 'undefined' && typeof document !== 'undefined') {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const [nL, nR] = makePairFromImage(img);
        entry[0] = nL; entry[1] = nR;
        for (const s of entry[2]) {
          if (s.userData.speciesId === id) {
            s.userData.tex = [nL, nR];
            s.material.map = s.userData.facingRight ? nR : nL;
            s.material.needsUpdate = true;
          }
        }
      } catch {}
    };
    img.src = spriteURL(id);
  }
  return entry;
}

export function makeDigiSprite(id, height) {
  const entry = digiTextures(id);
  const mat = new THREE.SpriteMaterial({ map: entry[0], transparent: true, alphaTest: 0.35 });
  const s = new THREE.Sprite(mat);
  s.center.set(0.5, 0.0);
  s.scale.set(height, height, 1);
  s.userData.tex = [entry[0], entry[1]];
  s.userData.speciesId = id;
  s.userData.facingRight = false;
  entry[2].push(s);
  tintable.push(mat);
  return s;
}

export function setDigiSpecies(s, id, height) {
  const entry = digiTextures(id);
  s.userData.speciesId = id;
  s.userData.tex = [entry[0], entry[1]];
  s.material.map = s.userData.facingRight ? entry[1] : entry[0];
  s.material.needsUpdate = true;
  if (height) s.scale.set(height, height, 1);
  if (!entry[2].includes(s)) entry[2].push(s);
}

export function faceSprite(s, vx, vz, camera) {
  if (vx * vx + vz * vz < 0.01 || !s.userData.tex) return;
  const rx = camera.matrixWorld.elements[0], rz = camera.matrixWorld.elements[2];
  const right = vx * rx + vz * rz > 0;
  s.userData.facingRight = right;
  const want = s.userData.tex[right ? 1 : 0];
  if (s.material.map !== want) { s.material.map = want; s.material.needsUpdate = true; }
}

export function imageSprite(url, height, opts = {}) {
  const mat = new THREE.SpriteMaterial({ transparent: true, alphaTest: opts.alphaTest ?? 0.25 });
  const s = new THREE.Sprite(mat);
  s.center.set(0.5, opts.cy ?? 0.01);
  s.scale.set(height * (opts.aspect || 0.7), height, 1);
  if (typeof Image !== 'undefined') {
    const img = new Image();
    img.onload = () => {
      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
      mat.map = tex; mat.needsUpdate = true;
      s.scale.set(height * (img.width / Math.max(1, img.height)), height, 1);
    };
    img.src = url;
  }
  if (opts.tint !== false) tintable.push(mat);
  return s;
}

export function canvasSprite(draw, w, h, height, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.pixel) { tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; }
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: opts.alphaTest ?? 0.1, depthTest: opts.depthTest ?? true, fog: opts.fog ?? true });
  if (opts.tint !== false) tintable.push(mat);
  const s = new THREE.Sprite(mat);
  s.center.set(0.5, opts.cy ?? 0.01);
  s.scale.set(height * w / h, height, 1);
  return s;
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}

export function textSprite(text, height, opts = {}) {
  const font = (opts.bold ? 'bold ' : '') + '34px system-ui, sans-serif';
  const meas = document.createElement('canvas').getContext('2d'); meas.font = font;
  const w = Math.min(920, Math.max(120, Math.ceil(meas.measureText(text).width + 32))), h = 52;
  return canvasSprite((g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (opts.bg !== false) { g.fillStyle = opts.bg || 'rgba(12,18,30,0.78)'; roundRect(g, 0, 0, w, h, 14); g.fill(); }
    if (opts.border) { g.strokeStyle = opts.border; g.lineWidth = 3; roundRect(g, 2, 2, w - 4, h - 4, 12); g.stroke(); }
    g.fillStyle = opts.color || '#f3ecd8'; g.fillText(text, w / 2, h / 2 + 2, w - 20);
  }, w, h, height, { cy: 0.5, tint: false, depthTest: opts.depthTest ?? true, fog: false, alphaTest: 0.01 });
}

// Floating speech bubble for autonomous AI heart chatter
export function bubbleSprite(text, height = 0.72) {
  const clean = String(text || '').slice(0, 74) + (String(text || '').length > 74 ? '…' : '');
  return textSprite(clean, height, {
    bg: 'rgba(10, 22, 38, 0.88)',
    border: '#38bdf8',
    color: '#e0f2fe',
    depthTest: false,
  });
}

// Placeholder Royal Knight fallback (used only if sprite unavailable)
export function knightSprite(colour, cape, height) {
  return canvasSprite((g) => {
    const P = (c, x, y, ww, hh) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
    P(cape, 14, 26, 36, 54); P('#9aa3ad', 20, 30, 24, 32); P(colour, 22, 34, 20, 12);
    P('#d9dee4', 12, 26, 12, 10); P('#d9dee4', 40, 26, 12, 10);
    P('#7a838d', 22, 62, 8, 24); P('#7a838d', 34, 62, 8, 24);
    P('#d9dee4', 22, 8, 20, 20); P('#1d2228', 25, 16, 14, 4); P(colour, 30, 2, 4, 8);
  }, 64, 96, height, { pixel: true, cy: 0.01, alphaTest: 0.5 });
}

// Original drawn billboard for Mirei Mikagura (human-scale 1.68 m), drawn at 2x pixel density.
// An original drawing for this project, not copied from any official art.
export function mireiSprite(height = 1.68) {
  const W = 64, H = 128;
  return canvasSprite((g) => {
    const P = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
    const hair = '#2a2340', hairHi = '#4a3f6b', skin = '#f3d3bf', skinSh = '#d9ad97';
    const coat = '#eceaf6', coatSh = '#c5c1dc', dress = '#2b2650', accent = '#8b5cf6', boot = '#1a1730';
    // back hair
    P(hair, 18, 10, 28, 62); P(hair, 15, 30, 4, 40); P(hair, 45, 30, 4, 40);
    P(hairHi, 20, 14, 3, 50); P(hairHi, 41, 16, 2, 46);
    // legs + boots
    P(skin, 25, 92, 5, 18); P(skin, 34, 92, 5, 18);
    P(boot, 23, 106, 8, 20); P(boot, 33, 106, 8, 20);
    P('#3b3560', 23, 106, 8, 3); P('#3b3560', 33, 106, 8, 3);
    // dress / skirt
    P(dress, 21, 62, 22, 32); P('#3a3468', 21, 88, 22, 6);
    // lab coat
    P(coat, 15, 44, 10, 48); P(coat, 39, 44, 10, 48);
    P(coatSh, 15, 44, 3, 48); P(coatSh, 46, 44, 3, 48);
    P(coat, 17, 42, 30, 6);
    // collar + accent tie
    P(dress, 28, 44, 8, 20); P(accent, 30, 46, 4, 12);
    // arms
    P(coat, 11, 48, 6, 30); P(coat, 47, 48, 6, 30);
    P(skin, 11, 78, 6, 6); P(skin, 47, 78, 6, 6);
    // neck + face
    P(skinSh, 29, 38, 6, 6);
    P(skin, 23, 18, 18, 21);
    P(skin, 21, 24, 2, 8); P(skin, 41, 24, 2, 8);
    // fringe
    P(hair, 21, 12, 22, 8); P(hair, 21, 18, 5, 10); P(hair, 38, 18, 5, 10); P(hair, 30, 18, 4, 5);
    P(hairHi, 26, 13, 6, 2);
    // glasses
    g.strokeStyle = '#7dd3fc'; g.lineWidth = 1.5;
    g.strokeRect(24.5, 26.5, 6, 5); g.strokeRect(33.5, 26.5, 6, 5);
    P('#7dd3fc', 30, 28, 4, 1);
    // eyes behind glasses
    P('#3b2f5c', 26, 28, 3, 2); P('#3b2f5c', 35, 28, 3, 2);
    // mouth
    P('#b5707a', 30, 35, 4, 1);
    // coat buttons
    P(accent, 26, 68, 2, 2); P(accent, 36, 68, 2, 2);
  }, W, H, height, { pixel: true, cy: 0.0, alphaTest: 0.4 });
}
