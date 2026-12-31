import { MODEL_CREDITS, MODEL_CREDITS_NOTICE } from './model-credits.js';
// Verified Digimon lore for the in-game Kernel Nexus Archive & Host Computer profiles.
// Sources cited by name: Digimon Story: Time Stranger (11th Hour Gaming Part 1 transcript), Wikimon.

export const LORE_ENTRIES = [
  {
    title: 'Phase Electron Lifeforms',
    source: 'Digimon Story: Time Stranger (ADAMAS briefing)',
    body: 'In Digimon Story: Time Stranger, the secret organization ADAMAS classifies Digimon as "Phase Electron Lifeforms" — mysterious organisms often detected near network anomalies that the public mistakes for ghosts or monsters. A Digivice enables humans to interact with them directly.',
  },
  {
    title: 'Digicore — The Digital Heart & Soul',
    source: 'Wikimon (Digicore)',
    body: 'At the center of every Digimon lies its Digicore (computer kernel): a binary program and data structure that acts as heart, brain, and soul. In this world, every Digimon\'s AI Heart (traits, feelings, memory, relationships) represents its living Digicore.',
  },
  {
    title: 'Data Absorption & Loading',
    source: 'Digimon lore (Wikimon)',
    body: 'Because Digimon are made of data, defeating an opponent scatters fragments of their surface data. Your partner absorbs/loads a portion of that data after victory, strengthening its Digicore and accelerating evolution.',
  },
  {
    title: 'Death & Digi-Egg Rebirth (Primary Village)',
    source: 'Digimon lore (Wikimon)',
    body: 'When a Digimon\'s lifespan ends or its data unravels, it does not vanish forever: its scattered data reconfigures at the Primary Village (Village of Beginnings) inside the Dark Area / Rebirth Terminal as a fresh Digi-Egg carrying echoes of its past life.',
  },
  {
    title: 'Attributes & Type Triangle',
    source: 'Wikimon (Attribute)',
    body: 'Most Digimon belong to one of three primary Attributes — Vaccine, Virus, or Data (plus Free). They form a battle triangle: Vaccine beats Virus, Virus beats Data, and Data beats Vaccine (+25% edge / -20% against disadvantage).',
  },
  {
    title: 'Fields & Families',
    source: 'Digimon Pendulum / Wikimon',
    body: 'Digimon also belong to ecological Fields such as Nature Spirits, Deep Savers, Nightmare Soldiers, Wind Guardians, Metal Empire, Virus Busters, and Dragon\'s Roar — shaping which Digital World terminals they inhabit.',
  },
  {
    title: 'The Three Host Computers & Servers',
    source: 'Wikimon (Host Computer) & Digimon Story: Time Stranger',
    body: 'The Digital World spans multiple servers mirroring human networks, each administered by a supreme AI Host Computer: King Drasil / Yggdrasil (main Digital World, Royal Knights), Homeros (Digital World: Iliad, Olympos XII), and Kunlun (Digital World: Shambala, Tentei Hachibushu).',
  },
];

export const HOSTS = {
  king_drasil: {
    id: 'king_drasil',
    name: 'King Drasil_7D6',
    title: 'Supreme Host Computer — Kernel Nexus',
    terminal: 'hub',
    color: '#38bdf8',
    accent: '#f59e0b',
    greeting: 'Welcome to the Kernel Nexus, Tamer. I am King Drasil_7D6, Host Computer of the Yggdrasil System. All terminal gates converge here.',
    questions: [
      { id: 'kd1', q: 'Do you see Digimon as mere programs, or as living Phase Electron Lifeforms with hearts?', opts: [
        { t: 'Living beings with real hearts', bond: 10, reply: 'Wise. A Digicore is more than binary — it remembers kindness.' },
        { t: 'Partners who grow with me', bond: 8, reply: 'Mutual growth is the strongest protocol in any Digital World.' },
      ]},
      { id: 'kd2', q: 'Which server calls to you most today?', opts: [
        { t: 'Royal Kingdom (Yggdrasil)', bond: 5, reply: 'My avatar Yggdrasil and the Royal Knights await you at the castle keep.' },
        { t: 'Iliad (Homeros) or Shambala (Kunlun)', bond: 6, reply: 'Step through the glowing data-packet gates and greet my fellow Hosts.' },
      ]},
    ],
  },
  homeros: {
    id: 'homeros',
    name: 'Homeros',
    title: 'Host Computer — Digital World: Iliad (Olympos XII)',
    terminal: 'iliad',
    color: '#f59e0b',
    accent: '#38bdf8',
    greeting: 'Greetings, traveler from beyond the network. I am Homeros, Host Computer of Digital World: Iliad. Here, freedom and harmony guide the Olympos XII.',
    questions: [
      { id: 'hm1', q: 'In Iliad, we value harmony over rigid control. How do you guide your partner?', opts: [
        { t: 'With trust and curiosity', bond: 10, reply: 'Then Iliad welcomes you both. Let your partner\'s heart speak freely.' },
        { t: 'With steady training and care', bond: 8, reply: 'Discipline paired with warmth builds a radiant Digicore.' },
      ]},
    ],
  },
  kunlun: {
    id: 'kunlun',
    name: 'Kunlun',
    title: 'Host Computer — Digital World: Shambala (Tentei Hachibushu)',
    terminal: 'shambala',
    color: '#14b8a6',
    accent: '#fbbf24',
    greeting: 'You have ascended to Digital World: Shambala, Tamer. I am Kunlun, sovereign Host of the Eastern servers and commander of the Tentei Hachibushu.',
    questions: [
      { id: 'kl1', q: 'When your partner falls in battle, what does a true Tamer do?', opts: [
        { t: 'Learn, heal, and rise stronger', bond: 10, reply: 'Spoken with clarity. Data scatters, yet resolve endures.' },
        { t: 'Study the Attribute triangle', bond: 8, reply: 'Vaccine, Virus, Data — knowing the cycle is half of mastery.' },
      ]},
    ],
  },
};

LORE_ENTRIES.push({
  title: '3D Model Credits',
  source: 'rigmodels.com',
  body: MODEL_CREDITS_NOTICE + ' ' + MODEL_CREDITS.map((c) => c.name + ': ' + c.source).join(' | '),
  credits: true,
});
