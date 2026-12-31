// GLB skin loader: checks world/models/manifest.json.
// Priority: detailed HD GLB -> voxel GLB -> camera-facing sprite.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import rules from '../../data/world-rules.json';
import { STAGE_HEIGHT, speciesHeight } from './model-sizes.js';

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
    dst[i].boundingBox = null;
    dst[i].boundingSphere = null;
    dst[i].frustumCulled = false;
  });
  return clone;
}

const hdBoundsCache = new WeakMap();

// Measure the actual vertices after skinning and the initial animation pose.
function hdBounds(gltf, hd, outer) {
  const key = (hd.upAxis || 'Y') + ':' + (hd.rotationY || 0);
  let cache = hdBoundsCache.get(gltf);
  if (!cache) { cache = new Map(); hdBoundsCache.set(gltf, cache); }
  if (cache.has(key)) return cache.get(key).clone();
  outer.updateMatrixWorld(true);
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  outer.traverse((o) => {
    if (!o.isMesh || !o.geometry || !o.geometry.attributes.position) return;
    const count = o.geometry.attributes.position.count;
    for (let i = 0; i < count; i++) {
      o.getVertexPosition(i, v);
      v.applyMatrix4(o.matrixWorld);
      box.expandByPoint(v);
    }
    if (o.isSkinnedMesh) { o.boundingBox = null; o.boundingSphere = null; }
  });
  cache.set(key, box.clone());
  return box;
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
  let actions = null;
  const clips = gltf.animations || [];
  if (clips.length) {
    mixer = new THREE.AnimationMixer(model);
    actions = {};
    for (const clip of clips) {
      const key = /walk|run|move/i.test(clip.name) ? 'walk' : /talk|speak/i.test(clip.name) ? 'talk'
        : /attack|bite|hit/i.test(clip.name) ? 'attack' : /idle|stand|breath|wait|rest/i.test(clip.name) ? 'idle' : clip.name;
      if (!actions[key]) actions[key] = mixer.clipAction(clip);
    }
    const first = actions.idle || actions[Object.keys(actions)[0]];
    first.play();
    mixer.update(0);
  }

  const box = hdBounds(gltf, hd, outer);
  if (box.isEmpty() || ![box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z].every(Number.isFinite) || !(box.max.y - box.min.y > 0)) throw new Error('Empty HD model');
  const h = box.max.y - box.min.y;
  const stage = rules.species[rec.id]?.stage || (rec.id === 'cutemon' ? 'child' : null);
  const limit = stage ? speciesHeight(rec.id, stage) : STAGE_HEIGHT.superUltimate;
  const requested = Number.isFinite(rec.height) && rec.height > 0 ? rec.height : limit;
  const target = Math.min(requested, limit);
  const multiplier = Number.isFinite(hd.scale) && hd.scale > 0 ? hd.scale : 1;
  const s = Math.min((target / h) * multiplier, target / h);
  const center = box.getCenter(new THREE.Vector3());
  // Preserve the artist's horizontal origin when it lies under the body; otherwise centre the model.
  const eps = 1e-4;
  const outside = box.min.x > eps || box.max.x < -eps || box.min.z > eps || box.max.z < -eps;
  const content = motion.children[0];
  const normalized = new THREE.Group();
  motion.remove(content);
  normalized.add(content);
  motion.add(normalized);
  normalized.name = 'hd-normalized';
  normalized.scale.setScalar(s);
  normalized.position.set(outside ? -center.x * s : 0, -box.min.y * s + (hd.yOffset || 0), outside ? -center.z * s : 0);
  return { outer, motion, mixer, actions };
}

function makeVoxel(rec, gltf, entry) {
  const clone = gltf.scene.clone(true);
  const box = new THREE.Box3().setFromObject(clone);
  const h = Math.max(0.01, box.max.y - box.min.y);
  const s = (rec.height / h) * (entry.scale || 1);
  clone.scale.setScalar(s);
  clone.position.y = -box.min.y * s + (entry.yOffset || 0);
  // Keep normalization separate: whole-body animation changes the wrapper only.
  const outer = new THREE.Group();
  outer.name = 'glb-skin';
  outer.userData.species = rec.id;
  outer.add(clone);
  return { outer, motion: null, mixer: null, actions: null };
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
  rec.actions = built.actions;
  rec.clip = built.actions ? 'idle' : null;
  rec.oneShot = null;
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
//
// Motion layer (HD + voxel figures):
//  - rigged HD models play baked clips (idle / walk / talk / attack) on their skeleton;
//  - every 3D figure also gets whole-body motion: walk hop + waddle + lean, idle breathing and
//    look-around, happy hops, attack lunges, flyer hover.
const FLYERS = new Set(['wingdramon', 'griffomon', 'angewomon', 'coredramon_blue', 'coredramon_green']);
const motionQueue = []; // { group|null, kind, at }
let lastTalking = false;
let listenersReady = false;

function ensureListeners() {
  if (listenersReady || typeof document === 'undefined') return;
  listenersReady = true;
  // Battle overlay buttons: the partner lunges on Attack / Special.
  document.addEventListener('click', (e) => {
    const b = e.target && e.target.closest ? e.target.closest('[data-b]') : null;
    if (!b) return;
    const k = b.getAttribute('data-b');
    if (k === 'attack' || k === 'special') motionQueue.push({ group: 'partner', kind: 'attack' });
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Digit1' || e.code === 'Digit3') {
      const battle = document.getElementById('battle');
      if (battle && battle.style.display === 'flex') motionQueue.push({ group: 'partner', kind: 'attack' });
    }
  }, true);
}

// Ask a figure (its outer group) to hop happily or lunge. group=null targets every nearby figure.
export function pulseModel(group, kind = 'happy') {
  motionQueue.push({ group, kind });
}

function hasBubble(group) {
  for (const c of group.children) if (c.userData && c.userData.speechBubble) return true;
  return false;
}

function playClip(rec, name, fade = 0.2) {
  if (!rec.actions || rec.clip === name) return;
  const next = rec.actions[name] || rec.actions.idle;
  if (!next) return;
  const prev = rec.clip ? rec.actions[rec.clip] : null;
  next.reset();
  if (name === 'attack') { next.setLoop(THREE.LoopOnce, 1); next.clampWhenFinished = true; }
  else next.setLoop(THREE.LoopRepeat, Infinity);
  next.enabled = true;
  next.setEffectiveWeight(1);
  next.play();
  if (prev && prev !== next) prev.crossFadeTo(next, fade, false);
  rec.clip = name;
}

export function updateGLBSkins(dt, camera, playerPos, talking, t, partnerGroup = null) {
  ensureListeners();
  if (mode !== '3d') { motionQueue.length = 0; lastTalking = talking; return; }
  lodClock += dt;
  if (lodClock >= 0.25) {
    lodClock = 0;
    updateLOD(playerPos, performance.now());
  }
  // Dialogue just opened: the Digimon being talked to does a happy hop.
  const talkStarted = talking && !lastTalking;
  lastTalking = talking;
  let speaker = null;
  if (talking) {
    let bd = 8;
    for (const rec of attached) {
      if (!rec.skin || !active(rec)) continue;
      const gp = rec.group.getWorldPosition(tmpPos);
      const d = Math.hypot(gp.x - playerPos.x, gp.z - playerPos.z);
      if (d < bd) { bd = d; speaker = rec; }
    }
  }
  if (talkStarted && speaker) speaker.happyUntil = t + 0.9;
  // Queued reactions (battle attacks etc.)
  while (motionQueue.length) {
    const q = motionQueue.shift();
    for (const rec of attached) {
      // The partner is the first figure attached (see updateLOD priority).
      const match = q.group === 'partner' ? (partnerGroup ? rec.group === partnerGroup : rec === partnerRec) : (!q.group || rec.group === q.group);
      if (!match) continue;
      if (q.kind === 'attack') { rec.attackStart = t; if (rec.actions && rec.actions.attack) { rec.oneShot = 'attack'; rec.oneShotUntil = t + 0.62; playClip(rec, 'attack', 0.08); } }
      else rec.happyUntil = t + 0.9;
    }
  }

  const partnerRec = attached.values().next().value;
  for (const rec of attached) {
    const skin = rec.skin;
    if (!skin || !skin.visible || !rec.group.parent) continue;
    const gp = rec.group.getWorldPosition(new THREE.Vector3());
    const last = rec.last || gp.clone();
    const dx = gp.x - last.x, dz = gp.z - last.z;
    const moved = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
    rec.last = gp.clone();
    // Smoothed speed avoids flicker between walk and idle.
    rec.speed = (rec.speed || 0) + (moved - (rec.speed || 0)) * Math.min(1, dt * 8);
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

    const moving = rec.speed > 0.3 && moved < 40;
    const gait = Math.min(1.6, Math.max(0.45, rec.speed / 2.2)); // stride scales with speed
    rec.walkPhase = (rec.walkPhase || 0) + dt * 7.5 * gait;
    const flyer = FLYERS.has(rec.id);
    const h = rec.height;
    const isSpeaker = talking && rec === speaker;
    const speaking = isSpeaker || hasBubble(rec.group);
    const happy = rec.happyUntil && t < rec.happyUntil ? 1 - (rec.happyUntil - t) / 0.9 : -1;
    const atk = rec.attackStart !== undefined && t - rec.attackStart < 0.6 ? (t - rec.attackStart) / 0.6 : -1;

    // Whole-body offsets
    let y = 0, pitch = 0, roll = 0, yaw = 0, sy = 1, sxz = 1, fwd = 0;
    if (moving) {
      const ph = rec.walkPhase;
      y += Math.abs(Math.sin(ph)) * h * (flyer ? 0.05 : 0.075);
      roll += Math.sin(ph) * (flyer ? 0.05 : 0.09);
      pitch += 0.07 + Math.sin(ph * 2) * 0.02;
      const sq = Math.cos(ph * 2) * 0.035;
      sy += sq; sxz -= sq * 0.5;
    } else {
      const b = Math.sin(t * 2.0 + rec.phase);
      sy += b * 0.018; sxz -= b * 0.008;
      y += (0.5 + 0.5 * b) * h * 0.008;
      yaw += Math.sin(t * 0.6 + rec.phase) * (talking ? 0.04 : 0.16); // look around
      roll += Math.sin(t * 0.9 + rec.phase) * 0.015;
    }
    if (flyer) {
      y += (0.5 + 0.5 * Math.sin(t * 2.6 + rec.phase)) * h * 0.06 + h * 0.03;
      pitch += Math.sin(t * 2.6 + rec.phase) * 0.04;
    }
    if (happy >= 0) {
      const k = Math.abs(Math.sin(happy * Math.PI * 2));
      y += k * h * 0.22;
      sy += k * 0.06; sxz -= k * 0.03;
    }
    if (atk >= 0) {
      const k = Math.sin(atk * Math.PI);
      fwd += k * h * 0.35;
      pitch += k * 0.22;
    }
    if (speaking && !rec.mixer) {
      // Unrigged figures: quick nod while talking.
      pitch += Math.sin(t * 11 + rec.phase) * 0.035;
    }

    // Rigged models: choose clip
    if (rec.mixer && rec.actions) {
      if (rec.oneShot && t >= rec.oneShotUntil) rec.oneShot = null;
      if (!rec.oneShot) {
        const want = moving ? 'walk' : (speaking && rec.actions.talk ? 'talk' : 'idle');
        playClip(rec, want);
      }
      const act = rec.actions[rec.clip];
      if (act) act.timeScale = rec.clip === 'walk' ? Math.min(2.2, Math.max(0.6, gait * 1.1)) : 1;
      rec.mixer.update(dt);
    }

    const base = rec.baseY || 0;
    if (rec.motion) {
      // HD: motion node sits above the orientation/normalisation nodes.
      rec.motion.position.set(0, y, fwd);
      rec.motion.rotation.set(pitch, yaw, roll);
      rec.motion.scale.set(sxz, sy, sxz);
      skin.position.y = base;
    } else {
      // Voxel: animate the skin itself (its local +Z is its front).
      skin.position.set(Math.sin(skin.rotation.y) * fwd, base + y, Math.cos(skin.rotation.y) * fwd);
      skin.rotation.x = pitch;
      skin.rotation.z = roll;
      skin.scale.set(sxz, sy, sxz);
    }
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
