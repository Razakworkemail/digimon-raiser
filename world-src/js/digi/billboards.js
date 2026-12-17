import * as THREE from 'three';
import { ASSETS } from '../assets.gen.js';

// Camera-facing pixel-art billboards. Sprite PNGs were pre-processed (edge flood fill) so the
// white background is transparent while white inside the Digimon (eyes etc.) stays white.
export const tintable = []; // sprite materials dimmed at night
const texCache = new Map();

function nearest(tex) {
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function placeholderCanvas(id) {
  const c = document.createElement('canvas'); c.width = c.height = 36;
  const g = c.getContext('2d');
  g.fillStyle = '#222'; g.fillRect(9, 6, 18, 6); g.fillRect(6, 12, 24, 16); g.fillRect(9, 28, 6, 6); g.fillRect(21, 28, 6, 6);
  g.fillStyle = '#fff'; g.fillRect(12, 15, 4, 4); g.fillRect(20, 15, 4, 4);
  g.fillStyle = '#e8c040'; g.fillRect(14, 2, 8, 4);
  return c;
}
export function spriteURL(id) {
  if (ASSETS.sprites[id]) return ASSETS.sprites[id];
  return placeholderCanvas(id).toDataURL();
}
// returns [faceLeft, faceRight] textures (V-Pet sprites face left in the source art)
export function digiTextures(id) {
  if (texCache.has(id)) return texCache.get(id);
  let base;
  if (ASSETS.sprites[id]) { const img = new Image(); base = new THREE.Texture(img); img.onload = () => { base.needsUpdate = true; flip.needsUpdate = true; }; img.src = ASSETS.sprites[id]; }
  else base = new THREE.CanvasTexture(placeholderCanvas(id));
  nearest(base);
  const flip = base.clone(); nearest(flip);
  flip.wrapS = THREE.RepeatWrapping; flip.repeat.x = -1; flip.offset.x = 1;
  if (!ASSETS.sprites[id]) flip.needsUpdate = true;
  const pair = [base, flip];
  texCache.set(id, pair);
  return pair;
}
export function makeDigiSprite(id, height) {
  const [l, r] = digiTextures(id);
  const m = new THREE.SpriteMaterial({ map: l, transparent: true, alphaTest: 0.5, depthWrite: true });
  tintable.push(m);
  const s = new THREE.Sprite(m);
  s.center.set(0.5, 0.02);
  s.scale.set(height, height, 1);
  s.userData = { id, texL: l, texR: r, height };
  return s;
}
export function setDigiSpecies(s, id, height) {
  const [l, r] = digiTextures(id);
  s.userData.id = id; s.userData.texL = l; s.userData.texR = r;
  if (height) { s.userData.height = height; s.scale.set(height, height, 1); }
  s.material.map = l; s.material.needsUpdate = true;
}
export function faceSprite(s, right) {
  const t = right ? s.userData.texR : s.userData.texL;
  if (s.material.map !== t) { s.material.map = t; s.material.needsUpdate = true; }
}
export function imageSprite(dataURL, height, alphaTest = 0.08) {
  const img = new Image(); const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest });
  tintable.push(m);
  const s = new THREE.Sprite(m); s.center.set(0.5, 0.01);
  s.scale.set(height * 0.5, height, 1);
  img.onload = () => { tex.needsUpdate = true; s.scale.set(height * img.width / img.height, height, 1); };
  img.src = dataURL;
  return s;
}
export function canvasSprite(draw, w, h, height, opts = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  if (opts.pixel) nearest(tex);
  const m = new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: opts.alphaTest ?? 0.05, depthTest: opts.depthTest ?? true, fog: opts.fog ?? true });
  if (opts.tint !== false) tintable.push(m);
  const s = new THREE.Sprite(m); s.center.set(0.5, opts.cy ?? 0);
  s.scale.set(height * w / h, height, 1);
  return s;
}
export function textSprite(text, height, opts = {}) {
  const font = (opts.bold ? 'bold ' : '') + '36px system-ui, sans-serif';
  const meas = document.createElement('canvas').getContext('2d'); meas.font = font;
  const w = Math.ceil(meas.measureText(text).width + 28), h = 52;
  return canvasSprite((g) => {
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (opts.bg !== false) { g.fillStyle = opts.bg || 'rgba(15,18,26,0.7)'; roundRect(g, 0, 0, w, h, 14); g.fill(); }
    g.fillStyle = opts.color || '#f3ecd8'; g.fillText(text, w / 2, h / 2 + 2);
  }, w, h, height, { cy: 0.5, tint: false, depthTest: opts.depthTest ?? true, fog: false, alphaTest: 0.01 });
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
// Placeholder Royal Knight: a simple drawn armoured figure
export function knightSprite(colour, cape, height) {
  return canvasSprite((g, w, h) => {
    const P = (c, x, y, ww, hh) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
    P(cape, 14, 26, 36, 54);                 // cape
    P('#9aa3ad', 20, 30, 24, 32);            // body armour
    P(colour, 22, 34, 20, 12);               // chest emblem plate
    P('#d9dee4', 12, 26, 12, 10); P('#d9dee4', 40, 26, 12, 10); // pauldrons
    P('#7a838d', 22, 62, 8, 24); P('#7a838d', 34, 62, 8, 24);   // legs
    P('#4a5058', 20, 84, 11, 6); P('#4a5058', 33, 84, 11, 6);   // boots
    P('#d9dee4', 22, 8, 20, 20);             // helmet
    P('#1d2228', 25, 16, 14, 4);             // visor
    P(colour, 30, 2, 4, 8);                  // crest
    P('#c9a227', 4, 34, 12, 26); P(colour, 7, 39, 6, 16);       // shield
    P('#e8e8f0', 50, 14, 4, 46); P('#c9a227', 46, 54, 12, 4);   // lance / sword
  }, 64, 96, height, { pixel: true, cy: 0.01, alphaTest: 0.5 });
}
