import * as THREE from 'three';
import { buildTerrain, buildWater, getGroundHeight } from './terrain.js';
import { buildWorld, pointLights, dynamicProps } from './world.js';
import { buildScatter, setScatterQuality, updateWind, cullGrass } from './scatter.js';
import { buildDragons, updateDragons } from './dragons.js';
import { buildSky, sky } from './sky.js';
import { createHUD } from './hud.js';
import { createInput } from './input.js';
import { createPlayer } from './player.js';
import { buildNetworkTerminals, TERMINAL_META, getTerminalGround } from './terminals.js';
import { createGame } from './digi/game.js';
import { CASTLE } from './config.js';
import { decorateTerminals } from './ambience.js';
import { buildLandscapes } from './landscape.js';

const isMobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
document.body.classList.toggle('touch', isMobile);
const loadingEl = document.getElementById('loading');

const renderer = new THREE.WebGLRenderer({ antialias: !isMobile, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = !isMobile;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.25, 2800);

const toastEl = document.getElementById('toast');
function toast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.style.opacity = 1;
  clearTimeout(toastEl._h);
  toastEl._h = setTimeout(() => (toastEl.style.opacity = 0), 4200);
}
window.showToast = toast;

// ---------- Royal Kingdom (existing medieval world inside a toggleable group) ----------
const kingdomGroup = new THREE.Group();
kingdomGroup.add(buildTerrain(isMobile));
const water = buildWater();
kingdomGroup.add(water);
buildWorld(kingdomGroup);
buildScatter(kingdomGroup);
const dragons = buildDragons(kingdomGroup);
kingdomGroup.visible = false;
scene.add(kingdomGroup);

const skySys = buildSky(scene, renderer);
sky.dayLength = 1e9;

// ---------- Network Terminals (Hub, Iliad, Shambala, Dark Area) ----------
const { terminals: netTerminals, updateTerminals, makeGate } = buildNetworkTerminals(scene);
const ambience = decorateTerminals(netTerminals, { isMobile });
const landscapes = buildLandscapes({ scene, netTerminals, kingdomGroup, isMobile });
// Lighting depth for the network terminals
const netSun = new THREE.DirectionalLight(0xdbeafe, 1.1);
netSun.position.set(40, 80, 30);
scene.add(netSun);
const netRim = new THREE.PointLight(0x38bdf8, 60, 90, 1.6);
netRim.position.set(0, 12, -10);
scene.add(netRim);

// Add Return Gate inside Royal Kingdom near the road
const kgY = getGroundHeight(-26, 26);
const kingdomGate = makeGate('hub', 'Return to Kernel Nexus', -26, kgY, 26, '#38bdf8');
kingdomGroup.add(kingdomGate);

// Ambient light for network terminals
const netAmbient = new THREE.HemisphereLight(0x88ccff, 0x102035, 0.9);
scene.add(netAmbient);

const input = createInput(renderer.domElement);
const player = createPlayer(scene, camera, input);
const hud = createHUD(camera);

let activeTerminal = 'hub';
function switchTerminal(id) {
  activeTerminal = TERMINAL_META[id] ? id : 'hub';
  kingdomGroup.visible = activeTerminal === 'kingdom';
  for (const [tid, tObj] of Object.entries(netTerminals)) {
    tObj.root.visible = tid === activeTerminal;
  }
  const meta = TERMINAL_META[activeTerminal];
  player.setTerrainContext({
    getGround: (x, z) => getTerminalGround(activeTerminal, x, z),
    colliders: activeTerminal === 'kingdom',
    half: meta.half,
  });
  if (skySys.group) skySys.group.visible = (activeTerminal === 'kingdom');
  const mm = document.getElementById('minimap');
  if (mm) mm.style.display = activeTerminal === 'kingdom' ? 'block' : 'none';
  if (activeTerminal === 'kingdom') {
    netAmbient.intensity = 0.25;
    if (scene.fog) scene.fog.far = isMobile ? 600 : 1200;
  } else {
    netAmbient.intensity = 1.1;
    netAmbient.color.setHex(meta.ambient || 0x88ccff);
    scene.background = new THREE.Color(meta.skyTop || 0x06101f);
    renderer.setClearColor(meta.skyTop || 0x06101f);
    if (scene.fog) {
      scene.fog.color.setHex(meta.fogColor || 0x0b1d35);
      scene.fog.far = meta.fogFar || 250;
    }
  }
}

const game = createGame({
  scene, camera, player, input, sky, isMobile, toast,
  switchTerminal, netTerminals, kingdomGroup, kingdomGate,
});

// ---------- Quality ----------
let high = !isMobile;
function setQuality(h) {
  high = h;
  renderer.setPixelRatio(h ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 1) * (isMobile ? 0.85 : 0.75));
  const size = h ? 2048 : 1024;
  skySys.sun.shadow.mapSize.set(size, size);
  if (skySys.sun.shadow.map) { skySys.sun.shadow.map.dispose(); skySys.sun.shadow.map = null; }
  setScatterQuality(h, isMobile);
  const qBtn = document.getElementById('qualityBtn');
  if (qBtn) qBtn.textContent = '' + (h ? 'HIGH' : 'LOW');
}
const qParam = new URLSearchParams(location.search).get('quality');
setQuality(qParam === 'high' ? true : qParam === 'low' ? false : high);
const qBtnEl = document.getElementById('qualityBtn');
if (qBtnEl) qBtnEl.onclick = () => { setQuality(!high); toast('Quality: ' + (high ? 'HIGH' : 'LOW')); };

input.onKey = (code) => {
  if (code === 'KeyV') { const m = player.toggleView(); toast(m === 'fp' ? 'First-Person POV' : 'Third-Person View'); }
  if (code === 'KeyQ') { setQuality(!high); toast('Quality: ' + (high ? 'HIGH' : 'LOW')); }
  if (code === 'KeyM') { const m = document.getElementById('minimap'); if (m) m.style.display = m.style.display === 'none' ? 'block' : 'none'; }
  if (code === 'KeyH') { const h = document.getElementById('help'); if (h) h.style.display = h.style.display === 'none' ? 'block' : 'none'; }
  if (code === 'Escape') {
    if (game.closeTopUI) game.closeTopUI();
    else { const mo = document.getElementById('modalOverlay'); if (mo && mo.style.display === 'flex') mo.style.display = 'none'; }
  }
};

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

if (loadingEl) loadingEl.style.display = 'none';

// ---------- Main Render Loop ----------
const clock = new THREE.Clock();
let elapsed = 0;
renderer.setAnimationLoop(() => { if (window.__freeze) { renderer.render(scene, camera); return; }
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  player.update(dt);
  game.update(dt);
  if (activeTerminal === 'kingdom') {
    skySys.update(dt, camera.position, pointLights);
    updateWind(elapsed);
    cullGrass(player.pos.x, player.pos.z);
    water.userData.update(elapsed);
    updateDragons(dragons, dt, elapsed);
    for (const p of dynamicProps) if (p.update) p.update(elapsed, dt);
    if (kingdomGate) kingdomGate.userData.torus.rotation.z += dt * 0.7;
  } else {
    updateTerminals(dt, elapsed, activeTerminal);
    ambience.update(dt, elapsed, activeTerminal, player.pos);
  }
  {
    const theme = landscapes.update(dt, activeTerminal, player.pos, camera);
    if (theme && scene.fog) {
      scene.fog.color.setHex(theme.fog);
      scene.fog.near = 40;
      scene.fog.far = isMobile && !high ? Math.min(theme.fogFar, 300) : theme.fogFar;
      renderer.setClearColor(theme.fog);
    }
  }
  netSun.visible = activeTerminal !== 'kingdom';
  netRim.visible = activeTerminal !== 'kingdom';
  hud.update(dt, player.pos, player.yaw);
  renderer.render(scene, camera);
});

window.__dbg = { scene, camera, player };
