// GLB skin loader: checks world/models/manifest.json.
// Priority: detailed HD GLB -> voxel GLB -> camera-facing sprite.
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
  return typeof matchMedia !== 'undefined' && (matchMedia('(pointer: coarse)').matches || innerWidth <= 700 ||
    (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || '')));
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
    lodClock = 1;
    if (mode === '3d' && !rec.group.getObjectByName('glb-skin')) attach(rec);
    else applyMode(rec);
  }
  return mode;
}


export const HD_LIMITS = {
  phone: { max: 8, distance: 24, release: 28 },
  desktop: { max: 24, distance: 65, release: 72 },
};
let lodClock = 1;
const tmpPos = new THREE.Vector3();

function limits() { return isPhone() ? HD_LIMITS.phone : HD_LIMITS.desktop; }

function active(rec) {
  let o = rec.group;
  while (o.parent) {
    if (!o.visible) return false;
    o = o.parent;
  }
  return !!o.isScene;
}

function findSkin(rec) {
  return rec.group.children.find((o) => o.name === 'glb-skin') || null;
}

function prepareHD(scene) {
  scene.traverse((o) => {
    if (!o.isMesh) return;
    const fix = (mat) => {
      if (!mat) mat = new THREE.MeshStandardMaterial({ color: 0xcccccc });
      // Use lit, non-metallic materials so textures read correctly in every terminal.
      if (!mat.isMeshStandardMaterial) {
        mat = new THREE.MeshStandardMaterial({
          color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
          map: mat.map || null,
          transparent: mat.transparent,
          opacity: mat.opacity,
          alphaTest: mat.alphaTest,
          side: THREE.DoubleSide,
        });
      } else mat = mat.clone();
      if (!o.geometry.attributes.color) mat.vertexColors = false;
      if (!mat.vertexColors && !o.geometry.attributes.color) mat.vertexColors = false;
      mat.flatShading = false;
      mat.metalness = 0;
      mat.roughness = 0.78;
      if (mat.map) {
        mat.map.colorSpace = THREE.SRGBColorSpace;
        mat.map.needsUpdate = true;
        // A small texture-coloured fill keeps the figures readable at night and in the Dark Area.
        mat.emissive = new THREE.Color(0xffffff);
        mat.emissiveMap = mat.map;
        mat.emissiveIntensity = 0.16;
      } else {
        if (mat.color && mat.color.r + mat.color.g + mat.color.b < 0.03) mat.color.set(0x777777);
        mat.emissive = mat.color.clone();
        mat.emissiveIntensity = 0.12;
      }
      mat.needsUpdate = true;
      return mat;
    };
    if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals();
    o.material = Array.isArray(o.material) ? o.material.map(fix) : fix(o.material);
    o.castShadow = false;
    o.receiveShadow = false;
  });
}

function loadAsset(file, hd) {
  const key = (hd ? 'hd:' : 'base:') + file;
  if (!glbCache.has(key)) {
    const p = loader.loadAsync('./models/' + file).then((gltf) => {
      const scene = gltf.scene;
      if (hd) prepareHD(scene);
      else scene.traverse((o) => {
        if (o.isMesh) {
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (!o.geometry.attributes.color) m.vertexColors = false;
            m.flatShading = true; m.roughness = 0.75; m.metalness = 0.0; m.needsUpdate = true;
          }
          o.castShadow = false; o.receiveShadow = false;
        }
      });
      return gltf;
    });
    glbCache.set(key, p);
    p.catch(() => { /* keep the failure cached for this session to avoid repeated requests */ });
  }
  return glbCache.get(key);
}

function cloneHD(source) {
  const clone = source.clone(true);
  const src = [], dst = [];
  source.traverse((o) => src.push(o));
  clone.traverse((o) => dst.push(o));
  const map = new Map(src.map((o, i) => [o, dst[i]]));
  const skeletons = new Map();
  src.forEach((o, i) => {
    if (!o.isSkinnedMesh) return;
    let sk = skeletons.get(o.skeleton);
    if (!sk) {
      sk = new THREE.Skeleton(o.skeleton.bones.map((b) => map.get(b) || b), o.skeleton.boneInverses);
      skeletons.set(o.skeleton, sk);
    }
    dst[i].bind(sk, o.bindMatrix);
    dst[i].frustumCulled = false;
  });
  return clone;
}

function makeHD(rec, gltf, hd) {
  const outer = new THREE.Group();
  const motion = new THREE.Group();
  const oriented = new THREE.Group();
  const model = cloneHD(gltf.scene);
  outer.name = 'glb-skin';
  outer.userData.hd = true;
  outer.userData.species = rec.id;
  outer.add(motion);
  motion.add(oriented);
  oriented.add(model);
  if (hd.upAxis === 'Z') oriented.rotation.x = -Math.PI / 2;
  const facing = new THREE.Group();
  oriented.remove(model);
  oriented.add(facing);
  facing.add(model);
  facing.rotation.y = hd.rotationY || 0;
  if (hd.upAxis === 'Z') {
    // Facing correction is applied in the game's Y-up space.
    oriented.remove(facing);
    facing.rotation.y = 0;
    const yaw = new THREE.Group();
    motion.remove(oriented);
    motion.add(yaw);
    yaw.rotation.y = hd.rotationY || 0;
    yaw.add(oriented);
    oriented.add(facing);
  }

  let mixer = null;
  const idle = (gltf.animations || []).find((a) => /idle|stand|breath|wait|rest/i.test(a.name));
  if (idle && idle.duration > 0) {
    mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(idle).play();
    mixer.update(0);
  }

  outer.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(outer);
  if (box.isEmpty() || !(box.max.y - box.min.y > 0)) throw new Error('Empty HD model');
  const h = Math.max(0.01, box.max.y - box.min.y);
  const s = (rec.height / h) * (hd.scale || 1);
  const center = box.getCenter(new THREE.Vector3());
  // Preserve the artist's horizontal origin when it lies under the body; otherwise centre the model.
  const eps = 1e-4;
  const outside = box.min.x > eps || box.max.x < -eps || box.min.z > eps || box.max.z < -eps;
  const content = motion.children[0];
  const normalized = new THREE.Group();
  motion.remove(content);
  normalized.add(content);
  motion.add(normalized);
  normalized.scale.setScalar(s);
  normalized.position.set(outside ? -center.x * s : 0, -box.min.y * s + (hd.yOffset || 0), outside ? -center.z * s : 0);
  return { outer, motion, mixer };
}

function makeVoxel(rec, gltf, entry) {
  const clone = gltf.scene.clone(true);
  const box = new THREE.Box3().setFromObject(clone);
  const h = Math.max(0.01, box.max.y - box.min.y);
  const s = (rec.height / h) * (entry.scale || 1);
  clone.scale.setScalar(s);
  clone.position.y = -box.min.y * s + (entry.yOffset || 0);
  clone.name = 'glb-skin';
  clone.userData.species = rec.id;
  return { outer: clone, motion: null, mixer: null };
}

function stopMixer(rec) {
  if (rec.mixer) { rec.mixer.stopAllAction(); rec.mixer.uncacheRoot(rec.mixer.getRoot()); rec.mixer = null; }
}

function clearSkin(rec) {
  let skin;
  while ((skin = findSkin(rec))) rec.group.remove(skin);
  stopMixer(rec);
  rec.skin = null; rec.motion = null; rec.kind = null;
}

function install(rec, built, hd) {
  const yaw = rec.skin ? rec.skin.rotation.y : (rec.facing || 0);
  clearSkin(rec);
  built.outer.rotation.y = yaw;
  rec.group.add(built.outer);
  rec.skin = built.outer;
  rec.motion = built.motion;
  rec.mixer = built.mixer;
  rec.kind = hd ? 'hd' : 'voxel';
  rec.baseY = built.outer.position.y;
  applyMode(rec);
  const blob = ensureBlob(rec);
  if (hd) {
    const b = new THREE.Box3().setFromObject(built.motion.children[0]);
    // Box is in world space; use local geometry dimensions for the shadow footprint only as a modest adjustment.
    blob.scale.y = blob.scale.y * 1.15;
    void b;
  }
}

async function switchTo(rec, wanted) {
  const generation = rec.generation;
  const id = rec.id;
  const token = (rec.token || 0) + 1;
  rec.token = token;
  rec.pending = wanted;
  const valid = () => rec.generation === generation && rec.id === id && rec.token === token;
  try {
    const m = await loadModelManifest();
    if (!valid()) return false;
    const entry = m && m.models && m.models[id];
    rec.entry = entry || null;
    if (!entry) { applyMode(rec); return false; }

    if (wanted === 'hd' && entry.hd && entry.hd.file) {
      try {
        const gltf = await loadAsset(entry.hd.file, true);
        if (!valid()) return false;
        if (mode !== '3d' || !rec.wantHD) return false;
        install(rec, makeHD(rec, gltf, entry.hd), true);
        return true;
      } catch (err) {
        console.warn('HD model unavailable; using voxel:', id, err && err.message);
        rec.hdFailed = true;
      }
    }
    if (!valid()) return false;
    if (rec.kind === 'voxel' && rec.skin) { applyMode(rec); return true; }
    try {
      if (!entry.file) throw new Error('No fallback GLB');
      const cached = voxelReady.get(entry.file);
      const gltf = cached || await loadAsset(entry.file, false);
      voxelReady.set(entry.file, gltf);
      if (!valid()) return false;
      // If this request previously fell back from HD, another selection may have changed it.
      install(rec, makeVoxel(rec, gltf, entry), false);
      return true;
    } catch {
      if (valid()) {
        clearSkin(rec);
        applyMode(rec);
        if (rec.sprite) rec.sprite.visible = true;
      }
      return false;
    }
  } finally {
    if (valid()) rec.pending = null;
  }
}
const voxelReady = new Map();

async function attach(rec) {
  const generation = rec.generation;
  const m = await loadModelManifest();
  if (rec.generation !== generation || mode !== '3d') return false;
  rec.entry = (m && m.models && m.models[rec.id]) || null;
  if (!rec.entry) { if (rec.sprite) rec.sprite.visible = true; return false; }
  lodClock = 1;
  if (rec.pending || rec.skin) return !!rec.skin;
  // Show the baseline first; the distance manager upgrades nearby figures to HD.
  return switchTo(rec, rec.wantHD && !rec.hdFailed ? 'hd' : 'voxel');
}

export async function tryAttachGLB(speciesId, group, spriteMesh, targetHeight = 2.0) {
  let rec = [...attached].find((r) => r.group === group);
  if (!rec) {
    rec = { group, sprite: spriteMesh, id: speciesId, height: targetHeight, yaw: 0, phase: Math.random() * 6, generation: 0 };
    attached.add(rec);
  }
  rec.generation = (rec.generation || 0) + 1;
  rec.token = (rec.token || 0) + 1;
  rec.id = speciesId; rec.sprite = spriteMesh; rec.height = targetHeight;
  clearSkin(rec);
  rec.entry = null; rec.wantHD = false; rec.pending = null; rec.hdFailed = false;
  rec.seenActive = false; rec.inactiveSince = 0;
  lodClock = 1;
  applyMode(rec);
  if (mode !== '3d') { if (spriteMesh) spriteMesh.visible = true; return false; }
  return attach(rec);
}

function updateLOD(playerPos, now) {
  const lim = limits();
  const candidates = [];
  let order = 0;
  for (const rec of attached) {
    order++;
    const isActive = active(rec);
    if (isActive) { rec.seenActive = true; rec.detachedSince = 0; }
    else if (rec.seenActive) {
      // Discard wild Digimon from a previous terminal, but retain persistent hidden NPCs.
      let root = rec.group;
      while (root.parent) root = root.parent;
      if (!root.isScene) {
        rec.detachedSince ||= now;
        // If the group is only temporarily absent, give it a grace period.
        if (now - rec.detachedSince > 2000) {
          rec.generation++; rec.token++;
          clearSkin(rec);
          attached.delete(rec);
          continue;
        }
      }
    }
    if (!isActive) continue;
    // Mode toggle may have happened while a load was in progress.
    if (mode === '3d' && !rec.skin && !rec.pending && !rec.baseFailed) {
      if (!rec.entry) attach(rec);
    }
  }
  order = 0;
  for (const rec of attached) {
    const priority = order++;
    if (!rec.entry || !rec.entry.hd || rec.hdFailed || !active(rec)) continue;
    rec.group.getWorldPosition(tmpPos);
    const distance = Math.hypot(tmpPos.x - playerPos.x, tmpPos.z - playerPos.z);
    const range = rec.wantHD ? lim.release : lim.distance;
    if (distance <= range) candidates.push({ rec, distance, priority });
  }
  // Partner first, then nearest visible Digimon. Slight preference for current HD models prevents flicker.
  candidates.sort((a, b) => {
    if (a.priority === 0) return -1;
    if (b.priority === 0) return 1;
    return (a.distance - (a.rec.wantHD ? 1.5 : 0)) - (b.distance - (b.rec.wantHD ? 1.5 : 0));
  });
  const selected = new Set(candidates.slice(0, lim.max).map((c) => c.rec));

  // Remove deselected HD models before installing any new ones, enforcing a strict cap.
  for (const rec of attached) {
    if (!rec.entry || !rec.entry.hd) continue;
    const want = selected.has(rec);
    rec.wantHD = want;
    if (!want && (rec.kind === 'hd' || rec.pending === 'hd')) {
      const cached = voxelReady.get(rec.entry.file);
      if (cached) {
        rec.token++; rec.pending = null;
        install(rec, makeVoxel(rec, cached, rec.entry), false);
      } else {
        clearSkin(rec);
        applyMode(rec);
        switchTo(rec, 'voxel');
      }
    }
  }
  for (const rec of attached) {
    if (!rec.entry) continue;
    if (rec.wantHD) {
      if (rec.kind !== 'hd' && rec.pending !== 'hd') switchTo(rec, 'hd');
    } else if (active(rec) && !rec.skin && !rec.pending && !rec.baseFailed && rec.kind !== 'none') {
      // Retry only baseline models that have never been attempted.
      if (!rec.attemptedBase) {
        rec.attemptedBase = true;
        switchTo(rec, 'voxel');
      }
    }
  }
}

// Natural facing: 3D figures turn toward where they walk, face the player while talking nearby,
// and bob slightly while moving. Sprites keep their billboard behaviour.
export function updateGLBSkins(dt, camera, playerPos, talking, t) {
  if (mode !== '3d') return;
  lodClock += dt;
  if (lodClock >= 0.25) {
    lodClock = 0;
    updateLOD(playerPos, performance.now());
  }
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
    rec.facing = skin.rotation.y;
    const moving = moved > 0.25 && moved < 40;
    const bob = moving ? Math.abs(Math.sin(t * 7 + rec.phase)) * rec.height * 0.05 : Math.sin(t * 1.6 + rec.phase) * rec.height * 0.012;
    if (rec.kind === 'hd' && rec.motion) {
      if (rec.mixer) {
        rec.mixer.update(dt);
        skin.position.y = moving ? (rec.baseY || 0) + bob : (rec.baseY || 0);
      } else {
        // Procedural idle: gentle lift (never below ground), breathing and a small side-to-side turn.
        skin.position.y = (rec.baseY || 0) + (moving ? bob : (0.5 + 0.5 * Math.sin(t * 1.8 + rec.phase)) * rec.height * 0.012);
        const breath = moving ? 0 : Math.sin(t * 2.2 + rec.phase) * 0.008;
        rec.motion.scale.set(1 - breath * 0.4, 1 + breath, 1 - breath * 0.4);
        rec.motion.rotation.y = moving || talking ? 0 : Math.sin(t * 0.65 + rec.phase) * 0.14;
        rec.motion.rotation.z = moving ? Math.sin(t * 7 + rec.phase) * 0.025 : 0;
      }
    } else skin.position.y = (rec.baseY || 0) + bob;
  }
}

export function getModelDebugState() {
  return [...attached].map((rec) => ({
    id: rec.id, kind: rec.kind || 'sprite', active: active(rec), pending: rec.pending || null,
    position: rec.group.getWorldPosition(new THREE.Vector3()).toArray(),
  }));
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
