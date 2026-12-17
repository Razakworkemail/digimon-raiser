// Node smoke test with a fake DOM (no WebGL): builds the world, starts a game, walks around, battles, talks.
import './fake-dom.js';
import * as THREE from 'three';
import { buildTerrain, getHeight } from '../js/terrain.js';
import { buildWorld } from '../js/world.js';
import { buildScatter, setScatterQuality } from '../js/scatter.js';
import { buildDragons, updateDragons } from '../js/dragons.js';
import { buildSky, sky } from '../js/sky.js';
import { createInput } from '../js/input.js';
import { createPlayer } from '../js/player.js';
import { createGame } from '../js/digi/game.js';
import { wilds } from '../js/digi/wild.js';
import { CASTLE } from '../js/config.js';

const log = (...a) => console.log(...a);
const scene = new THREE.Scene();
scene.add(buildTerrain()); buildWorld(scene); buildScatter(scene); setScatterQuality(false, true); buildDragons(scene);
const fakeRenderer = { setClearColor() {}, domElement: document.createElement('canvas') };
const skySys = buildSky(scene, fakeRenderer);
const camera = new THREE.PerspectiveCamera(65, 1, 0.3, 3000);
const input = createInput(document.createElement('canvas'));
const player = createPlayer(scene, camera, input);
player.place(-14, 18, 0);
const toasts = [];
const game = createGame({ scene, camera, player, input, sky, isMobile: true, toast: (m) => toasts.push(m) });
log('wilds spawned:', wilds.length, 'peak:', wilds.filter(w => w.zone === 'peak').length, 'stages:', [...new Set(wilds.map(w => w.stage))].join(','));
const $ = (id) => document.getElementById(id);
$('eggV1').onclick();
log('egg screen hidden:', $('eggScreen').style.display, '| hud name:', $('hudName').textContent);

let now = Date.now(); Date.now = () => now;
function run(sec, fn) { for (let i = 0; i < sec * 20; i++) { now += 50; fn && fn(i); player.update(0.05); game.update(0.05); skySys.update(0.05, camera.position, []); updateDragons(0.05, i * 0.05); camera.updateMatrixWorld(); } }
// walk forward 5 s
input.keys.KeyW = true; run(5); input.keys.KeyW = false;
log('player moved to', player.pos.x.toFixed(1), player.pos.z.toFixed(1), 'y', player.pos.y.toFixed(1));
run(2);
log('after 7s: clock', game.engine.getStatus().clock, 'stage', game.engine.getStatus().stageName, 'sky.time', sky.time.toFixed(3));
// care buttons
for (const a of ['feedMeat', 'feedVitamin', 'clean', 'praise', 'play', 'scold', 'lights', 'medicine']) document.querySelectorAll('[data-act]').find(b => b.dataset.act === a).click();
log('care toasts:', toasts.slice(-8).join(' | '));
// fast forward to Child by stage minutes
const st = game.engine.getState(); st.species = 'agumon'; st.stageMinutes = 0; game.engine.load({ state: st });
run(1.1);
log('partner now', game.engine.getStatus().name);
// battle: teleport next to a wild
const w = wilds.find(x => x.state === 'wander');
player.place(w.pos.x + 2, w.pos.z, 0); run(0.2);
log('prompt:', $('prompt').textContent);
input.onInteract();
log('battle overlay:', $('battle').style.display, $('bFoeName').textContent);
await new Promise(r => setTimeout(r, 1600));
log('battle result:', $('bResult').innerHTML.replace(/<[^>]+>/g, ' '));
$('bClose').onclick();
// Yggdrasil
player.place(CASTLE.x, CASTLE.z + 9, Math.PI); run(0.2);
log('prompt at castle:', $('prompt').textContent);
input.onInteract();
log('dialog:', $('dialog').style.display, '|', $('dlgName').textContent, ':', $('dlgText').textContent);
let guard = 0;
while ($('dialog').style.display === 'flex' && guard++ < 10) { const b = $('dlgButtons').children[0]; log('  ->', $('dlgText').textContent.slice(0, 90), '[', $('dlgButtons').children.map(c => c.textContent).join(' / '), ']'); b.click(); }
input.onInteract(); // second talk (may ask a question)
guard = 0;
while ($('dialog').style.display === 'flex' && guard++ < 10) { log('  ->', $('dlgText').textContent.slice(0, 90), '[', $('dlgButtons').children.map(c => c.textContent).join(' / '), ']'); $('dlgButtons').children[0].click(); }
// knight
player.place(-8.2, CASTLE.z + CASTLE.half + 7, 0); run(0.2);
log('knight prompt:', $('prompt').textContent); input.onInteract(); log('knight says:', $('dlgText').textContent); $('dlgButtons').children[0].click();
// status panel + spontaneous question
document.querySelectorAll('[data-act]').find(b => b.dataset.act === 'status').click();
log('status panel has evolutions:', /Possible evolutions/.test($('statusBody').innerHTML), 'chars', $('statusBody').innerHTML.length);
$('statusClose').onclick();
const s2 = game.engine.getState(); game.save();
log('saved bytes:', (localStorage.getItem('digimon-world-save-v1') || '').length);
// run 3 game-minutes of wild AI incl. fights
player.place(0, 150, 0);
run(60);
log('wild states:', JSON.stringify(wilds.reduce((a, w) => (a[w.state] = (a[w.state] || 0) + 1, a), {})));
log('spontaneous dialog opened?', $('dialog').style.display, $('dlgText').textContent.slice(0, 80));
log('toasts total', toasts.length, 'last:', toasts.slice(-4).join(' | '));
log('SMOKE OK');
process.exit(0);
