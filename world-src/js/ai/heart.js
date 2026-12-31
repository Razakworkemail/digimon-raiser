// AI Heart for every Digimon: faithful JS port of RG's DigimonAI Python class
// + 3 speech backends: Procedural Heart Speech (always works), WebLLM (WebGPU opt-in), Local Ollama.

import { conversationReply, parseChat, fallbackChat } from './conversation.js';

const clamp01 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0.5));
const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

export const PRESET_TRAITS = {
  gallantmon: { honor: 0.95, aggression: 0.25, loyalty: 0.9, curiosity: 0.4 },
  alphamon:   { honor: 0.92, aggression: 0.3,  loyalty: 0.85, curiosity: 0.65 },
  magnamon:   { honor: 0.9,  aggression: 0.35, loyalty: 0.95, curiosity: 0.5 },
  king_drasil:{ honor: 0.95, aggression: 0.15, loyalty: 0.9, curiosity: 0.7 },
  yggdrasil:  { honor: 0.95, aggression: 0.15, loyalty: 0.95, curiosity: 0.65 },
  homeros:    { honor: 0.88, aggression: 0.2,  loyalty: 0.8, curiosity: 0.9 },
  kunlun:     { honor: 0.96, aggression: 0.22, loyalty: 0.88, curiosity: 0.6 },
};

export function defaultTraitsFor(spec, id = '', rnd = Math.random) {
  if (PRESET_TRAITS[id]) return { ...PRESET_TRAITS[id] };
  const attr = (spec && spec.attribute) || 'Free';
  const stage = (spec && spec.stage) || 'child';
  const base =
    attr === 'Vaccine' ? { honor: 0.78, aggression: 0.28, loyalty: 0.76, curiosity: 0.58 } :
    attr === 'Virus'   ? { honor: 0.32, aggression: 0.74, loyalty: 0.42, curiosity: 0.55 } :
    attr === 'Data'    ? { honor: 0.58, aggression: 0.42, loyalty: 0.62, curiosity: 0.76 } :
                         { honor: 0.52, aggression: 0.35, loyalty: 0.66, curiosity: 0.82 };
  const stageBoost = stage === 'baby1' || stage === 'baby2' ? -0.15 : (stage === 'ultimate' || stage === 'superUltimate' ? 0.12 : 0);
  const jitter = () => (rnd() - 0.5) * 0.24;
  return {
    honor: clamp01(base.honor + stageBoost * 0.5 + jitter()),
    aggression: clamp01(base.aggression + stageBoost + jitter()),
    loyalty: clamp01(base.loyalty + jitter()),
    curiosity: clamp01(base.curiosity - stageBoost * 0.4 + jitter()),
  };
}

export class DigimonAI {
  constructor(name, species, traits = {}, meta = {}) {
    this.name = name;
    this.species = species;
    this.id = meta.id || name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    this.stage = meta.stage || 'child';
    this.attribute = meta.attribute || 'Free';
    this.field = meta.field || 'Nature Spirits';
    this.traits = {
      honor: clamp01(traits.honor ?? 0.6),
      aggression: clamp01(traits.aggression ?? 0.35),
      loyalty: clamp01(traits.loyalty ?? 0.65),
      curiosity: clamp01(traits.curiosity ?? 0.6),
    };
    this.feelings = {
      joy: clamp01(meta.feelings?.joy ?? 0.5),
      fear: clamp01(meta.feelings?.fear ?? 0.2),
      loneliness: clamp01(meta.feelings?.loneliness ?? 0.4),
      curiosity: clamp01(meta.feelings?.curiosity ?? 0.6),
    };
    this.memory = Array.isArray(meta.memory) ? meta.memory.slice(-100) : [];
    this.relationships = meta.relationships ? { ...meta.relationships } : {};
  }

  recentMemorySummary(limit = 5) {
    const recent = this.memory.length ? this.memory.slice(-limit) : [];
    if (!recent.length) return 'Nothing notable recently.';
    return recent.map((m) => '- ' + m.event).join('\n');
  }

  buildPrompt(situation) {
    const traitsStr = Object.entries(this.traits).map(([k, v]) => `${k}: ${v.toFixed(1)}`).join(', ');
    const feelingsStr = Object.entries(this.feelings).map(([k, v]) => `${k}: ${v.toFixed(1)}`).join(', ');
    const memoryStr = this.recentMemorySummary();
    return `You are ${this.name}, a ${this.species}.
Personality traits: ${traitsStr}
Current feelings: ${feelingsStr}
Recent memory:
${memoryStr}

Current situation: ${situation}

Respond in character as ${this.name}. Speak naturally in first person. Keep it short (1-3 sentences). Do not break character or mention that you are an AI.`;
  }

  recordEvent(event, situation = '', delta = null) {
    this.memory.push({ event, situation, at: Date.now() });
    if (this.memory.length > 100) this.memory = this.memory.slice(-100);
    if (delta) {
      for (const [k, v] of Object.entries(delta)) {
        if (k in this.feelings) this.feelings[k] = clamp01(this.feelings[k] + v);
      }
    }
  }

  nudgeFeelings(delta) {
    for (const [k, v] of Object.entries(delta)) {
      if (k in this.feelings) this.feelings[k] = clamp01(this.feelings[k] + v);
    }
  }

  updateRelationship(targetId, targetName, affinityDelta, kind = 'chat') {
    const cur = this.relationships[targetId] || { name: targetName, affinity: 0, chats: 0, fights: 0 };
    cur.name = targetName || cur.name;
    cur.affinity = Math.max(-1, Math.min(1, cur.affinity + affinityDelta));
    if (kind === 'fight') cur.fights++; else cur.chats++;
    this.relationships[targetId] = cur;
    return cur;
  }

  dominantFeeling() {
    let best = 'curiosity', val = -1;
    for (const [k, v] of Object.entries(this.feelings)) {
      if (v > val) { best = k; val = v; }
    }
    return { feeling: best, value: val };
  }

  async speak(situation, llmFunction) {
    const prompt = this.buildPrompt(situation);
    let reply = '';
    try {
      reply = (await llmFunction(prompt, this, situation)).trim();
    } catch {
      reply = proceduralReply(this, situation);
    }
    if (!reply) reply = proceduralReply(this, situation);
    this.memory.push({ event: 'Spoke: ' + reply, situation, at: Date.now() });
    if (this.memory.length > 100) this.memory = this.memory.slice(-100);
    return reply;
  }

  serialize() {
    return {
      id: this.id, name: this.name, species: this.species,
      stage: this.stage, attribute: this.attribute, field: this.field,
      traits: this.traits, feelings: this.feelings,
      memory: this.memory.slice(-100), relationships: this.relationships,
    };
  }

  static fromJSON(o) {
    if (!o) return null;
    return new DigimonAI(o.name, o.species, o.traits, o);
  }
}

export const CHAT_TIMEOUT_MS = 2500;

function withTimeout(promise, ms) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise((resolve) => { timer = setTimeout(() => resolve(''), ms); }),
  ]).catch(() => '').finally(() => clearTimeout(timer));
}

// Direct typed conversation. Always returns and remembers a non-empty reply.
export async function chatWithHeart(ai, message, speech, ctx = {}) {
  const msg = String(message ?? '').trim();
  const tamer = ctx.tamer || 'RG';
  let reply = '';
  let intent = 'chat';
  let procedural = null;
  const getProcedural = () => {
    if (!procedural) {
      try { procedural = conversationReply(ai, msg, ctx); }
      catch { procedural = { intent: 'error', text: fallbackChat(ai) }; }
    }
    return procedural;
  };
  try {
    const sit = `Tamer ${tamer} said: ${JSON.stringify(msg)}.${ctx.voice ? ` (Your bond voice is ${ctx.voice}.)` : ''}${ctx.gossip ? ' You heard gossip: ' + ctx.gossip : ''}`;
    if (speech && speech.cfg && speech.cfg.mode !== 'procedural') {
      const extra = [
        ctx.location ? `Current location: ${ctx.location}.` : '',
        ai.id === 'npc_mirei' ? 'You are Mirei Mikagura, a calm and observant human researcher.' : '',
        ...(ctx.answers || []).slice(-5).map((a) => `Previous answer by the Tamer to "${a.question}": "${a.answer}".`),
      ].filter(Boolean).join(' ');
      const prompt = ai.buildPrompt(sit) + (extra ? '\n' + extra : '') + '\nAnswer the Tamer\'s actual message directly.';
      const out = await withTimeout(speech.generate(prompt, ai, sit, { priority: true, chatContext: ctx, timeoutMs: CHAT_TIMEOUT_MS }), CHAT_TIMEOUT_MS);
      if (typeof out === 'string') reply = out.trim();
    }
    if (!reply) {
      const p = getProcedural();
      reply = p.text;
      intent = p.intent;
    } else {
      // Classify without changing the generated reply, so memory questions remain recognisable.
      intent = getProcedural().intent;
    }
  } catch {
    try { const p = getProcedural(); reply = p.text; intent = p.intent; } catch {}
  }
  if (!reply || !String(reply).trim()) reply = fallbackChat(ai);
  try {
    ai.updateRelationship('tamer', tamer, 0.02, 'chat');
  } catch {}
  try {
    ai.memory.push({
      event: `Tamer ${tamer} said: "${msg}" — I replied: "${reply}"`,
      situation: 'tamer chat',
      at: Date.now(),
      chat: { user: msg, reply, kind: intent },
    });
    while (ai.memory.length > 100) {
      // Prefer forgetting routine ambient chatter before the Tamer's own words.
      const i = ai.memory.findIndex((m, idx) => idx < ai.memory.length - 1 && !m.chat);
      ai.memory.splice(i >= 0 ? i : 0, 1);
    }
  } catch {}
  return reply;
}

// --- Procedural Heart Speech (always works, including phones) ---
export function proceduralReply(ai, situation = '', rnd = Math.random) {
  const s = (situation || '').toLowerCase();
  const { honor, aggression, loyalty, curiosity } = ai.traits;
  const { joy, fear, loneliness } = ai.feelings;
  const dom = ai.dominantFeeling().feeling;
  const lastMem = [...ai.memory].reverse().find((m) => !m.event.startsWith('Spoke:'));
  const memRef = lastMem ? ` I still remember: ${lastMem.event.replace(/\.$/, '')}.` : '';

  // Direct player chat detection, including "Tamer RG said: ..."
  const directMessage = parseChat(situation);
  if (directMessage !== null) return conversationReply(ai, directMessage, {}, rnd).text;

  // Legacy direct player chat detection
  if (s.includes('tamer asked:') || s.includes('tamer said:')) {
    const q = s.split(/tamer (?:asked|said):/i)[1] || '';
    if (/who are you|name|yourself/i.test(q)) {
      return `I am ${ai.name}, a ${ai.attribute}-attribute ${ai.species} of ${ai.field}. My Digicore hums strongest when ${honor > 0.7 ? 'standing by my code' : curiosity > 0.7 ? 'exploring unknown sectors' : 'testing my strength'}.`;
    }
    if (/feel|how are|okay|happy|sad|mood/i.test(q)) {
      const moodLine =
        dom === 'joy' ? 'My Digicore feels bright and steady right now.' :
        dom === 'fear' ? 'Honestly, the data currents here make my core uneasy.' :
        dom === 'loneliness' ? 'It has been quiet lately — hearing your voice helps.' :
        'I am restless and curious about what lies beyond the next terminal.';
      return `${moodLine}${memRef}`;
    }
    if (/battle|fight|strong|train|power/i.test(q)) {
      return aggression > 0.6
        ? `Name the target and I will load their data! My ${ai.attribute} core craves a real clash.`
        : honor > 0.7
        ? `Strength means nothing without discipline. Train with me and we will face any Virus or rogue packet with honor.`
        : `If we watch the Vaccine-Virus-Data triangle, we can win even tough fights together.`;
    }
    if (/protect|promise|friend|trust|love|bond/i.test(q)) {
      return loyalty > 0.7
        ? `You have my word, Tamer. As long as my Digicore holds, I will stand beside you across every server.`
        : `Trust takes time in the Digital World, Tamer — keep showing up, and my core will remember.`;
    }
    if (/host|yggdrasil|drasil|homeros|kunlun|world|server|terminal/i.test(q)) {
      return `Three Host Computers watch over these sectors — King Drasil, Homeros of Iliad, and Kunlun of Shambala. Each server shapes the data that flows through us.`;
    }
  }

  // Situation-specific procedural lines
  if (s.includes('host') || ai.id === 'king_drasil' || ai.id === 'homeros' || ai.id === 'kunlun' || ai.id === 'yggdrasil') {
    if (ai.id === 'king_drasil') {
      return pick([
        'All packets converge at this Kernel Nexus. Walk the terminals, Tamer, and observe how Phase Electron Lifeforms grow through bond.',
        'My protocols maintain balance across the Yggdrasil server. Treat your partner\'s Digicore with care — data remembers every choice.',
        'I monitor the bridges to Iliad, Shambala, and the Dark Area. Step through a gate when your partner is ready.'
      ], rnd) + (rnd() < 0.35 ? memRef : '');
    }
    if (ai.id === 'homeros') {
      return pick([
        'Welcome to Digital World: Iliad, Tamer. I am Homeros. Here, freedom and harmony guide every Digicore beneath the golden grid.',
        'The Olympos XII watch these sunlit sectors. Do not fear evolution — change is the natural song of our data.',
        'Your partner carries a vivid waveform. Let curiosity lead you across Iliad\'s ruins.'
      ], rnd) + (rnd() < 0.35 ? memRef : '');
    }
    if (ai.id === 'kunlun') {
      return pick([
        'You stand upon Shambala, Tamer. I am Kunlun. Still your mind, and hear the steady pulse of the mountain servers.',
        'Under the Tentei Hachibushu, discipline tempers raw data into wisdom. Train hard before venturing into the Dark Area.',
        'Every defeat scatters data, yet nothing is truly lost — even fallen cores return to the Primary Village.'
      ], rnd) + (rnd() < 0.35 ? memRef : '');
    }
  }

  if (s.includes('battle won') || s.includes('victory')) {
    return pick([
      `We did it! I absorbed their scattered data — my Digicore feels sharper already!`,
      `That ${ai.attribute} edge paid off. Let\'s keep pushing forward, Tamer!`,
      honor > 0.7 ? 'A worthy clash. May their data find its way back to Primary Village.' : 'Hah! Feel that data load? Nobody stops us today!'
    ], rnd);
  }
  if (s.includes('battle lost') || s.includes('defeat')) {
    return pick([
      'Ugh... my waveform is scrambled. Let\'s rest and train before a rematch.',
      'They hit hard. Stay close, Tamer — I won\'t lose next time.',
      fear > 0.5 ? 'That was too close... my Digicore is still shaking.' : 'Good lesson. Next time we check their Attribute first.'
    ], rnd);
  }
  if (s.includes('scuffle') || s.includes('wild banter')) {
    const rival = Object.values(ai.relationships).find((r) => r.affinity < -0.2);
    const friend = Object.values(ai.relationships).find((r) => r.affinity > 0.25);
    if (rival && aggression > 0.5) return `Stay out of my sector, ${rival.name}! My ${ai.attribute} data will overwrite yours!`;
    if (friend && joy > 0.45) return `Hey ${friend.name}! The data streams feel lively in this terminal today.`;
    return pick([
      aggression > 0.6 ? 'Hmph! Keep moving unless you want to test your Digicore!' : 'Easy there — plenty of bandwidth for all of us.',
      curiosity > 0.65 ? 'Did you feel that packet surge from the terminal gate?' : 'The Host\'s signal is strong tonight.',
      `As a ${ai.field} Digimon, this sector feels like home.`
    ], rnd);
  }
  if (s.includes('ambient') || s.includes('idle') || s.includes('nearby')) {
    if (ai.stage === 'baby1' || ai.stage === 'baby2') {
      return pick(['Piyo! Warm data!', 'Bloop... who\'s that?', 'Play with me, Tamer!', '*happy pixel bounce*'], rnd);
    }
    const lines = [];
    if (loneliness > 0.65) lines.push('It\'s been quiet... glad someone finally walked by.');
    if (joy > 0.65) lines.push(`My Digicore is buzzing with energy today! Good to see you, Tamer.`);
    if (fear > 0.55) lines.push('Something heavy lurks in the deeper sectors. Keep your guard up.');
    if (curiosity > 0.65) lines.push(`I wonder what kind of Digimon live beyond the other terminal gates...`);
    if (honor > 0.75) lines.push(`A true ${ai.species} never abandons its duty.`);
    if (aggression > 0.65) lines.push(`Got a strong partner? Step up and let our Digicores clash!`);
    if (!lines.length) lines.push(`The data breeze feels steady here in ${ai.field} territory.`);
    return pick(lines, rnd) + (rnd() < 0.25 ? memRef : '');
  }

  // General fallback
  return pick([
    `I\'m ${ai.name} (${ai.attribute}). My Digicore is tuned and ready.`,
    `Every step we take together writes new data into my memory.`,
    `Stay sharp, Tamer — the Digital World is always shifting.`
  ], rnd) + (rnd() < 0.35 ? memRef : '');
}

// --- 3-Backend Speech Engine ---
export function createSpeechEngine() {
  const cfg = {
    mode: 'procedural', // 'procedural' | 'webllm' | 'ollama'
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'llama3.2',
    webllmModel: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC',
  };
  let webllmEngine = null;
  let webllmLoading = false;
  let lastCallAt = 0;
  const cache = new Map();
  const unavailableUntil = {};

  function hasWebGPU() {
    return typeof navigator !== 'undefined' && !!navigator.gpu;
  }

  async function initWebLLM(onProgress) {
    if (webllmEngine) { cfg.mode = 'webllm'; return true; }
    if (webllmLoading) return false;
    if (!hasWebGPU()) throw new Error('WebGPU is not available on this device/browser.');
    webllmLoading = true;
    try {
      const mod = await import(/* @vite-ignore */ 'https://esm.run/@mlc-ai/web-llm');
      webllmEngine = await mod.CreateMLCEngine(cfg.webllmModel, {
        initProgressCallback: (p) => { if (onProgress) onProgress(p.text || Math.round((p.progress || 0) * 100) + '%'); },
      });
      cfg.mode = 'webllm';
      return true;
    } finally {
      webllmLoading = false;
    }
  }

  async function testOllama() {
    const url = cfg.ollamaUrl.replace(/\/+$/, '') + '/api/tags';
    const r = await fetch(url);
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    return (data.models || []).map((m) => m.name);
  }

  async function generate(prompt, ai, situation, options = {}) {
    const { priority = false, chatContext = null } = options;
    const fallback = () => {
      try {
        if (chatContext && chatContext.message != null) return conversationReply(ai, chatContext.message, chatContext).text;
        return proceduralReply(ai, situation);
      } catch {
        return fallbackChat(ai);
      }
    };
    if (cfg.mode === 'procedural') {
      try { return await generateNow(prompt, ai, situation, options) || fallback(); }
      catch { return fallback(); }
    }
    const backend = cfg.mode + '|' + (cfg.mode === 'ollama' ? cfg.ollamaUrl + '|' + cfg.ollamaModel : cfg.webllmModel);
    if ((unavailableUntil[backend] || 0) > Date.now()) return fallback();
    const ctrl = new AbortController();
    const limit = options.timeoutMs || CHAT_TIMEOUT_MS;
    try {
      const out = await withTimeout(generateNow(prompt, ai, situation, { ...options, signal: ctrl.signal }), limit);
      if (typeof out === 'string' && out.trim()) return out.trim();
    } catch {}
    ctrl.abort();
    unavailableUntil[backend] = Date.now() + 15000; // retry the selected model after a short pause
    return fallback();
  }

  async function generateNow(prompt, ai, situation, { priority = false, signal = null } = {}) {
    const key = ai.id + '|' + situation.slice(0, 80);
    // Procedural speech depends on current memories, so generate it fresh.
    if (cfg.mode === 'procedural') return proceduralReply(ai, situation);
    if (!priority && cache.has(key)) return cache.get(key);

    // Rate-limit heavy LLM backends for ambient chatter
    const now = Date.now();
    if (!priority && cfg.mode !== 'procedural' && now - lastCallAt < 4500) {
      return proceduralReply(ai, situation);
    }

    if (cfg.mode === 'ollama') {
      lastCallAt = now;
      const url = cfg.ollamaUrl.replace(/\/+$/, '') + '/api/generate';
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), CHAT_TIMEOUT_MS);
      if (signal) {
        if (signal.aborted) ctrl.abort();
        else signal.addEventListener('abort', () => ctrl.abort(), { once: true });
      }
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: cfg.ollamaModel, prompt, stream: false, options: { num_predict: 90, temperature: 0.8 } }),
          signal: ctrl.signal,
        });
        clearTimeout(t);
        if (!res.ok) throw new Error('Ollama HTTP ' + res.status);
        const data = await res.json();
        const text = (data.response || '').trim().replace(/^["']|["']$/g, '');
        if (text) { cache.set(key, text); if (cache.size > 80) cache.delete(cache.keys().next().value); return text; }
      } catch {
        clearTimeout(t);
      }
      return '';
    }

    if (cfg.mode === 'webllm' && webllmEngine) {
      lastCallAt = now;
      try {
        const out = await webllmEngine.chat.completions.create({
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 90,
          temperature: 0.8,
        });
        const text = (out.choices?.[0]?.message?.content || '').trim().replace(/^["']|["']$/g, '');
        if (text) { cache.set(key, text); if (cache.size > 80) cache.delete(cache.keys().next().value); return text; }
      } catch {}
      return '';
    }

    return proceduralReply(ai, situation);
  }

  return {
    cfg,
    hasWebGPU,
    isWebLLMReady: () => !!webllmEngine,
    initWebLLM,
    testOllama,
    generate,
  };
}
