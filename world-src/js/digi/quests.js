// Host & NPC quests. Progress is tracked from real game events (battles, befriending, travel, dex).
// Rewards (bond, Data Load, reputation) are game-balance values.

export const QUESTS = [
  { id: 'kd_purify', giver: 'king_drasil', giverName: 'King Drasil_7D6', title: 'Purify the Dark Area',
    desc: 'Defeat 3 Virus-attribute wild Digimon in the Dark Area. Their corrupted data is unbalancing the servers.',
    goal: { type: 'defeat', terminal: 'darkarea', attribute: 'Virus', count: 3 },
    reward: { bond: 5, data: 30, valor: 2 } },
  { id: 'kd_escort', giver: 'king_drasil', giverName: 'King Drasil_7D6', title: 'Escort a Lost Digi-Egg',
    desc: 'A lost Digi-Egg is waiting by the Lore Archive in the Kernel Nexus. Pick it up and carry it to Primary Village in the Dark Area.',
    goal: { type: 'escort', count: 1 },
    reward: { bond: 5, data: 20, kindness: 3 } },
  { id: 'kd_balance', giver: 'king_drasil', giverName: 'King Drasil_7D6', title: 'Survey the Five Terminals',
    desc: 'Visit all five terminals so the Kernel can read their balance through your Digivice.',
    goal: { type: 'visit', count: 5 },
    reward: { bond: 4, data: 15, wisdom: 3 } },
  { id: 'hm_harmony', giver: 'homeros', giverName: 'Homeros', title: 'Trial of Harmony',
    desc: 'Befriend 3 wild Digimon in Digital World: Iliad. In Iliad, bonds matter more than battles.',
    goal: { type: 'befriend', terminal: 'iliad', count: 3 },
    reward: { bond: 5, data: 15, kindness: 3 } },
  { id: 'hm_archive', giver: 'homeros', giverName: 'Homeros', title: 'Iliad Field Notes',
    desc: 'Meet 6 different Digimon species anywhere in the Digital World and record them in your Dex.',
    goal: { type: 'dex', count: 6 },
    reward: { bond: 3, data: 20, wisdom: 2 } },
  { id: 'kl_discipline', giver: 'kunlun', giverName: 'Kunlun', title: 'Trial of Discipline',
    desc: 'Win 3 battles in Digital World: Shambala without losing one in between.',
    goal: { type: 'streak', terminal: 'shambala', count: 3 },
    reward: { bond: 5, data: 35, valor: 3 } },
  { id: 'kl_ascend', giver: 'kunlun', giverName: 'Kunlun', title: 'Ascend the Peaks',
    desc: 'Defeat 2 wild Digimon of Adult stage or higher in Shambala.',
    goal: { type: 'defeat', terminal: 'shambala', minStage: 3, count: 2 },
    reward: { bond: 4, data: 30, valor: 2 } },
  { id: 'mr_samples', giver: 'mirei', giverName: 'Mirei Mikagura', title: 'Research: Attribute Samples',
    desc: 'Defeat at least one Vaccine, one Data and one Virus wild Digimon, and load their data for my analysis.',
    goal: { type: 'attrs', count: 3 },
    reward: { bond: 4, data: 25, wisdom: 3 } },
  { id: 'mr_resonance', giver: 'mirei', giverName: 'Mirei Mikagura', title: 'Research: Light and Shadow',
    desc: 'Befriend 4 wild Digimon anywhere. Angewomon and LadyDevimon want to know how tamers earn trust.',
    goal: { type: 'befriend', count: 4 },
    reward: { bond: 5, data: 15, kindness: 2 } },
];

const STAGE_IDX = { baby1: 0, baby2: 1, child: 2, adult: 3, perfect: 4, ultimate: 5, superUltimate: 6 };

export function createQuestLog(saved) {
  const q = {
    active: saved?.active || {},     // id -> progress
    done: saved?.done || [],
    carryingEgg: !!saved?.carryingEgg,
    visited: saved?.visited || {},
    dexBaseline: saved?.dexBaseline ?? null,
  };

  const def = (id) => QUESTS.find((x) => x.id === id);
  const offeredBy = (giver) => QUESTS.filter((x) => x.giver === giver && !q.done.includes(x.id));

  function accept(id, dexCount) {
    if (!def(id) || q.active[id] || q.done.includes(id)) return false;
    q.active[id] = { n: 0, attrs: {}, streak: 0 };
    if (def(id).goal.type === 'dex' && q.dexBaseline === null) q.dexBaseline = dexCount;
    if (def(id).goal.type === 'visit') q.active[id].n = Object.keys(q.visited).length;
    return true;
  }

  // returns array of completed quest definitions
  function event(ev) {
    const completed = [];
    if (ev.type === 'visit') q.visited[ev.terminal] = true;
    for (const id of Object.keys(q.active)) {
      const d = def(id), g = d.goal, p = q.active[id];
      if (g.type === 'defeat' && ev.type === 'defeat') {
        if (g.terminal && ev.terminal !== g.terminal) continue;
        if (g.attribute && ev.attribute !== g.attribute) continue;
        if (g.minStage != null && (STAGE_IDX[ev.stage] ?? 0) < g.minStage) continue;
        p.n++;
      } else if (g.type === 'befriend' && ev.type === 'befriend') {
        if (g.terminal && ev.terminal !== g.terminal) continue;
        p.n++;
      } else if (g.type === 'visit' && ev.type === 'visit') {
        p.n = Object.keys(q.visited).length;
      } else if (g.type === 'streak') {
        if (ev.type === 'defeat' && ev.terminal === g.terminal) p.n++;
        else if (ev.type === 'loss' && ev.terminal === g.terminal) p.n = 0;
      } else if (g.type === 'attrs' && ev.type === 'defeat') {
        if (['Vaccine', 'Data', 'Virus'].includes(ev.attribute)) p.attrs[ev.attribute] = true;
        p.n = Object.keys(p.attrs).length;
      } else if (g.type === 'dex' && ev.type === 'dex') {
        p.n = Math.max(0, ev.count - (q.dexBaseline ?? 0));
      } else if (g.type === 'escort') {
        if (ev.type === 'pickupEgg') { q.carryingEgg = true; p.n = 0.5; }
        if (ev.type === 'deliverEgg' && q.carryingEgg) { q.carryingEgg = false; p.n = 1; }
      }
      if (p.n >= g.count) { completed.push(d); delete q.active[id]; q.done.push(id); }
    }
    return completed;
  }

  function progressText(id) {
    const d = def(id), p = q.active[id];
    if (!d || !p) return '';
    if (d.goal.type === 'escort') return q.carryingEgg ? 'Carrying the egg — deliver it to Primary Village' : 'Pick up the egg by the Lore Archive (Kernel Nexus)';
    return Math.floor(p.n) + ' / ' + d.goal.count;
  }

  return { state: q, def, offeredBy, accept, event, progressText, serialize: () => q };
}
