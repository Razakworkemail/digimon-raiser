// Signature Living-World systems:
// 1) Living World While Away (capped offline fast-forward simulation)
// 2) Memory Gossip & Cross-Terminal Tamer Reputation
// 3) Digital World Chronicle (live sim event feed readable in the Hub Archive)
// 4) King Drasil Host Balance & Decrees
// 5) Partner Bond Voice helper (maps heart traits/feelings -> voice tone)

const pick = (a) => a[Math.floor(Math.random() * a.length)];

export const DECREES = [
  { id: 'balanced', title: 'Protocol: Equilibrium', effect: 'Standard data flow across all terminals.', dataBonus: 1.0, bondBonus: 1.0 },
  { id: 'virus_surge', title: 'Decree: Virus Containment', effect: 'Virus packets surged! Vaccine Digimon gain +10% edge and +25% Data Load.', dataBonus: 1.25, bondBonus: 1.0 },
  { id: 'harmony', title: 'Decree: Harmony Resonance', effect: 'Homeros & King Drasil aligned the grid — Bond gains +30% faster.', dataBonus: 1.0, bondBonus: 1.3 },
  { id: 'data_storm', title: 'Decree: High-Bandwidth Data Storm', effect: 'Rich packet streams active — defeated foes drop +40% Data Load.', dataBonus: 1.4, bondBonus: 1.1 },
];

export function createWorldSim(rules, saved = null) {
  const state = {
    lastVisitAt: saved?.lastVisitAt || Date.now(),
    chronicle: Array.isArray(saved?.chronicle) ? saved.chronicle.slice(-60) : [
      { at: Date.now(), kind: 'host', text: 'King Drasil_7D6 initialized the Kernel Nexus and opened gates to Royal Kingdom, Iliad, Shambala, and Dark Area.' },
    ],
    gossip: Array.isArray(saved?.gossip) ? saved.gossip.slice(-24) : [],
    reputation: saved?.reputation || { kindness: 0, valor: 0, wisdom: 0 },
    decreeId: saved?.decreeId || 'balanced',
    balance: saved?.balance || { Vaccine: 34, Virus: 33, Data: 33 },
    dexMet: saved?.dexMet || {}, // speciesId -> { met: true, evolved: bool, dataLoaded: number }
  };

  function logChronicle(kind, text) {
    state.chronicle.push({ at: Date.now(), kind, text });
    if (state.chronicle.length > 60) state.chronicle = state.chronicle.slice(-60);
  }

  function addGossip(speaker, rumor, terminal) {
    state.gossip.push({ speaker, rumor, terminal, at: Date.now() });
    if (state.gossip.length > 24) state.gossip = state.gossip.slice(-24);
  }

  function markDex(speciesId, { evolved = false, data = 0 } = {}) {
    if (!speciesId) return;
    const cur = state.dexMet[speciesId] || { met: true, evolved: false, dataLoaded: 0 };
    cur.met = true;
    if (evolved) cur.evolved = true;
    if (data) cur.dataLoaded += data;
    state.dexMet[speciesId] = cur;
  }

  function getDecree() {
    return DECREES.find((d) => d.id === state.decreeId) || DECREES[0];
  }

  function evaluateHostBalance(wildList = []) {
    if (wildList.length) {
      const c = { Vaccine: 0, Virus: 0, Data: 0 };
      for (const w of wildList) if (w.spec && c[w.spec.attribute] !== undefined) c[w.spec.attribute]++;
      const tot = Math.max(1, c.Vaccine + c.Virus + c.Data);
      state.balance = {
        Vaccine: Math.round((c.Vaccine / tot) * 100),
        Virus: Math.round((c.Virus / tot) * 100),
        Data: Math.round((c.Data / tot) * 100),
      };
    }
    let next = 'balanced';
    if (state.balance.Virus >= 44) next = 'virus_surge';
    else if (state.reputation.kindness >= 5 && Math.random() < 0.5) next = 'harmony';
    else if (state.reputation.valor >= 4 && Math.random() < 0.5) next = 'data_storm';
    if (next !== state.decreeId) {
      state.decreeId = next;
      const d = getDecree();
      logChronicle('host', `King Drasil_7D6 issued ${d.title}: ${d.effect}`);
      return d;
    }
    return null;
  }

  function randomGossipLine(excludeName = '') {
    const pool = state.gossip.filter((g) => g.speaker !== excludeName);
    if (!pool.length) return null;
    const g = pick(pool);
    return `${g.speaker} told me ${g.rumor}`;
  }

  // Fast-forward living world while Tamer was away (capped at 24h)
  function simulateAway() {
    const now = Date.now();
    const elapsedMin = Math.min(24 * 60, Math.floor((now - state.lastVisitAt) / 60000));
    state.lastVisitAt = now;
    if (elapsedMin < 2) return null;

    const events = [];
    const speciesIds = Object.keys(rules.species).filter((id) => rules.species[id].version !== 0);
    const steps = Math.min(6, Math.max(2, Math.floor(elapsedMin / 15) + 2));
    const terms = ['Royal Kingdom', 'Digital World: Iliad', 'Digital World: Shambala', 'Dark Area'];

    for (let i = 0; i < steps; i++) {
      const aId = pick(speciesIds), bId = pick(speciesIds);
      const a = rules.species[aId], b = rules.species[bId];
      const term = pick(terms);
      const roll = Math.random();
      if (roll < 0.36 && a.evolutions && a.evolutions.length) {
        const evoTo = rules.species[a.evolutions[0].to];
        if (evoTo) {
          const line = `In ${term}, a wild ${a.name} absorbed enough data to evolve into ${evoTo.name}.`;
          events.push(line); logChronicle('evolution', line);
        }
      } else if (roll < 0.68) {
        const line = `A wild ${a.name} and ${b.name} clashed over territory in ${term}; ${a.name} claimed the sector.`;
        events.push(line); logChronicle('rivalry', line);
      } else if (roll < 0.88) {
        const line = `A fallen ${a.name}'s data drifted to Primary Village and reconfigured into a fresh Digi-Egg.`;
        events.push(line); logChronicle('rebirth', line);
      } else {
        const d = pick(DECREES.slice(1));
        state.decreeId = d.id;
        const line = `King Drasil_7D6 issued ${d.title} across the network.`;
        events.push(line); logChronicle('host', line);
      }
    }
    return { elapsedMin, events };
  }

  // Partner Bond Voice descriptor from AI Heart traits & feelings
  function partnerVoiceStyle(ai) {
    if (!ai) return 'steady';
    const { honor, aggression, loyalty, curiosity } = ai.traits;
    const { joy, fear, loneliness } = ai.feelings;
    if (fear > 0.65) return 'cautious and seeking reassurance';
    if (loneliness > 0.68) return 'wistful and eager for your company';
    if (loyalty > 0.8 && joy > 0.6) return 'warm, devoted, and deeply bonded';
    if (honor > 0.8) return 'noble, disciplined, and knightly';
    if (aggression > 0.68) return 'fierce, bold, and battle-hungry';
    if (curiosity > 0.72) return 'bright, inquisitive, and adventurous';
    return 'calm and attentive';
  }

  function serialize() {
    state.lastVisitAt = Date.now();
    return state;
  }

  return {
    state,
    logChronicle,
    addGossip,
    markDex,
    getDecree,
    evaluateHostBalance,
    randomGossipLine,
    simulateAway,
    partnerVoiceStyle,
    serialize,
  };
}
