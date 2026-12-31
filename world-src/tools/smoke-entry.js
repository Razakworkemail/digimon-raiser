// Node smoke test for the upgraded Multi-Terminal Digital World (no browser/WebGL needed)
import './fake-dom.js';
import * as THREE from 'three';
import rules from '../data/world-rules.json';
import { buildNetworkTerminals, TERMINAL_META, getTerminalGround } from '../js/terminals.js';
import { createInput } from '../js/input.js';
import { createPlayer } from '../js/player.js';
import { createGame } from '../js/digi/game.js';
import { DigimonAI } from '../js/ai/heart.js';
import { wilds } from '../js/digi/wild.js';
import { CASTLE } from '../js/config.js';

const log = (...a) => console.log('[SMOKE]', ...a);
const speciesCount = Object.keys(rules.species).length;
log('Loaded world-rules species:', speciesCount, 'starters:', rules.starters.length);
if (speciesCount < 300) throw new Error('Expected 300+ species, got ' + speciesCount);

// 1. Test DigimonAI faithful port
const gallant = new DigimonAI('Gallantmon', 'Holy Knight Digimon', { honor: 0.95, aggression: 0.25, loyalty: 0.9, curiosity: 0.4 });
gallant.memory.push({ event: 'Saw Omnimon walking near the castle gate', situation: 'patrol' });
const prompt = gallant.buildPrompt('A Tamer asked if you will protect the Digital World.');
if (!prompt.includes('You are Gallantmon, a Holy Knight Digimon.') || !prompt.includes('Saw Omnimon')) {
  throw new Error('DigimonAI.buildPrompt mismatch');
}
const reply = await gallant.speak('A Tamer asked if you will protect the Digital World.', async () => 'I swear by my lance to defend the Digital World.');
if (gallant.memory.length !== 2 || !gallant.memory[1].event.startsWith('Spoke:')) throw new Error('DigimonAI.speak memory log failed');
log('DigimonAI OK ->', reply);

// 2. Test Scene, POV Player, 5 Terminals, Hosts, Wilds, Battle, Away Sim
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(68, 1.6, 0.25, 2000);
const kingdomGroup = new THREE.Group();
scene.add(kingdomGroup);
const { terminals: netTerminals, makeGate } = buildNetworkTerminals(scene);
const kingdomGate = makeGate('hub', 'Return to Kernel Nexus', -26, 0, 26, '#38bdf8');
kingdomGroup.add(kingdomGate);

const canvas = document.createElement('canvas');
const input = createInput(canvas);
const player = createPlayer(scene, camera, input);
if (player.mode !== 'fp') throw new Error('Default POV should be first-person (fp)');
player.toggleView();
if (player.mode !== 'tp') throw new Error('toggleView to tp failed');
player.toggleView();

const toasts = [];
const sky = { timeOfDay: 0.5 };
const game = createGame({
  scene, camera, player, input, sky, isMobile: false,
  toast: (m) => toasts.push(m),
  switchTerminal: (id) => {
    player.setTerrainContext({ getGround: (x, z) => getTerminalGround(id, x, z), colliders: false, half: TERMINAL_META[id].half });
  },
  netTerminals, kingdomGroup, kingdomGate,
});

game.startWorldForTest();
for (const tid of ['hub', 'kingdom', 'iliad', 'shambala', 'darkarea']) {
  game.enterTerminal(tid, true);
  game.update(0.1);
  log(`Terminal ${tid}: wilds=${wilds.length}, playerPos=(${player.pos.x.toFixed(1)},${player.pos.z.toFixed(1)})`);
  if (wilds.length < 5) throw new Error('Too few wilds in ' + tid);
}

// Simulate away world
game.worldSim.state.lastVisitAt = Date.now() - 45 * 60000;
const away = game.worldSim.simulateAway();
log('Away sim events:', away?.events?.length, away?.events?.[0]);
if (!away || away.events.length < 2) throw new Error('Away simulation failed');

// Save check
game.save();
const savedLen = (localStorage.getItem('digimon-world-save-v1') || '').length;
log('Saved bytes:', savedLen);
if (savedLen < 200) throw new Error('Save payload too small');

log('ALL SMOKE CHECKS PASSED!');
process.exit(0);
