import * as THREE from 'three';
import { buildTerrain, buildWater, getHeight } from './terrain.js';
import { buildWorld, pointLights, dynamicProps } from './world.js';
import { buildScatter, setScatterQuality, updateWind } from './scatter.js';
import { buildDragons, updateDragons } from './dragons.js';
import { buildSky, sky } from './sky.js';
import { createHUD } from './hud.js';
import { createInput } from './input.js';
import { createPlayer } from './player.js';
import { createGame } from './digi/game.js';
import { CASTLE } from './config.js';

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
const camera = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.3, 3200);

const toastEl = document.getElementById('toast');
const toastQ = [];
function toast(msg) {
  toastEl.textContent = msg; toastEl.style.opacity = 1;
  clearTimeout(toastEl._h); toastEl._h = setTimeout(() => (toastEl.style.opacity = 0), 4500);
}
window.showToast = toast;

// ---------- world (from the medieval world) ----------
scene.add(buildTerrain());
const water = buildWater(); scene.add(water);
buildWorld(scene);
buildScatter(scene);
const dragons = buildDragons(scene); // ambient danger circling the northern peaks
const skySys = buildSky(scene, renderer);
sky.dayLength = 1e9; // the Digimon engine's clock drives day/night

// ---------- player + game ----------
const input = createInput(renderer.domElement);
const player = createPlayer(scene, camera, input);
player.place(-14, 18, Math.atan2(CASTLE.x + 14, CASTLE.z - 18)); // on the road, facing the castle
const hud = createHUD(camera);
const game = createGame({ scene, camera, player, input, sky, isMobile, toast });

// ---------- quality ----------
let high = !isMobile;
function setQuality(h) {
  high = h;
  renderer.setPixelRatio(h ? Math.min(devicePixelRatio, 1.5) : Math.min(devicePixelRatio, 1) * (isMobile ? 0.85 : 0.75));
  const size = h ? 2048 : 1024;
  skySys.sun.shadow.mapSize.set(size, size);
  if (skySys.sun.shadow.map) { skySys.sun.shadow.map.dispose(); skySys.sun.shadow.map = null; }
  setScatterQuality(h, isMobile);
  scene.fog.far = h ? 1350 : (isMobile ? 600 : 850);
  document.getElementById('qualityBtn').textContent = '⚙ Quality: ' + (h ? 'HIGH' : 'LOW');
}
const qParam = new URLSearchParams(location.search).get('quality');
setQuality(qParam === 'high' ? true : qParam === 'low' ? false : high);
document.getElementById('qualityBtn').onclick = () => { setQuality(!high); toast('Quality ' + (high ? 'HIGH' : 'LOW')); };

input.onKey = (code) => {
  if (code === 'KeyQ') { setQuality(!high); toast('Quality ' + (high ? 'HIGH' : 'LOW')); }
  if (code === 'KeyM') { const m = document.getElementById('minimap'); m.style.display = m.style.display === 'none' ? 'block' : 'none'; }
  if (code === 'KeyH') { const h = document.getElementById('help'); h.style.display = h.style.display === 'none' ? 'block' : 'none'; }
};
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

// ---------- loop ----------
const clock = new THREE.Clock();
let elapsed = 0;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  elapsed += dt;
  player.update(dt);
  game.update(dt);
  skySys.update(dt, camera.position, pointLights);
  updateWind(elapsed);
  water.userData.update(elapsed);
  for (const d of dynamicProps) d.update(dt, elapsed);
  updateDragons(dt, elapsed);
  hud.update(dt, game.markers(), player.pos);
  renderer.render(scene, camera);
});
if (!qParam && !isMobile) setTimeout(() => { if (high && hud.fps > 0 && hud.fps < 28) { setQuality(false); toast('Switched to LOW quality for smoother play. Press Q for HIGH.'); } }, 6000);
loadingEl.style.display = 'none';
window.__world = { THREE, scene, camera, renderer, player, game, sky, getHeight, setQuality };
