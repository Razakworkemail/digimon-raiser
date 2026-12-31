// Optional GLB skin loader: checks world/models/manifest.json.
// If a species id is listed, loads its .glb via Three.js GLTFLoader and replaces the sprite billboard.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

let manifestPromise = null;
const loader = new GLTFLoader();
const glbCache = new Map();

export function loadModelManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch('./models/manifest.json')
      .then((r) => (r.ok ? r.json() : { models: {} }))
      .catch(() => ({ models: {} }));
  }
  return manifestPromise;
}

export async function tryAttachGLB(speciesId, group, spriteMesh, targetHeight = 2.0) {
  const m = await loadModelManifest();
  const entry = m && m.models && m.models[speciesId];
  if (!entry || !entry.file) return false;
  try {
    let baseScene = glbCache.get(speciesId);
    if (!baseScene) {
      const gltf = await loader.loadAsync('./models/' + entry.file);
      baseScene = gltf.scene;
      glbCache.set(speciesId, baseScene);
    }
    const clone = baseScene.clone(true);
    const box = new THREE.Box3().setFromObject(clone);
    const h = Math.max(0.01, box.max.y - box.min.y);
    const s = (targetHeight / h) * (entry.scale || 1);
    clone.scale.setScalar(s);
    clone.position.y = -box.min.y * s + (entry.yOffset || 0);
    clone.name = 'glb-skin';
    // Remove previous glb skin if any
    const old = group.getObjectByName('glb-skin');
    if (old) group.remove(old);
    group.add(clone);
    if (spriteMesh) spriteMesh.visible = false;
    return true;
  } catch {
    if (spriteMesh) spriteMesh.visible = true;
    return false;
  }
}
