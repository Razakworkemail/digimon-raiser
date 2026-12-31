// Living landscapes: themed skies, horizons, vegetation, water, landmarks and ambient life
// for every terminal. Procedural only (canvas textures + geometry), InstancedMesh for scatter.
import * as THREE from 'three';
import { getTerminalGround, softDotTexture } from './terminals.js';
import { getGroundHeight } from './terrain.js';
import { CASTLE } from './config.js';

function mulberry(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- sky ----------------
const SKY_VERT = 'varying vec3 vP; void main(){ vP = normalize(position); vec4 wp = modelMatrix * vec4(position,1.0); gl_Position = projectionMatrix * viewMatrix * wp; }';
const SKY_FRAG = `
uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sunDir;
uniform float time; uniform float stars; uniform float clouds; uniform float aurora; uniform float glitch;
uniform vec3 auroraA; uniform vec3 auroraB; uniform float sunSize;
varying vec3 vP;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for(int i=0;i<3;i++){ v += a*noise(p); p *= 2.03; a *= 0.5; } return v; }
void main(){
  vec3 d = normalize(vP);
  float h = d.y;
  vec3 c = mix(horizon, top, pow(clamp(h * 1.4, 0.0, 1.0), 0.65));
  if (h < 0.0) c = mix(horizon, horizon * 0.75, clamp(-h * 3.0, 0.0, 1.0));
  // sun / moon with glow
  float sd = max(dot(d, normalize(sunDir)), 0.0);
  c += sunColor * pow(sd, 900.0 / sunSize) * 1.6;
  c += sunColor * pow(sd, 12.0) * 0.28;
  // stars
  if (stars > 0.01 && h > 0.0) {
    vec2 sp = d.xz / (h + 0.35) * 90.0;
    float s = hash(floor(sp));
    float tw = 0.6 + 0.4 * sin(time * 2.0 + s * 40.0);
    float st = step(0.985, s) * smoothstep(0.0, 0.25, h) * tw;
    c += vec3(st) * stars;
  }
  // layered clouds / nebulae
  if (clouds > 0.01 && h > 0.02) {
    vec2 uv = d.xz / (h + 0.15);
    float n1 = fbm(uv * 1.6 + vec2(time * 0.012, time * 0.004));
    float n2 = fbm(uv * 3.4 - vec2(time * 0.02, 0.0) + 7.0);
    float cl = smoothstep(0.48, 0.72, n1 * 0.7 + n2 * 0.3) * smoothstep(0.02, 0.2, h);
    c = mix(c, mix(vec3(1.0), horizon, 0.15), cl * clouds);
  }
  // aurora / data streams
  if (aurora > 0.01 && h > 0.0) {
    float band = 0.0;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      float wave = sin(d.x * (3.0 + fi * 1.7) + time * (0.25 + fi * 0.1) + fi * 2.0) * 0.12 + sin(d.z * 4.0 - time * 0.2 + fi) * 0.08;
      float centre = 0.28 + fi * 0.16 + wave;
      band += smoothstep(0.09, 0.0, abs(h - centre)) * (0.6 + 0.4 * sin(d.x * 30.0 + time * 1.5 + fi));
    }
    vec3 ac = mix(auroraA, auroraB, 0.5 + 0.5 * sin(d.x * 2.0 + time * 0.3));
    c += ac * band * aurora * smoothstep(0.0, 0.15, h);
    // vertical data streaks
    float streak = step(0.93, hash(vec2(floor(atan(d.z, d.x) * 40.0), 1.0))) * smoothstep(0.0, 0.5, h) * (0.5 + 0.5 * sin(h * 20.0 - time * 2.0));
    c += auroraA * streak * aurora * 0.35;
  }
  if (glitch > 0.01) {
    float line = step(0.965, hash(vec2(floor(h * 60.0), floor(time * 6.0))));
    c = mix(c, c.bgr * 1.3 + vec3(0.15, 0.0, 0.1), line * glitch);
    c += vec3(0.25, 0.0, 0.05) * glitch * (0.5 + 0.5 * sin(time * 0.7 + d.x * 3.0)) * smoothstep(0.6, 0.0, h);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const THEMES = {
  hub: { top: 0x020617, horizon: 0x0d2a52, sun: 0x9fd8ff, sunDir: [0.3, 0.55, -0.8], sunSize: 0.6, stars: 1.0, clouds: 0.35, aurora: 0.9, auroraA: 0x22d3ee, auroraB: 0xa78bfa, glitch: 0, fog: 0x0d2a52, fogFar: 330 },
  iliad: { top: 0x2f7fd6, horizon: 0xffe2a8, sun: 0xfff1b8, sunDir: [-0.4, 0.5, -0.75], sunSize: 1.4, stars: 0.0, clouds: 0.55, aurora: 0, auroraA: 0xffffff, auroraB: 0xffffff, glitch: 0, fog: 0xf3dcb0, fogFar: 420 },
  shambala: { top: 0x6fae9e, horizon: 0xe6f4ea, sun: 0xfff7d6, sunDir: [0.5, 0.6, -0.6], sunSize: 1.0, stars: 0.0, clouds: 0.45, aurora: 0.12, auroraA: 0xa7f3d0, auroraB: 0xfbcfe8, glitch: 0, fog: 0xd9ece2, fogFar: 300 },
  darkarea: { top: 0x1a0518, horizon: 0x5b1030, sun: 0xff5a3c, sunDir: [0.2, 0.25, -0.9], sunSize: 1.8, stars: 0.35, clouds: 0.4, aurora: 0.25, auroraA: 0xef4444, auroraB: 0xa855f7, glitch: 0.8, fog: 0x4a0f2a, fogFar: 300 },
  village: { top: 0x9fd3f5, horizon: 0xffe4f1, sun: 0xfff4d6, sunDir: [0.3, 0.6, -0.7], sunSize: 1.2, stars: 0.0, clouds: 0.7, aurora: 0, auroraA: 0xffffff, auroraB: 0xffffff, glitch: 0, fog: 0xfbe3ef, fogFar: 320 },
};

function makeSky(theme) {
  const u = {
    top: { value: new THREE.Color(theme.top) }, horizon: { value: new THREE.Color(theme.horizon) },
    sunColor: { value: new THREE.Color(theme.sun) }, sunDir: { value: new THREE.Vector3(...theme.sunDir) },
    time: { value: 0 }, stars: { value: theme.stars }, clouds: { value: theme.clouds }, aurora: { value: theme.aurora },
    auroraA: { value: new THREE.Color(theme.auroraA) }, auroraB: { value: new THREE.Color(theme.auroraB) },
    glitch: { value: theme.glitch }, sunSize: { value: theme.sunSize },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 14), mat);
  dome.frustumCulled = false; dome.renderOrder = -2;
  dome.userData.uniforms = u;
  return dome;
}

// ---------------- horizon silhouettes ----------------
function silhouetteRing(radius, baseY, heightFn, color, segments = 160, opacity = 1) {
  const pos = [];
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
    const h0 = heightFn(a0, i), h1 = heightFn(a1, i + 1);
    const p = (a, y) => [Math.cos(a) * radius, y, Math.sin(a) * radius];
    pos.push(...p(a0, baseY), ...p(a1, baseY), ...p(a1, baseY + h1));
    pos.push(...p(a0, baseY), ...p(a1, baseY + h1), ...p(a0, baseY + h0));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true, transparent: opacity < 1, opacity }));
  m.frustumCulled = false;
  return m;
}

function hills(seed, amp, base, freq = 3) {
  const r = mulberry(seed);
  const ph = [r() * 6, r() * 6, r() * 6];
  return (a) => base + amp * (0.5 + 0.3 * Math.sin(a * freq + ph[0]) + 0.15 * Math.sin(a * freq * 2.7 + ph[1]) + 0.08 * Math.sin(a * freq * 6.1 + ph[2]));
}

// ---------------- textures ----------------
function canvasTex(draw, size = 256, repeat = 1) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  draw(c.getContext('2d'), size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function grassTex() {
  return canvasTex((g, S) => {
    const r = mulberry(3);
    g.fillStyle = '#4f8f35'; g.fillRect(0, 0, S, S);
    for (let i = 0; i < 2600; i++) { g.fillStyle = ['#5da03d', '#3f7a2a', '#6fb347', '#457f2e'][Math.floor(r() * 4)]; g.fillRect(r() * S, r() * S, 2, 3 + r() * 4); }
  }, 256, 40);
}


function groundTexture(kind) {
  return canvasTex((g, S) => {
    const r = mulberry(kind.length * 17 + 5);
    const base = { moss: '#3f6b4a', circuit: '#0a1426', dark: '#1d0c18', grass: '#4f8f35' }[kind];
    g.fillStyle = base; g.fillRect(0, 0, S, S);
    const pal = { moss: ['#4c7d55', '#355c40', '#5a8a5e', '#6b8f55', '#2f5238'], circuit: ['#0d1c33', '#10243f', '#08101f'], dark: ['#2a1020', '#160812', '#341226', '#3b0f1c'], grass: ['#5da03d'] }[kind];
    for (let i = 0; i < 3200; i++) { g.fillStyle = pal[Math.floor(r() * pal.length)]; g.globalAlpha = 0.55; g.fillRect(r() * S, r() * S, 2 + r() * 6, 2 + r() * 4); }
    g.globalAlpha = 1;
    if (kind === 'moss') { for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(180,200,120,0.18)'; g.beginPath(); g.arc(r() * S, r() * S, 4 + r() * 10, 0, 7); g.fill(); } }
  }, 256, 36);
}
function paintFloor(root, kind) {
  let floor = null;
  root.traverse((o) => { if (!floor && o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters && o.geometry.parameters.width >= 180) floor = o; });
  if (!floor) return;
  const tex = groundTexture(kind);
  floor.material.map = tex;
  floor.material.color = new THREE.Color(0xffffff);
  floor.material.emissiveMap = tex;
  floor.material.emissive = new THREE.Color(kind === 'circuit' ? 0x1a2a44 : 0x2a2a2a);
  floor.material.emissiveIntensity = 0.35;
  floor.material.needsUpdate = true;
}

// ---------------- geometry helpers ----------------
function sway(material, strength) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = { value: 0 };
    material.userData.shader = shader;
    shader.vertexShader = 'uniform float uTime;\n' + shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat wph = instanceMatrix[3].x * 0.21 + instanceMatrix[3].z * 0.17;\ntransformed.x += sin(uTime * 1.7 + wph) * ' + strength.toFixed(3) + ' * max(position.y, 0.0);\ntransformed.z += cos(uTime * 1.3 + wph) * ' + (strength * 0.6).toFixed(3) + ' * max(position.y, 0.0);\n#endif');
  };
  return material;
}
const swayMats = [];

function instanced(geo, mat, items) {
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  const o = new THREE.Object3D();
  items.forEach((it, i) => {
    o.position.set(it.x, it.y, it.z);
    o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0);
    o.scale.set(it.sx ?? it.s ?? 1, it.sy ?? it.s ?? 1, it.sz ?? it.s ?? 1);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
    if (it.color) mesh.setColorAt(i, new THREE.Color(it.color));
  });
  mesh.count = items.length;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function scatter(n, half, rnd, avoid, ground, fn) {
  const out = [];
  let tries = 0;
  while (out.length < n && tries < n * 12) {
    tries++;
    const x = (rnd() * 2 - 1) * (half - 4), z = (rnd() * 2 - 1) * (half - 4);
    if (avoid(x, z)) continue;
    out.push(fn(x, ground(x, z), z, rnd));
  }
  return out;
}

// plant geometries
function tuftGeo() {
  // tapered blades (triangle per blade, both faces) instead of full-height crossed quads, which read as dark box shards
  const pos = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3, cx = Math.cos(a) * 0.12, cz = Math.sin(a) * 0.12;
    const dx = Math.cos(a + 1.2) * 0.05, dz = Math.sin(a + 1.2) * 0.05;
    const h = 0.32 + (i % 3) * 0.06, lean = 0.12;
    const v = [[cx - dx, 0, cz - dz], [cx + dx, 0, cz + dz], [cx + Math.cos(a) * lean, h, cz + Math.sin(a) * lean]];
    for (const q of v) pos.push(...q);
    for (const q of [v[0], v[2], v[1]]) pos.push(...q);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const nor = []; for (let i = 0; i < pos.length / 3; i++) nor.push(0, 1, 0);
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}
function mergeSimple(geos) {
  // minimal merge of non-indexed-compatible geometries
  const merged = new THREE.BufferGeometry();
  const pos = [], nor = [];
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    pos.push(...ng.attributes.position.array);
    nor.push(...ng.attributes.normal.array);
  }
  merged.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  merged.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return merged;
}

function tree(kind) {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: kind === 'dead' ? 0x1c1414 : kind === 'olive' ? 0x6b5a3e : 0x5b3a1e, roughness: 1, flatShading: true });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.32, kind === 'bamboo' ? 7 : 3.2, 6), trunkMat);
  trunk.position.y = kind === 'bamboo' ? 3.5 : 1.6;
  g.add(trunk);
  if (kind === 'bamboo') {
    trunk.material = new THREE.MeshStandardMaterial({ color: 0x6aa84f, roughness: 0.8 });
    for (let i = 0; i < 4; i++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.9, 1.8, 5), new THREE.MeshStandardMaterial({ color: 0x4f9a45, flatShading: true }));
      leaf.position.set(Math.cos(i * 1.7) * 0.6, 4.5 + i * 0.7, Math.sin(i * 1.7) * 0.6);
      leaf.rotation.z = Math.cos(i) * 0.8; leaf.scale.y = 0.5;
      g.add(leaf);
    }
  } else if (kind === 'dead') {
    for (let i = 0; i < 4; i++) {
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.12, 2.2, 5), trunkMat);
      br.position.set(Math.cos(i * 1.6) * 0.6, 2.4 + (i % 2) * 0.6, Math.sin(i * 1.6) * 0.6);
      br.rotation.z = Math.cos(i * 1.6) * 0.9; br.rotation.x = Math.sin(i * 1.6) * 0.9;
      g.add(br);
    }
  } else if (kind === 'cherry') {
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.6 - i * 0.25, 1), new THREE.MeshStandardMaterial({ color: i % 2 ? 0xf9a8d4 : 0xfbcfe8, flatShading: true, roughness: 0.9 }));
      crown.position.set(Math.cos(i * 2.1) * 0.8, 3.4 + i * 0.7, Math.sin(i * 2.1) * 0.8);
      crown.scale.y = 0.7; g.add(crown);
    }
  } else if (kind === 'olive') {
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.9, 1), new THREE.MeshStandardMaterial({ color: 0x7d8c4a, flatShading: true, roughness: 1 }));
    crown.position.y = 4.0; crown.scale.y = 0.75; g.add(crown);
    const crown2 = new THREE.Mesh(new THREE.IcosahedronGeometry(1.2, 0), new THREE.MeshStandardMaterial({ color: 0x8f9d57, flatShading: true }));
    crown2.position.set(1.0, 3.6, 0.5); g.add(crown2);
  } else if (kind === 'data') {
    const cols = [0x22d3ee, 0x38bdf8, 0xa78bfa];
    for (let i = 0; i < 3; i++) {
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(1.3 - i * 0.3, 0), new THREE.MeshStandardMaterial({ color: cols[i], emissive: cols[i], emissiveIntensity: 0.6, transparent: true, opacity: 0.8, flatShading: true }));
      c.position.y = 3.2 + i * 1.2; c.rotation.y = i * 0.6; g.add(c);
    }
    trunk.material = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0369a1, emissiveIntensity: 0.5 });
  } else {
    for (let i = 0; i < 3; i++) {
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.4 - i * 0.5, 2.6, 7), new THREE.MeshStandardMaterial({ color: i % 2 ? 0x2f6b2a : 0x3b7d31, flatShading: true, roughness: 1 }));
      crown.position.y = 3.2 + i * 1.5; g.add(crown);
    }
  }
  return g;
}

// bake a group into one vertex-coloured geometry for instancing
function bake(group) {
  group.updateMatrixWorld(true);
  const pos = [], nor = [], col = [];
  const c = new THREE.Color();
  group.traverse((o) => {
    if (!o.isMesh) return;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(o.matrixWorld);
    pos.push(...g.attributes.position.array);
    nor.push(...g.attributes.normal.array);
    c.copy(o.material.color);
    for (let i = 0; i < g.attributes.position.count; i++) col.push(c.r, c.g, c.b);
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

function waterMaterial(color, deep) {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, c1: { value: new THREE.Color(color) }, c2: { value: new THREE.Color(deep) }, fogColor: { value: new THREE.Color(0xffffff) }, fogNear: { value: 100 }, fogFar: { value: 400 } },
    transparent: true,
    vertexShader: 'uniform float uTime; varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x*0.15 + uTime*1.2)*0.12 + cos(p.y*0.2 + uTime)*0.1; vec4 mv = modelViewMatrix * vec4(p,1.0); vD = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uTime; uniform vec3 c1; uniform vec3 c2; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vUv; varying float vD; void main(){ float w = sin(vUv.x*60.0 + uTime*1.5) * sin(vUv.y*45.0 - uTime*1.1); float s = smoothstep(0.55, 0.95, w); vec3 c = mix(c2, c1, 0.55 + 0.25*sin(vUv.y*20.0 + uTime)); c = mix(c, vec3(1.0), s*0.45); float f = smoothstep(fogNear, fogFar, vD); c = mix(c, fogColor, f); gl_FragColor = vec4(c, 0.86); }',
  });
}

// ---------------- landmarks ----------------
function column(x, y, z, h, color = 0xf5efe0, broken = false) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, broken ? h * 0.45 : h, 12), m);
  shaft.position.y = (broken ? h * 0.45 : h) / 2; g.add(shaft);
  if (!broken) { const cap = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.35, 1.4), m); cap.position.y = h + 0.17; g.add(cap); }
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.5), m); base.position.y = 0.2; g.add(base);
  g.position.set(x, y, z);
  return g;
}

function temple(x, y, z, ry = 0) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color: 0xf3ecdc, roughness: 0.85 });
  for (let s = 0; s < 3; s++) { const step = new THREE.Mesh(new THREE.BoxGeometry(16 - s * 1.2, 0.45, 10 - s * 1.2), m); step.position.y = 0.22 + s * 0.45; g.add(step); }
  for (let i = 0; i < 6; i++) for (const zz of [-3.4, 3.4]) { const c = column(-6 + i * 2.4, 1.35, zz, 6.5); g.add(c); }
  const top = new THREE.Mesh(new THREE.BoxGeometry(14.5, 0.8, 9), m); top.position.y = 8.25; g.add(top);
  const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 7.4, 2.2, 3), m); ped.rotation.z = Math.PI / 2; ped.rotation.x = Math.PI / 2; ped.scale.set(1, 1, 0.62); ped.position.y = 9.6; g.add(ped);
  g.position.set(x, y, z); g.rotation.y = ry;
  return g;
}

function pagoda(x, y, z, scale = 1, silhouette = false) {
  const g = new THREE.Group();
  const wall = new THREE.MeshStandardMaterial({ color: silhouette ? 0x1f3b36 : 0xb91c1c, roughness: 0.8 });
  const roof = new THREE.MeshStandardMaterial({ color: silhouette ? 0x17302c : 0x1f2937, roughness: 0.7, flatShading: true });
  for (let i = 0; i < 5; i++) {
    const w = 7 - i * 1.0;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, 3.2, w), wall); body.position.y = 1.6 + i * 3.8; g.add(body);
    const rf = new THREE.Mesh(new THREE.ConeGeometry(w * 0.95, 1.8, 4), roof); rf.rotation.y = Math.PI / 4; rf.position.y = 3.6 + i * 3.8; g.add(rf);
  }
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 3, 6), roof); spire.position.y = 20.5; g.add(spire);
  g.scale.setScalar(scale);
  g.position.set(x, y, z);
  return g;
}

function waterfall(x, y, z, w, h, anim) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } }, transparent: true, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform float uTime; varying vec2 vUv; void main(){ float s = sin((vUv.y*14.0 + uTime*3.0) + sin(vUv.x*20.0)*1.5); float a = 0.55 + 0.3*s; vec3 c = mix(vec3(0.75,0.95,0.95), vec3(1.0), smoothstep(0.3,1.0,s)); gl_FragColor = vec4(c, a * smoothstep(0.0,0.08,vUv.x) * smoothstep(1.0,0.92,vUv.x)); }',
  });
  anim.shaders.push(mat);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y + h / 2, z);
  return m;
}

function serverTower(x, z, h, w, rnd) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), new THREE.MeshStandardMaterial({ color: 0x0b1a30, roughness: 0.5, metalness: 0.4 }));
  body.position.y = h / 2; g.add(body);
  const lights = [];
  const rows = Math.floor(h / 1.6);
  for (let r = 0; r < rows; r++) {
    if (rnd() < 0.25) continue;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, 0.18), new THREE.MeshBasicMaterial({ color: rnd() < 0.3 ? 0xf59e0b : 0x38bdf8 }));
    strip.position.set(0, 1 + r * 1.6, w / 2 + 0.02); g.add(strip); lights.push(strip);
    const strip2 = strip.clone(); strip2.rotation.y = Math.PI / 2; strip2.position.set(w / 2 + 0.02, 1 + r * 1.6, 0); g.add(strip2);
  }
  g.position.set(x, 0, z);
  return g;
}

function holoPlant(x, y, z, s, color) {
  const g = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 1.2 * s, 5), mat); stem.position.y = 0.6 * s; g.add(stem);
  for (let i = 0; i < 4; i++) {
    const leaf = new THREE.Mesh(new THREE.CircleGeometry(0.35 * s, 6), mat);
    leaf.position.set(Math.cos(i * 1.57) * 0.3 * s, (0.7 + i * 0.15) * s, Math.sin(i * 1.57) * 0.3 * s);
    leaf.rotation.set(-0.8, i * 1.57, 0); g.add(leaf);
  }
  const bud = new THREE.Mesh(new THREE.OctahedronGeometry(0.22 * s, 0), mat); bud.position.y = 1.35 * s; g.add(bud);
  g.position.set(x, y, z);
  return g;
}

function fungus(x, y, z, s, color) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.12 * s, 0.18 * s, 0.9 * s, 6), new THREE.MeshStandardMaterial({ color: 0x3b2a3a }));
  stem.position.y = 0.45 * s; g.add(stem);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.55 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9 }));
  cap.position.y = 0.9 * s; g.add(cap);
  g.position.set(x, y, z);
  return g;
}

function toy(kind, x, y, z, s, color) {
  const g = new THREE.Group();
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
  if (kind === 'block') {
    const b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.2, 2.2), m); b.position.y = 1.1; b.rotation.y = 0.4; g.add(b);
  } else if (kind === 'ball') {
    const b = new THREE.Mesh(new THREE.SphereGeometry(1.4, 16, 12), m); b.position.y = 1.4; g.add(b);
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.41, 0.12, 6, 24), new THREE.MeshStandardMaterial({ color: 0xffffff })); band.position.y = 1.4; band.rotation.x = 1.2; g.add(band);
  } else if (kind === 'duck') {
    const body = new THREE.Mesh(new THREE.SphereGeometry(1.5, 14, 10), m); body.scale.set(1.2, 0.9, 1); body.position.y = 1.3; g.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.9, 12, 10), m); head.position.set(1.2, 2.6, 0); g.add(head);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 8), new THREE.MeshStandardMaterial({ color: 0xfb923c })); beak.rotation.z = -Math.PI / 2; beak.position.set(2.2, 2.5, 0); g.add(beak);
  } else if (kind === 'cradle') {
    const bed = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.8, 1.8), m); bed.position.y = 1.2; g.add(bed);
    for (const sx of [-1.3, 1.3]) { const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.0, 6), m); leg.position.set(sx, 0.5, 0); g.add(leg); }
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.3, 1.5), new THREE.MeshStandardMaterial({ color: 0xffffff })); blanket.position.y = 1.7; g.add(blanket);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(1.0, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), m); hood.position.set(-1.1, 1.6, 0); hood.rotation.z = Math.PI / 2; hood.scale.z = 0.9; g.add(hood);
  }
  g.scale.setScalar(s);
  g.position.set(x, y, z);
  return g;
}

function banner(x, y, z, color) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 7, 6), new THREE.MeshStandardMaterial({ color: 0x4b3621 }));
  pole.position.y = 3.5; g.add(pole);
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 3.2, 4, 6), new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide }));
  cloth.position.set(0.75, 5.2, 0); g.add(cloth);
  cloth.userData.wave = true;
  g.position.set(x, y, z);
  return { group: g, cloth };
}

// ---------------- life ----------------
function birdFlock(count, radius, y, color, speed) {
  const geo = mergeSimple([(() => { const p = new THREE.PlaneGeometry(1.2, 0.35); p.rotateX(-Math.PI / 2); p.translate(-0.5, 0, 0); p.rotateZ(0.35); return p; })(), (() => { const p = new THREE.PlaneGeometry(1.2, 0.35); p.rotateX(-Math.PI / 2); p.translate(0.5, 0, 0); p.rotateZ(-0.35); return p; })()]);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, fog: true }), count);
  mesh.frustumCulled = false;
  mesh.userData = { radius, y, speed, count, phase: Math.random() * 6 };
  return mesh;
}
function updateFlock(mesh, t) {
  const o = new THREE.Object3D();
  const { radius, y, speed, count, phase } = mesh.userData;
  for (let i = 0; i < count; i++) {
    const a = t * speed + phase + i * 0.07;
    const r = radius + Math.sin(i * 2.3) * 6;
    o.position.set(Math.cos(a) * r, y + Math.sin(t * 0.7 + i) * 2 + (i % 4) * 1.2, Math.sin(a) * r * 0.8);
    o.rotation.set(0, -a, Math.sin(t * 9 + i) * 0.45);
    o.updateMatrix();
    mesh.setMatrixAt(i, o.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
}

function drifters(count, spread, color, size, kind) {
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { pos[i * 3] = (Math.random() - 0.5) * spread; pos[i * 3 + 1] = 0.3 + Math.random() * 6; pos[i * 3 + 2] = (Math.random() - 0.5) * spread; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size: size * 0.75, map: softDotTexture(), transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  p.frustumCulled = false; p.userData = { kind, count };
  return p;
}

// ---------------- main ----------------
export function buildLandscapes({ scene, netTerminals, kingdomGroup, isMobile }) {
  const low = isMobile;
  const D = low ? 0.4 : 1; // density factor on mobile LOW
  const anim = { shaders: [], flocks: [], drifters: [], skies: {}, banners: [], cubes: [], eggs: [], petals: null };
  const dummy = new THREE.Object3D();

  const skies = {};
  for (const id of ['hub', 'iliad', 'shambala', 'darkarea']) {
    const dome = makeSky(THEMES[id]);
    netTerminals[id].root.add(dome);
    skies[id] = dome;
  }
  const villageSky = makeSky(THEMES.village);
  netTerminals.darkarea.root.add(villageSky);
  villageSky.visible = false;

  // ===== HUB: Kernel Nexus =====
  {
    const root = netTerminals.hub.root;
    const rnd = mulberry(101);
    const avoid = (x, z) => Math.hypot(x, z + 10) < 20 || Math.hypot(x, z - 26) < 8 || Math.abs(x) < 5;
    // server towers around the rim
    const towers = [];
    const nt = Math.round(26 * (low ? 0.6 : 1));
    for (let i = 0; i < nt; i++) {
      const a = (i / nt) * Math.PI * 2 + rnd() * 0.1;
      const r = 62 + rnd() * 20;
      towers.push([Math.cos(a) * r, Math.sin(a) * r, 14 + rnd() * 34, 5 + rnd() * 5]);
    }
    for (const [x, z, h, w] of towers) root.add(serverTower(x, z, h, w, rnd));
    // distant floating server islands on the horizon
    root.add(silhouetteRing(420, -60, hills(5, 40, 30, 4), 0x0a1e3d, 120, 0.9));
    for (let i = 0; i < 10; i++) {
      const a = rnd() * Math.PI * 2, r = 260 + rnd() * 120;
      const isl = new THREE.Mesh(new THREE.CylinderGeometry(10 + rnd() * 18, 3, 8 + rnd() * 8, 6), new THREE.MeshBasicMaterial({ color: 0x0c2447 }));
      isl.position.set(Math.cos(a) * r, 30 + rnd() * 90, Math.sin(a) * r);
      isl.userData = { baseY: isl.position.y, phase: i };
      root.add(isl); anim.cubes.push(isl);
    }
    // crystal data-trees, holographic plants, glowing fungi, floating cubes
    const treeGeo = bake(tree('data'));
    const trees = scatter(Math.round(22 * D), 80, rnd, avoid, () => 0, (x, y, z, r) => ({ x, y, z, s: 0.8 + r() * 0.8, ry: r() * 6 }));
    root.add(instanced(treeGeo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, flatShading: true }), trees));
    for (const it of scatter(Math.round(40 * D), 78, rnd, avoid, () => 0, (x, y, z, r) => ({ x, y, z, s: 0.7 + r() * 0.8 }))) root.add(holoPlant(it.x, 0, it.z, it.s, rnd() < 0.5 ? 0x22d3ee : 0xa78bfa));
    for (const it of scatter(Math.round(26 * D), 78, rnd, avoid, () => 0, (x, y, z, r) => ({ x, y, z, s: 0.6 + r() * 0.9 }))) root.add(fungus(it.x, 0, it.z, it.s, rnd() < 0.5 ? 0x38bdf8 : 0xf59e0b));
    const cubes = scatter(Math.round(10 * D), 80, rnd, avoid, () => 0, (x, y, z, r) => ({ x, y: 3 + r() * 7, z, s: 0.18 + r() * 0.25, ry: r() * 3 }));
    const cubeMesh = instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0x67e8f9, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }), cubes);
    cubeMesh.userData.items = cubes; root.add(cubeMesh); anim.cubes.push(cubeMesh);
    const fl = birdFlock(Math.round(18 * D) + 4, 55, 26, 0x7dd3fc, 0.12); root.add(fl); anim.flocks.push(fl);
    const dr = drifters(Math.round(64 * D), 120, 0x67e8f9, 0.22, 'motes'); root.add(dr); anim.drifters.push(dr);
  }

  // ===== ILIAD =====
  {
    const root = netTerminals.iliad.root;
    const rnd = mulberry(202);
    const g = (x, z) => getTerminalGround('iliad', x, z);
    const avoid = (x, z) => Math.hypot(x, z + 32) < 22 || Math.hypot(x, z) < 24;
    {
      let floor = null; root.traverse((o) => { if (!floor && o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters && o.geometry.parameters.width >= 200) floor = o; });
      if (floor) {
        const tex = canvasTex((g, S) => {
          const r = mulberry(77);
          g.fillStyle = '#c9b27c'; g.fillRect(0, 0, S, S);
          for (let i = 0; i < 1800; i++) { g.fillStyle = ['#b9a26c', '#d8c48f', '#a8925e', '#cdb87f'][Math.floor(r() * 4)]; g.fillRect(r() * S, r() * S, 2 + r() * 5, 2 + r() * 3); }
          g.strokeStyle = 'rgba(90,70,40,0.35)'; g.lineWidth = 2;
          for (let i = 0; i <= S; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, S); g.moveTo(0, i); g.lineTo(S, i); g.stroke(); }
        }, 256, 30);
        floor.material.map = tex; floor.material.emissiveMap = tex; floor.material.emissive = new THREE.Color(0x3a3020); floor.material.emissiveIntensity = 0.25; floor.material.color = new THREE.Color(0xffffff); floor.material.needsUpdate = true;
      }
    }
    // sea horizon
    const sea = new THREE.Mesh(new THREE.RingGeometry(150, 1300, 64, 1), waterMaterial(0x3b9bd6, 0x1d5f99));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -7; root.add(sea); anim.shaders.push(sea.material);
    root.add(silhouetteRing(520, -8, hills(9, 45, 8, 2), 0x8aa0b8, 140, 0.75));
    // temple on the rise behind the host
    root.add(temple(0, g(0, -62), -62, 0));
    // ruined colonnades
    for (const [cx, cz, ry] of [[-48, -10, 0.3], [46, -18, -0.4], [-40, 40, 1.2], [38, 44, -1.0]]) {
      for (let i = 0; i < 5; i++) {
        const x = cx + Math.cos(ry) * i * 3.2, z = cz + Math.sin(ry) * i * 3.2;
        root.add(column(x, g(x, z), z, 6, 0xf5efe0, i === 2 || i === 4));
      }
      const fallen = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 3.4, 10), new THREE.MeshStandardMaterial({ color: 0xefe7d3 }));
      fallen.rotation.z = Math.PI / 2; fallen.rotation.y = ry; fallen.position.set(cx + 2, g(cx, cz) + 0.45, cz + 3); root.add(fallen);
    }
    // olive trees, dry grass tufts, flowers, rocks
    const olive = bake(tree('olive'));
    root.add(instanced(olive, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
      scatter(Math.round(46 * D), 100, rnd, avoid, g, (x, y, z, r) => ({ x, y, z, s: 0.8 + r() * 0.7, ry: r() * 6 }))));
    const gm = sway(new THREE.MeshBasicMaterial({ color: 0xb5a552, side: THREE.DoubleSide }), 0.12); swayMats.push(gm);
    root.add(instanced(tuftGeo(), gm, scatter(Math.round(900 * D), 104, rnd, (x, z) => Math.hypot(x, z) < 22, g, (x, y, z, r) => ({ x, y, z, s: 0.7 + r() * 0.8, ry: r() * 6 }))));
    const flowerGeo = new THREE.SphereGeometry(0.12, 5, 4);
    root.add(instanced(flowerGeo, new THREE.MeshStandardMaterial({ color: 0xffffff }), scatter(Math.round(260 * D), 100, rnd, avoid, g, (x, y, z, r) => ({ x, y: y + 0.35, z, s: 1, color: [0xfef08a, 0xfda4af, 0xffffff, 0xc4b5fd][Math.floor(r() * 4)] }))));
    root.add(instanced(new THREE.DodecahedronGeometry(0.7, 0), new THREE.MeshStandardMaterial({ color: 0xb8ad96, flatShading: true }), scatter(Math.round(40 * D), 100, rnd, avoid, g, (x, y, z, r) => ({ x, y: y + 0.2, z, s: 0.6 + r() * 1.2, ry: r() * 6 }))));
    // stone path from spawn to host
    const pathGeo = new THREE.PlaneGeometry(3.2, 64, 4, 32);
    pathGeo.rotateX(-Math.PI / 2);
    { const p = pathGeo.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, g(p.getX(i), p.getZ(i) + 0) + 0.06); pathGeo.computeVertexNormals(); }
    const pathTex = canvasTex((gg, S) => { const r = mulberry(9); gg.fillStyle = '#d9c9a3'; gg.fillRect(0, 0, S, S); gg.strokeStyle = 'rgba(120,100,70,0.55)'; gg.lineWidth = 3; for (let y = 0; y <= S; y += 42) { gg.beginPath(); gg.moveTo(0, y); gg.lineTo(S, y); gg.stroke(); } for (let i = 0; i < 7; i++) { const x = r() * S; gg.beginPath(); gg.moveTo(x, 0); gg.lineTo(x + (r() - 0.5) * 20, S); gg.stroke(); } }, 256, 1);
    pathTex.repeat.set(1, 8);
    const path = new THREE.Mesh(pathGeo, new THREE.MeshStandardMaterial({ map: pathTex, roughness: 1 }));
    path.position.set(0, 0, 0); root.add(path);
    const fl = birdFlock(Math.round(16 * D) + 4, 70, 30, 0x3f3f46, 0.1); root.add(fl); anim.flocks.push(fl);
    const bf = drifters(Math.round(28 * D), 110, 0xfef3c7, 0.28, 'flutter'); root.add(bf); anim.drifters.push(bf);
  }

  // ===== SHAMBALA =====
  {
    const root = netTerminals.shambala.root;
    paintFloor(root, 'moss');
    const rnd = mulberry(303);
    const g = (x, z) => getTerminalGround('shambala', x, z);
    const avoid = (x, z) => Math.hypot(x, z - 32) < 12 || Math.hypot(x, z + 32) < 20;
    // misty jade mountain layers
    root.add(silhouetteRing(360, -10, hills(11, 70, 40, 3), 0x5f9c8a, 150, 0.55));
    root.add(silhouetteRing(260, -10, hills(12, 55, 25, 5), 0x3f7d6c, 150, 0.8));
    root.add(silhouetteRing(190, -10, hills(13, 35, 12, 7), 0x2f6356, 150, 0.95));
    root.add(pagoda(-70, g(-70, -80) - 2, -80, 2.2, true));
    root.add(pagoda(48, g(48, -40), -40, 1.0, false));
    // bamboo groves & cherry trees
    const bamboo = bake(tree('bamboo'));
    root.add(instanced(bamboo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
      scatter(Math.round(120 * D), 100, rnd, avoid, g, (x, y, z, r) => ({ x, y, z, s: 0.8 + r() * 0.5, ry: r() * 6 }))));
    const cherry = bake(tree('cherry'));
    root.add(instanced(cherry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, flatShading: true }),
      scatter(Math.round(26 * D), 96, rnd, avoid, g, (x, y, z, r) => ({ x, y, z, s: 0.9 + r() * 0.6, ry: r() * 6 }))));
    const gm = sway(new THREE.MeshBasicMaterial({ color: 0x5f9e62, side: THREE.DoubleSide }), 0.1); swayMats.push(gm);
    root.add(instanced(tuftGeo(), gm, scatter(Math.round(600 * D), 104, rnd, (x, z) => Math.hypot(x, z + 32) < 18, g, (x, y, z, r) => ({ x, y, z, s: 0.7 + r() * 0.7, ry: r() * 6 }))));
    // stream + waterfall from a cliff
    const stream = new THREE.Mesh(new THREE.PlaneGeometry(6, 120), waterMaterial(0x7dd3c8, 0x2a7f7a));
    stream.rotation.x = -Math.PI / 2; stream.position.set(-24, 0.12, 10); root.add(stream); anim.shaders.push(stream.material);
    const cliff = new THREE.Mesh(new THREE.DodecahedronGeometry(9, 0), new THREE.MeshStandardMaterial({ color: 0x3b6b5e, flatShading: true }));
    cliff.scale.set(1.4, 1.2, 1); cliff.position.set(-24, g(-24, -56) + 5, -56); root.add(cliff);
    root.add(waterfall(-24, g(-24, -48), -48.5, 5, 12, anim));
    const pond = new THREE.Mesh(new THREE.CircleGeometry(9, 28), waterMaterial(0x7dd3c8, 0x2a7f7a));
    pond.rotation.x = -Math.PI / 2; pond.position.set(-24, g(-24, -44) + 0.15, -42); root.add(pond); anim.shaders.push(pond.material);
    // petals
    const petals = drifters(Math.round(88 * D), 130, 0xfbcfe8, 0.26, 'petals'); root.add(petals); anim.drifters.push(petals);
    const fl = birdFlock(Math.round(12 * D) + 3, 64, 34, 0x1f2937, 0.08); root.add(fl); anim.flocks.push(fl);
  }

  // ===== DARK AREA + PRIMARY VILLAGE =====
  {
    const root = netTerminals.darkarea.root;
    paintFloor(root, 'dark');
    const rnd = mulberry(404);
    const g = (x, z) => getTerminalGround('darkarea', x, z);
    const inVillage = (x, z) => x > 8 && z > 6;
    const avoidDark = (x, z) => inVillage(x, z) || Math.hypot(x, z - 44) < 10;
    root.add(silhouetteRing(300, -12, hills(21, 50, 20, 4), 0x1a0610, 150, 1));
    const dead = bake(tree('dead'));
    root.add(instanced(dead, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
      scatter(Math.round(60 * D), 100, rnd, avoidDark, g, (x, y, z, r) => ({ x, y, z, s: 0.9 + r() * 1.1, ry: r() * 6, rz: (r() - 0.5) * 0.2 }))));
    // lava / corrupted data pools
    for (const [x, z, r] of [[-40, -20, 8], [-18, -50, 6], [-55, 10, 7], [-30, 30, 5], [0, -60, 7]]) {
      const lava = new THREE.Mesh(new THREE.CircleGeometry(r, 28), waterMaterial(0xff6a1a, 0x7f1d1d));
      lava.rotation.x = -Math.PI / 2; lava.position.set(x, g(x, z) + 0.1, z); root.add(lava); anim.shaders.push(lava.material);
      const glow = new THREE.PointLight(0xff5a1f, 18, 22, 1.8); glow.position.set(x, g(x, z) + 2, z); root.add(glow);
    }
    root.add(instanced(new THREE.OctahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: 0x0b0710, roughness: 0.3, metalness: 0.3, flatShading: true }),
      scatter(Math.round(50 * D), 100, rnd, avoidDark, g, (x, y, z, r) => ({ x, y: y + 1.2, z, sx: 0.6 + r(), sy: 2 + r() * 3, sz: 0.6 + r(), ry: r() * 6 }))));
    for (const it of scatter(Math.round(30 * D), 96, rnd, avoidDark, g, (x, y, z, r) => ({ x, y, z, s: 0.7 + r() }))) root.add(fungus(it.x, it.y, it.z, it.s, rnd() < 0.5 ? 0xa855f7 : 0xef4444));
    const emb = drifters(Math.round(56 * D), 120, 0xfb7185, 0.24, 'embers'); root.add(emb); anim.drifters.push(emb);

    // Primary Village: pastel ground patch, toys, cradles, floating eggs
    const pastelTex = canvasTex((gg, S) => {
      const r = mulberry(77);
      gg.fillStyle = '#f9cfe6'; gg.fillRect(0, 0, S, S);
      const cols = ['#fbcfe8', '#fde2f3', '#ddd6fe', '#c7f0ff', '#fef3c7', '#d9f99d', '#fbc4d8'];
      for (let i = 0; i < 90; i++) { gg.fillStyle = cols[Math.floor(r() * cols.length)]; gg.globalAlpha = 0.55; gg.beginPath(); gg.ellipse(r() * S, r() * S, 14 + r() * 34, 10 + r() * 26, r() * 3, 0, 7); gg.fill(); }
      gg.globalAlpha = 1;
      for (let i = 0; i < 40; i++) { gg.fillStyle = ['#f472b6', '#a78bfa', '#38bdf8', '#facc15'][i % 4]; const x = r() * S, y = r() * S; gg.beginPath(); gg.arc(x, y, 2.2, 0, 7); gg.fill(); }
    }, 256, 7);
    const pv = new THREE.Mesh(new THREE.CircleGeometry(62, 48), new THREE.MeshStandardMaterial({ map: pastelTex, color: 0xffffff, roughness: 1 }));
    pv.rotation.x = -Math.PI / 2; pv.position.set(40, 0.1, 40); root.add(pv);
    const grassPatch = new THREE.Mesh(new THREE.RingGeometry(30, 46, 40), new THREE.MeshStandardMaterial({ map: grassTex(), color: 0xe4f7b8, roughness: 1 }));
    grassPatch.rotation.x = -Math.PI / 2; grassPatch.position.set(26, 0.08, 20); 
    const toys = [['block', 30, 30, 1.4, 0xfda4af], ['ball', 66, 30, 1.3, 0x93c5fd], ['duck', 30, 64, 1.5, 0xfde047], ['block', 70, 62, 1.1, 0x86efac], ['cradle', 40, 70, 1.3, 0xfbcfe8], ['cradle', 62, 72, 1.3, 0xbfdbfe], ['ball', 24, 48, 1.0, 0xf9a8d4]];
    for (const [k, x, z, s, c] of toys) root.add(toy(k, x, 0, z, s, c));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const egg = new THREE.Mesh(new THREE.SphereGeometry(0.8, 12, 10), new THREE.MeshStandardMaterial({ color: [0xfef3c7, 0xfbcfe8, 0xbae6fd, 0xd9f99d][i % 4], roughness: 0.5 }));
      egg.scale.set(0.85, 1.2, 0.85);
      egg.position.set(48 + Math.cos(a) * 16, 3 + (i % 3), 46 + Math.sin(a) * 16);
      egg.userData = { baseY: egg.position.y, phase: i };
      root.add(egg); anim.eggs.push(egg);
    }
    const gm = sway(new THREE.MeshBasicMaterial({ color: 0x9ad86e, side: THREE.DoubleSide }), 0.12); swayMats.push(gm);
    root.add(instanced(tuftGeo(), gm, scatter(Math.round(300 * D), 100, rnd, (x, z) => !inVillage(x, z), () => 0, (x, y, z, r) => ({ x, y, z, s: 0.6 + r() * 0.6, ry: r() * 6 }))));
    root.add(instanced(new THREE.SphereGeometry(0.14, 5, 4), new THREE.MeshStandardMaterial({ color: 0xffffff }), scatter(Math.round(160 * D), 100, rnd, (x, z) => !inVillage(x, z), () => 0, (x, y, z, r) => ({ x, y: 0.35, z, color: [0xfda4af, 0xfef08a, 0xffffff, 0xc4b5fd][Math.floor(r() * 4)] }))));
    const ff = drifters(Math.round(24 * D), 60, 0xfff7ae, 0.3, 'fireflies'); ff.position.set(48, 0, 46); root.add(ff); anim.drifters.push(ff);
  }

  // ===== ROYAL KINGDOM extras: banners, birds, butterflies =====
  {
    const rnd = mulberry(505);
    const spots = [[-14, CASTLE.z + 22], [14, CASTLE.z + 22], [-22, CASTLE.z + 10], [22, CASTLE.z + 10]];
    const cols = [0xb91c1c, 0x1d4ed8, 0xb91c1c, 0x1d4ed8];
    spots.forEach(([x, z], i) => { const b = banner(x, getGroundHeight(x, z), z, cols[i]); kingdomGroup.add(b.group); anim.banners.push(b.cloth); });
    const fl = birdFlock(Math.round(22 * D) + 4, 120, 60, 0x1f2937, 0.06); kingdomGroup.add(fl); anim.flocks.push(fl);
    const bf = drifters(Math.round(36 * D), 160, 0xfde68a, 0.3, 'flutter'); kingdomGroup.add(bf); anim.drifters.push(bf);
    void rnd;
  }

  let elapsed = 0;
  function update(dt, activeId, playerPos, camera) {
    elapsed += dt;
    for (const m of anim.shaders) {
      if (!m.uniforms || !m.uniforms.uTime) continue;
      m.uniforms.uTime.value = elapsed;
      if (scene.fog && m.uniforms.fogColor) { m.uniforms.fogColor.value.copy(scene.fog.color); m.uniforms.fogNear.value = scene.fog.near; m.uniforms.fogFar.value = scene.fog.far; }
    }
    for (const m of swayMats) if (m.userData.shader) m.userData.shader.uniforms.uTime.value = elapsed;
    for (const f of anim.flocks) if (f.parent && f.parent.visible) updateFlock(f, elapsed);
    for (const c of anim.cubes) {
      if (!c.parent || !c.parent.visible) continue;
      if (c.isInstancedMesh) {
        const items = c.userData.items;
        items.forEach((it, i) => {
          dummy.position.set(it.x, it.y + Math.sin(elapsed * 0.8 + i) * 0.5, it.z);
          dummy.rotation.set(elapsed * 0.3 + i, elapsed * 0.4 + it.ry, 0);
          dummy.scale.setScalar(it.s); dummy.updateMatrix();
          c.setMatrixAt(i, dummy.matrix);
        });
        c.instanceMatrix.needsUpdate = true;
      } else c.position.y = c.userData.baseY + Math.sin(elapsed * 0.3 + c.userData.phase) * 3;
    }
    for (const e of anim.eggs) e.position.y = e.userData.baseY + Math.sin(elapsed * 0.9 + e.userData.phase) * 0.5;
    for (const b of anim.banners) {
      const p = b.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 2.5 + elapsed * 3.0 - p.getY(i)) * 0.18 * (p.getX(i) + 0.7));
      p.needsUpdate = true;
    }
    for (const d of anim.drifters) {
      if (!d.parent || !d.parent.visible) continue;
      const a = d.geometry.attributes.position;
      const k = d.userData.kind;
      for (let i = 0; i < a.count; i++) {
        let x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        if (k === 'petals') { y -= dt * 0.6; x += Math.sin(elapsed + i) * dt * 0.8 + dt * 0.4; if (y < 0) y = 9; }
        else if (k === 'embers') { y += dt * 0.9; x += Math.sin(elapsed * 1.3 + i) * dt * 0.5; if (y > 10) y = 0.2; }
        else if (k === 'flutter') { x += Math.sin(elapsed * 2.1 + i * 1.7) * dt * 1.2; y += Math.cos(elapsed * 3.3 + i) * dt * 0.6; z += Math.cos(elapsed * 1.7 + i * 0.9) * dt * 1.2; }
        else if (k === 'fireflies') { x += Math.sin(elapsed * 0.9 + i) * dt * 0.6; y += Math.sin(elapsed * 1.4 + i * 2.0) * dt * 0.4; z += Math.cos(elapsed * 0.7 + i) * dt * 0.6; }
        else { y += dt * 0.35; x += Math.sin(elapsed * 0.6 + i) * dt * 0.3; if (y > 12) y = 0.3; }
        a.setXYZ(i, x, y, z);
      }
      a.needsUpdate = true;
      d.material.opacity = k === 'fireflies' ? 0.5 + 0.5 * Math.abs(Math.sin(elapsed * 2.0)) : 0.85;
    }
    // sky follows camera; village pastel sky when standing in Primary Village
    const inVillage = activeId === 'darkarea' && playerPos.x > 8 && playerPos.z > 6;
    if (skies[activeId]) {
      skies[activeId].position.copy(camera.position);
      skies[activeId].userData.uniforms.time.value = elapsed;
      skies[activeId].visible = !inVillage;
    }
    villageSky.position.copy(camera.position);
    villageSky.userData.uniforms.time.value = elapsed;
    villageSky.visible = inVillage;
    const theme = activeId === 'kingdom' ? null : THEMES[inVillage ? 'village' : activeId];
    return theme;
  }

  return { update, skies };
}
