// Main story: "The Silence of Primary Village".
// Data-driven chapters + steps, cutscene player (letterbox, portraits, camera focus, tap/skip),
// Story Journal panel, objective tracker + compass hint, story marker beacon, gate seals.
// Progress is saved inside the existing save (payload.story).
import * as THREE from 'three';
import { spriteURL } from './billboards.js';
import { ASSETS } from '../assets.gen.js';

export const STORY_TITLE = 'The Silence of Primary Village';

// ---------- Cast ----------
export const CAST = {
  narrator:   { name: 'Narrator', color: '#94a3b8' },
  partner:    { name: 'Partner', color: '#fde68a', partner: true },
  king_drasil:{ name: 'King Drasil_7D6', color: '#38bdf8', glyph: 'KD' },
  yggdrasil:  { name: 'Yggdrasil', color: '#fef08a', ygg: true },
  homeros:    { name: 'Homeros', color: '#fbbf24', glyph: 'HO' },
  kunlun:     { name: 'Kunlun', color: '#5eead4', glyph: 'KU' },
  mirei:      { name: 'Mirei Mikagura', color: '#c4b5fd', glyph: 'M' },
  angewomon:  { name: 'Angewomon', color: '#bae6fd', sprite: 'angewomon' },
  ladydevimon:{ name: 'LadyDevimon', color: '#fdba74', sprite: 'lady_devimon' },
  gallantmon: { name: 'Gallantmon', color: '#fca5a5', sprite: 'gallantmon' },
  gazimon:    { name: 'Gazimon', color: '#d8b4fe', sprite: 'gazimon' },
  echo:       { name: 'The Null Echo', color: '#f87171', glyph: 'Ø' },
  egg:        { name: 'A fading Digi-Egg', color: '#fef3c7', glyph: '🥚' },
};

// Places used by steps and camera focus: { terminal, x, z }
export const PLACES = {
  king_drasil: { terminal: 'hub', x: 0, z: -10, label: 'King Drasil_7D6' },
  mirei:       { terminal: 'hub', x: -11, z: 10, label: 'Mirei Mikagura' },
  archive:     { terminal: 'hub', x: 11, z: 6, label: 'Lore Archive' },
  gate_kingdom:{ terminal: 'hub', x: 0, z: -34, label: 'Royal Kingdom gate' },
  gate_iliad:  { terminal: 'hub', x: 32, z: -4, label: 'Iliad gate' },
  gate_shambala:{ terminal: 'hub', x: -32, z: -4, label: 'Shambala gate' },
  gate_dark:   { terminal: 'hub', x: 0, z: 42, label: 'Dark Area gate' },
  yggdrasil:   { terminal: 'kingdom', x: 0, z: -88, label: 'Yggdrasil' },
  gallantmon:  { terminal: 'kingdom', x: -8.2, z: -51, label: 'Gallantmon' },
  homeros:     { terminal: 'iliad', x: 0, z: -30, label: 'Homeros' },
  kunlun:      { terminal: 'shambala', x: 0, z: -34, label: 'Kunlun' },
  village:     { terminal: 'darkarea', x: 24, z: 18, label: 'Primary Village' },
  gazimon:     { terminal: 'darkarea', x: 9, z: 9, label: 'Corrupted Gazimon' },
  echo:        { terminal: 'darkarea', x: -30, z: -26, label: 'The Null Echo' },
  partner:     { terminal: '*', x: 0, z: 0, label: 'your partner' },
};

const L = (who, text, focus) => ({ who, text, focus });

// ---------- Chapters ----------
// Step types: talk (interact with NPC), goto (arrive within radius), scene (auto cutscene), choice.
export const CHAPTERS = [
  {
    id: 1, title: 'Chapter 1 — A Welcome With No Eggs',
    goal: 'Find out why Primary Village has gone silent.',
    unlocks: [],
    reward: 'Royal Kingdom, Iliad and Shambala gates open for the story · +6 bond',
    steps: [
      { id: 'c1_drasil', type: 'talk', target: 'king_drasil', text: 'Speak with King Drasil_7D6 in the Kernel Nexus.', scene: 'c1_drasil' },
      { id: 'c1_mirei', type: 'talk', target: 'mirei', text: 'Ask Mirei Mikagura what she knows.', scene: 'c1_mirei' },
      { id: 'c1_archive', type: 'talk', target: 'archive', text: 'Search the Lore Archive for records of lost Digicores.', scene: 'c1_archive' },
      { id: 'c1_report', type: 'talk', target: 'king_drasil', text: 'Bring what you found back to King Drasil_7D6.', scene: 'c1_end' },
    ],
  },
  {
    id: 2, title: 'Chapter 2 — Three Hosts, Three Answers',
    goal: 'Hear how each host would face the silence, then choose whom to stand with.',
    unlocks: ['kingdom', 'iliad', 'shambala'],
    reward: 'Dark Area gate opens · a host ally · +8 bond',
    steps: [
      { id: 'c2_ygg', type: 'talk', target: 'yggdrasil', text: 'Ask Yggdrasil at the Royal Kingdom castle.', scene: 'c2_ygg' },
      { id: 'c2_homeros', type: 'talk', target: 'homeros', text: 'Hear Homeros in Iliad.', scene: 'c2_homeros' },
      { id: 'c2_kunlun', type: 'talk', target: 'kunlun', text: 'Hear Kunlun in Shambala.', scene: 'c2_kunlun' },
      { id: 'c2_choose', type: 'talk', target: 'king_drasil', text: 'Return to King Drasil_7D6 and choose your side.', scene: 'c2_council' },
    ],
  },
  {
    id: 3, title: 'Chapter 3 — The Cradle That Would Not Open',
    goal: 'Reach Primary Village and decide the fate of a corrupted Digimon.',
    unlocks: ['darkarea'],
    reward: 'Evolution boost: +40% Data Load · +8 bond',
    steps: [
      { id: 'c3_village', type: 'goto', target: 'village', radius: 14, text: 'Travel to Primary Village (Dark Area terminal).', scene: 'c3_village' },
      { id: 'c3_gazi', type: 'talk', target: 'gazimon', text: 'Find the corrupted Gazimon near Primary Village.', scene: 'c3_gazimon' },
    ],
  },
  {
    id: 4, title: 'Chapter 4 — Mirei\'s Secret',
    goal: 'Learn where the corruption came from, and survive the dark turn.',
    unlocks: ['darkarea'],
    reward: 'The truth about the Null Echo · +6 bond',
    steps: [
      { id: 'c4_mirei', type: 'talk', target: 'mirei', text: 'Confront Mirei in the Kernel Nexus.', scene: 'c4_mirei' },
      { id: 'c4_partner', type: 'talk', target: 'partner', text: 'Stay with your partner.', scene: 'c4_dark' },
    ],
  },
  {
    id: 5, title: 'Chapter 5 — The Heart That Remembers',
    goal: 'Face the Null Echo in the Dark Area.',
    unlocks: ['darkarea'],
    reward: 'Your partner digivolves · Primary Village sings again',
    steps: [
      { id: 'c5_echo', type: 'goto', target: 'echo', radius: 16, text: 'Go to the broken server spires in the Dark Area.', scene: 'c5_climax' },
    ],
  },
  {
    id: 6, title: 'Epilogue — Eggs Sing Again',
    goal: 'See Primary Village reborn.',
    unlocks: ['darkarea'],
    reward: 'Story complete · title: Keeper of the Village',
    steps: [
      { id: 'ep_village', type: 'goto', target: 'village', radius: 14, text: 'Return to Primary Village.', scene: 'epilogue' },
    ],
  },
];

// ---------- Scenes ----------
// Each scene: lines[], optional choices at the end, onEnd key handled by the story engine.
export const SCENES = {
  intro: { title: 'Prologue', lines: [
    L('narrator', 'A Digivice gate opens. Light folds around you, and you step into the Kernel Nexus.'),
    L('partner', 'Whoa... so this is the Digital World? It smells like lightning!', 'partner'),
    L('king_drasil', 'Welcome, Tamer. I am King Drasil_7D6, host of the Yggdrasil system.', 'king_drasil'),
    L('king_drasil', 'You arrive at a quiet hour. Too quiet.'),
    L('king_drasil', 'Primary Village has received no Digi-Eggs. Scattered Digicores are vanishing before they can be reborn.'),
    L('partner', 'Vanishing? But eggs are how Digimon come back...', 'partner'),
    L('king_drasil', 'Come and speak with me, Tamer. I would hear what a new heart makes of this silence.', 'king_drasil'),
  ] },

  c1_drasil: { lines: [
    L('king_drasil', 'You came. Good. Listen closely.', 'king_drasil'),
    L('king_drasil', 'When a Digimon falls, its Digicore scatters. That data drifts to Primary Village and becomes a Digi-Egg.'),
    L('king_drasil', 'For seven cycles, none have arrived. The data leaves the Dark Area... and is deleted on the way.'),
    L('partner', 'So if someone loses a fight, they might never come back?', 'partner'),
    L('king_drasil', 'Yes. No rebirth means no second chance. That is a wound in the world itself.'),
    L('king_drasil', 'The researcher Mirei watches the spaces between servers. Ask her. Then search the Lore Archive.'),
  ] },
  c1_mirei: { lines: [
    L('mirei', 'A new Tamer. And a partner whose waveform is unusually clear.', 'mirei'),
    L('partner', 'Hi! Are you a Digimon too?', 'partner'),
    L('mirei', 'No. I am... between things. Angewomon and LadyDevimon keep me anchored here.'),
    L('mirei', 'You want to know about the missing eggs. I have watched the streams from the Dark Area.'),
    L('mirei', 'The data is not fading. It is being erased. Cleanly. Precisely.'),
    L('mirei', 'Nature is never that precise.'),
    L('angewomon', 'Mirei... should we tell them?', 'mirei'),
    L('mirei', 'Not yet. Go to the Archive, Tamer. Some records were never meant to be read aloud.'),
  ] },
  c1_archive: { lines: [
    L('narrator', 'The Lore Archive hums. Old records scroll past: Digicores, rebirth, the Village of Beginnings.', 'archive'),
    L('narrator', 'One entry is corrupted. Only a few words survive.'),
    L('narrator', '"...THRESHOLD ... DELETION PROTOCOL ... HUMAN-SIDE RELAY ..."'),
    L('partner', 'Human-side? That means... your world?', 'partner'),
    L('narrator', 'The entry ends with a single symbol: a circle with a line through it. Ø.'),
  ] },
  c1_end: { lines: [
    L('king_drasil', '"Human-side relay." I had hoped the Archive would not say that.', 'king_drasil'),
    L('king_drasil', 'The other hosts must be consulted. Yggdrasil in the Royal Kingdom. Homeros in Iliad. Kunlun in Shambala.'),
    L('king_drasil', 'Their gates are open to you now. Hear them all before you judge.'),
    L('partner', 'We can do that. Right, Tamer?', 'partner'),
  ] },

  c2_ygg: { lines: [
    L('yggdrasil', 'So you are the Tamer King Drasil spoke of. Welcome to my kingdom.', 'yggdrasil'),
    L('yggdrasil', 'I have felt the silence too. The Royal Knights patrol farther each night, and find fewer Digimon returning.'),
    L('gallantmon', 'My lady, the road to Primary Village is dark. Nothing comes back along it.', 'gallantmon'),
    L('yggdrasil', 'King Drasil would seal the Dark Area and delete what is corrupted. He calls it protection.'),
    L('yggdrasil', 'I call it fear. But fear is not always wrong.'),
    L('yggdrasil', 'Hear Homeros and Kunlun. Then choose with your own heart, not with anyone\'s crown.'),
  ] },
  c2_homeros: { lines: [
    L('homeros', 'A Tamer from the Kernel. Iliad welcomes those who seek harmony.', 'homeros'),
    L('homeros', 'But harmony is not the same as waiting. Something is killing the unborn. We should fight it.'),
    L('homeros', 'The Olympos XII stand ready. Give us a Tamer who will lead the charge.'),
    L('partner', 'Fight it? But we don\'t even know what "it" is...', 'partner'),
    L('homeros', 'Then we will learn its shape by striking it. Stand with Iliad, and we will not let the eggs die quietly.'),
  ] },
  c2_kunlun: { lines: [
    L('kunlun', 'You climbed far to reach Shambala, Tamer. Sit. Breathe.', 'kunlun'),
    L('kunlun', 'Deletion and battle are both answers of force. Force against a wound only deepens it.'),
    L('kunlun', 'The Dark Area is part of this world. Its corruption is a sickness, not an enemy to erase.'),
    L('kunlun', 'Find the balance. Heal what can be healed. The Tentei Hachibushu will guard the path.'),
    L('partner', 'Heal it... I like that better than deleting.', 'partner'),
  ] },
  c2_council: { lines: [
    L('king_drasil', 'You have heard them. Now the Kernel must decide, and I will not decide alone.', 'king_drasil'),
    L('king_drasil', 'My own judgment stands: quarantine the Dark Area. Delete the corrupted before the silence spreads.'),
    L('partner', 'Whatever you choose... I\'ll be right beside you.', 'partner'),
  ], choices: [
    { t: 'Side with King Drasil: quarantine and delete', flag: 'side', value: 'drasil' },
    { t: 'Side with Homeros: fight the corruption', flag: 'side', value: 'homeros' },
    { t: 'Side with Kunlun: restore balance', flag: 'side', value: 'kunlun' },
  ], after: {
    drasil: [ L('king_drasil', 'A careful choice. The Dark Area gate is open. Go to Primary Village, and see what waits there.'), L('partner', 'Delete them...? Okay. I trust you. But let\'s look first.', 'partner') ],
    homeros: [ L('king_drasil', 'You choose the sword. Homeros will be pleased. The Dark Area gate is open. Go to Primary Village.'), L('partner', 'We\'ll fight together! I\'m not scared. ...Maybe a little.', 'partner') ],
    kunlun: [ L('king_drasil', 'Balance. Kunlun\'s way. I do not agree, but I will watch. The Dark Area gate is open. Go to Primary Village.'), L('partner', 'We\'ll help them. I know we can.', 'partner') ],
  } },

  c3_village: { lines: [
    L('narrator', 'Primary Village is soft and pastel, but the cradles are empty. No eggs float above the pad.', 'village'),
    L('egg', 'A single Digi-Egg flickers at the edge of the village, half transparent.', 'village'),
    L('partner', 'Look... that egg is disappearing!', 'partner'),
    L('narrator', 'The egg steadies for a moment, as if it heard you. Then it flickers again.'),
    L('gazimon', 'From the shadows near the village, something growls... and then whimpers.', 'gazimon'),
  ] },
  c3_gazimon: { lines: [
    L('gazimon', 'Stay back! I... I didn\'t eat them! I didn\'t!', 'gazimon'),
    L('gazimon', 'The black noise came. It ate the eggs\' light. Then it got inside me.'),
    L('partner', 'It\'s shaking. Tamer, I think it\'s scared.', 'partner'),
    L('gazimon', 'If the Kernel finds me, they\'ll delete me. Please... I just want to go home.'),
  ], choices: [
    { t: 'Save Gazimon: share your partner\'s data to purify it', flag: 'fate', value: 'saved' },
    { t: 'Delete Gazimon, as the quarantine demands', flag: 'fate', value: 'deleted' },
  ], after: {
    saved: [
      L('partner', 'Here. Take some of my data. You\'re not alone.', 'partner'),
      L('gazimon', 'It\'s... warm. The noise is leaving. Thank you. Thank you!', 'gazimon'),
      L('gazimon', 'Before it left, I heard it speak. A woman\'s voice. It said... "Mirei\'s relay."'),
      L('narrator', 'Something small falls from Gazimon\'s claws: a shard of data marked with the Ø symbol.'),
    ],
    deleted: [
      L('narrator', 'You give the order. The corrupted data breaks apart into silent fragments.', 'gazimon'),
      L('gazimon', 'I... just wanted... to go home...', 'gazimon'),
      L('partner', 'Tamer... did we have to?', 'partner'),
      L('narrator', 'Among the fragments lies a shard of data marked with the Ø symbol. A faint voice clings to it: "Mirei\'s relay."'),
    ],
  } },

  c4_mirei: { lines: [
    L('mirei', 'You found a shard. Then you already know part of it.', 'mirei'),
    L('mirei', 'I was a researcher for the GIGO Company, in a place called Threshold. We studied Digimon from the human side.'),
    L('mirei', 'My team built a relay to copy Digicores. To understand life by duplicating it.'),
    L('mirei', 'The copies were empty. And empty things are hungry. The failed relay began deleting real Digicores to fill itself.'),
    L('ladydevimon', 'She has carried this alone for a long time.', 'mirei'),
    L('mirei', 'I call it the Null Echo. It hides in the Dark Area, and it is drawn to bright Digicores. To bonds.'),
    L('mirei', 'I am sorry. I should have told you sooner.'),
  ] },
  c4_dark: { lines: [
    L('narrator', 'The Kernel lights dim. A cold ripple passes through the Nexus.'),
    L('echo', 'Ø ... bright ... core ... found ...', 'partner'),
    L('partner', 'Tamer?! Something\'s pulling at me! It\'s cold!', 'partner'),
    L('angewomon', 'Hold on! LadyDevimon, the anchor!', 'mirei'),
    L('narrator', 'Your partner\'s body flickers, lines of data peeling away toward the Dark Area.'),
    L('partner', 'I can\'t... remember... your voice...', 'partner'),
    L('narrator', 'You grab hold. You say your partner\'s name, again and again.'),
    L('partner', '...Tamer? I remember. I remember you.', 'partner'),
    L('mirei', 'Your bond pulled it back. But the Echo has tasted it now. It will try again, in the Dark Area.', 'mirei'),
    L('partner', 'Then let\'s go find it. Before it takes someone who can\'t hold on.', 'partner'),
  ] },

  c5_climax: { lines: [
    L('narrator', 'Among the broken server spires, the air is full of Ø symbols. The Null Echo rises like a hole in the world.', 'echo'),
    L('echo', 'Empty ... fill ... bright core ...', 'echo'),
    L('partner', 'You won\'t take anyone else!', 'partner'),
    L('narrator', 'The Echo strikes. Your partner\'s data begins to scatter.'),
  ], branch: 'climax' },

  epilogue: { lines: [
    L('narrator', 'Primary Village is full of light. Digi-Eggs float above the cradles again, humming softly.', 'village'),
    L('king_drasil', 'The streams are flowing. Rebirth has returned.', 'village'),
    L('partner', 'Listen! The eggs are singing!', 'partner'),
  ], branch: 'epilogue' },
};
