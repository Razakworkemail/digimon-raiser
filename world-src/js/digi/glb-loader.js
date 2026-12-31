// GLB skin loader: checks world/models/manifest.json.
// Voxel GLBs (generated from the V-Pet sprite PNGs) are the default 3D look; sprites remain the fallback.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let manifestPromise = null;
const loader = new GLTFLoader();
const glbCache = new Map();
const attached = new Set(); // { group, sprite, id, height }
let blobTex = null;
function blobTexture() {
  if (blobTex) return blobTex;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  grd.addColorStop(0, 'rgba(0,0,0,0.55)'); grd.addColorStop(0.6, 'rgba(0,0,0,0.25)'); grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
  blobTex = new THREE.CanvasTexture(cv);
  return blobTex;
}
const blobGeo = new THREE.PlaneGeometry(1, 1);
const blobMat = new THREE.MeshBasicMaterial({ map: null, transparent: true, depthWrite: false });
function ensureBlob(rec) {
  let blob = rec.group.getObjectByName('blob-shadow');
  if (!blob) {
    blobMat.map = blobTexture();
    blob = new THREE.Mesh(blobGeo, blobMat);
    blob.name = 'blob-shadow';
    blob.rotation.x = -Math.PI / 2;
    rec.group.add(blob);
  }
  const size = Math.max(0.25, rec.height * 0.75);
  blob.scale.set(size, size * 0.8, 1);
  blob.position.y = 0.03;
  blob.visible = mode === '3d' && !!rec.group.getObjectByName('glb-skin');
  return blob;
}
const MODE_KEY = 'digimon-model-mode';

function isPhone() {
  return typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || innerWidth <= 700);
}
function savedMode() { try { return localStorage.getItem(MODE_KEY); } catch { return null; } }

// Desktop: 3D by default. Phones: sprites first, upgraded to 3D only if FPS is OK (see watchPhoneFPS).
let mode = savedMode() || (isPhone() ? 'sprite' : '3d');
let userChose = !!savedMode();

export function getModelMode() { return mode; }

export function loadModelManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('./models/manifest.json')
      .then((r) => (r.ok ? r.json() : { models: {} }))
      .catch(() => ({ models: {} }));
  }
  return manifestPromise;
}

function applyMode(rec) {
  const skin = rec.group.getObjectByName('glb-skin');
  if (skin) skin.visible = mode === '3d';
  if (rec.sprite) rec.sprite.visible = !(skin && mode === '3d');
  const blob = rec.group.getObjectByName('blob-shadow');
  if (blob) blob.visible = !!(skin && mode === '3d');
}

export function setModelMode(next, byUser = true) {
  mode = next === 'sprite' ? 'sprite' : '3d';
  if (byUser) { userChose = true; try { localStorage.setItem(MODE_KEY, mode); } catch {} }
  for (const rec of attached) {
    if (mode === '3d' && !rec.group.getObjectByName('glb-skin')) attach(rec);
    else applyMode(rec);
  }
  return mode;
}

async function attach(rec) {
  const { id, group, sprite, height } = rec;
  const m = await loadModelManifest();
  const entry = m && m.models && m.models[id];
  if (!entry || !entry.file) { if (sprite) sprite.visible = true; return false; }
  try {
    let baseScene = glbCache.get(id);
    if (!baseScene) {
      const gltf = await loader.loadAsync('./models/' + entry.file);
      baseScene = gltf.scene;
      baseScene.traverse((o) => {
        if (o.isMesh) {
          // keep the GLB's own per-colour materials (colour-split voxel models have no COLOR_0 attribute)
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) { if (!o.geometry.attributes.color) m.vertexColors = false; m.flatShading = true; m.roughness = 0.75; m.metalness = 0.0; m.needsUpdate = true; }
          o.castShadow = false; o.receiveShadow = false;
        }
      });
      glbCache.set(id, baseScene);
    }
    if (rec.id !== id) return false; // species changed while loading
    const clone = baseScene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const s = (height / h) * (entry.scale || 1);
    clone.scale.setScalar(s);
    clone.position.y = -box.min.y * s + (entry.yOffset || 0);
    clone.name = 'glb-skin';
    const old = group.getObjectByName('glb-skin');
    if (old) group.remove(old);
    group.add(clone);
    rec.skin = clone;
    rec.baseY = clone.position.y;
    applyMode(rec);
    ensureBlob(rec);
    return true;
  } catch {
    if (sprite) sprite.visible = true;
    return false;
  }
}

export async function tryAttachGLB(speciesId, group, spriteMesh, targetHeight = 2.0) {
  let rec = [...attached].find((r) => r.group === group);
  if (!rec) { rec = { group, sprite: spriteMesh, id: speciesId, height: targetHeight, yaw: 0, phase: Math.random() * 6 }; attached.add(rec); }
  rec.id = speciesId; rec.sprite = spriteMesh; rec.height = targetHeight;
  const old = group.getObjectByName('glb-skin');
  if (old) group.remove(old);
  rec.skin = null;
  if (mode !== '3d') { if (spriteMesh) spriteMesh.visible = true; return false; }
  return attach(rec);
}

// Natural facing: 3D figures turn toward where they walk, face the player while talking nearby,
// and bob slightly while moving. Sprites keep their billboard behaviour.
export function updateGLBSkins(dt, camera, playerPos, talking, t) {
  if (mode !== '3d') return;
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  for (const rec of attached) {
    const skin = rec.skin;
    if (!skin || !skin.visible || !rec.group.parent) continue;
    const gp = rec.group.getWorldPosition(new THREE.Vector3());
    const last = rec.last || gp.clone();
    const dx = gp.x - last.x, dz = gp.z - last.z;
    const moved = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
    rec.last = gp.clone();
    const pdx = playerPos.x - gp.x, pdz = playerPos.z - gp.z;
    const pd = Math.hypot(pdx, pdz);
    let target = null;
    if (talking && pd < 7) target = Math.atan2(pdx, pdz);
    else if (moved > 0.25 && moved < 40) target = Math.atan2(dx, dz);
    else if (pd < 14) target = Math.atan2(pdx, pdz); // idle nearby: look toward the tamer
    if (target !== null) {
      let diff = target - skin.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      skin.rotation.y += diff * Math.min(1, dt * 6);
    }
    const bob = moved > 0.25 && moved < 40 ? Math.abs(Math.sin(t * 7 + rec.phase)) * rec.height * 0.05 : Math.sin(t * 1.6 + rec.phase) * rec.height * 0.012;
    skin.position.y = (rec.baseY || 0) + bob;
  }
}

// Phones start on sprites; switch to 3D after a few seconds if the frame rate holds up.
export function watchPhoneFPS(getFps) {
  if (!isPhone() || userChose || mode === '3d') return;
  setTimeout(() => {
    if (userChose) return;
    const fps = getFps();
    if (fps >= 40) { setModelMode('3d', false); const b = document.querySelector && document.querySelector('[data-act="models"]'); if (b) b.textContent = 'Models: 3D'; }
  }, 6000);
}
