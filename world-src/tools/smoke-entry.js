// Node smoke test for the upgraded Multi-Terminal Digital World (no browser/WebGL needed)
import './fake-dom.js';
import * as THREE from 'three';
import rules from '../data/world-rules.json';
import { buildNetworkTerminals, TERMINAL_META, getTerminalGround } from '../js/terminals.js';
import { createInput } from '../js/input.js';
import { createPlayer } from '../js/player.js';
import { createGame } from '../js/digi/game.js';
import { DigimonAI, chatWithHeart, createSpeechEngine } from '../js/ai/heart.js';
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

// 3. Typed dialogue: Enter and Send must both produce and remember a reply.
{
  const el = (id) => document.getElementById(id);
  const assert = (ok, message) => { if (!ok) throw new Error('Chat smoke: ' + message); };
  const sendTyped = async (question, viaEnter = false) => {
    const inputEl = el('dlgChatInput');
    inputEl.value = question;
    let pending;
    if (viaEnter) {
      inputEl.onkeydown({ key: 'Enter', code: 'Enter', preventDefault() {}, stopPropagation() {} });
    } else pending = el('dlgChatSend').onclick();
    assert(el('dlgText').textContent.includes('thinking'), 'missing thinking indicator');
    if (pending) await pending;
    else {
      for (let i = 0; i < 100 && el('dlgText').textContent.includes('thinking'); i++) await new Promise((r) => setTimeout(r, 20));
    }
    const answer = el('dlgText').textContent;
    assert(answer && answer.trim() && !answer.includes('thinking'), 'no reply to: ' + question);
    return answer;
  };

  for (const id of ['king_drasil', 'homeros', 'kunlun']) {
    game.chatTest.talkToHost(id);
    const who = await sendTyped('Who are you?', true);
    const host = game.chatTest.hosts[id];
    assert(who.includes(host.name), id + ' did not introduce itself: ' + who);
  }
  game.chatTest.talkToYggdrasil();
  const evo = await sendTyped('What is Digivolution?');
  assert(/Digivolution/i.test(evo), 'Yggdrasil did not explain Digivolution: ' + evo);
  await sendTyped('I like collecting trading cards');
  const remembered = await sendTyped('Do you remember what I told you about trading cards?', true);
  assert(remembered.includes('trading cards'), 'past answer was not remembered: ' + remembered);

  for (const speaker of [game.partnerAI, wilds[0].ai, game.chatTest.mirei, game.chatTest.ange]) {
    const answer = await chatWithHeart(speaker, 'Why do purple comets shine?', game.speech, { tamer: 'RG' });
    assert(answer && /comets|purple/.test(answer), speaker.name + ' gave no relevant reply: ' + answer);
    const last = speaker.memory[speaker.memory.length - 1];
    assert(last.chat && last.chat.user === 'Why do purple comets shine?' && last.chat.reply === answer, speaker.name + ' did not remember exchange');
  }

  // An unresponsive Ollama backend must fall back quickly.
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = () => new Promise(() => {});
    const stalled = createSpeechEngine();
    stalled.cfg.mode = 'ollama';
    const started = Date.now();
    const answer = await chatWithHeart(game.chatTest.mirei, 'Who are you?', stalled, { tamer: 'RG' });
    assert(answer.includes('Mirei') && Date.now() - started < 3500, 'Ollama timeout fallback failed: ' + answer);
  } finally {
    if (originalFetch) globalThis.fetch = originalFetch; else delete globalThis.fetch;
  }
  log('Typed chat replies OK ->', 'hosts, Yggdrasil, Digimon, Mirei, memory and timeout fallback');
}

game.save();
log('ALL SMOKE CHECKS PASSED!');
process.exit(0);
