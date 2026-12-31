// Offline free-text conversation for Digimon, Host Computers and Mirei.
const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];
const has = (q, re) => re.test(q);
const short = (s, n = 140) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };

const STAGES = { baby1: 'Baby I', baby2: 'Baby II', child: 'Child', adult: 'Adult', perfect: 'Perfect', ultimate: 'Ultimate', superUltimate: 'Super Ultimate' };

// Match both the original "Tamer said:" and the dialogue's "Tamer RG said:".
export function parseChat(situation = '') {
  const s = String(situation || '');
  const m = s.match(/\btamer(?:\s+[^:"\n]*?)?\s+(?:asked|said)\s*:\s*/i);
  if (!m) return null;
  let rest = s.slice(m.index + m[0].length);
  if (rest.startsWith('"')) {
    // The dialogue wraps the message in quotes; trailing context starts after the closing quote.
    const end = /"\.(?:\s+\(Your bond voice is .*?\.\)|\s+You heard gossip:[\s\S]*)*\s*$/s;
    const em = rest.match(end);
    if (em) return rest.slice(1, em.index);
    if (rest.endsWith('"')) return rest.slice(1, -1);
    return rest.slice(1);
  }
  return rest.trim();
}

function normalize(text) {
  return ' ' + String(text || '').toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/\bwhat's\b/g, 'what is').replace(/\bwhats\b/g, 'what is')
    .replace(/\bwho's\b/g, 'who is').replace(/\bwhere's\b/g, 'where is')
    .replace(/\bhow's\b/g, 'how is').replace(/\bhow's\b/g, 'how is')
    .replace(/\bi'm\b|\bim\b/g, 'i am').replace(/\bdon't\b|\bdont\b/g, 'do not')
    .replace(/\bi've\b/g, 'i have').replace(/\bthat's\b/g, 'that is')
    .replace(/\byou're\b/g, 'you are').replace(/\bcan't\b|\bcant\b/g, 'cannot')
    .replace(/\blet's\b/g, 'let us').replace(/\bwanna\b/g, 'want to')
    .replace(/\bhomoros\b|\bhomer\b/g, 'homeros').replace(/\bkulyun\b|\bkun lun\b/g, 'kunlun')
    .replace(/\bking drasil_7d6\b|\bkingdrasil\b/g, 'king drasil')
    .replace(/\b(u|ur|r)\b/g, (w) => ({ u: 'you', ur: 'your', r: 'are' })[w])
    .replace(/\b(fav|fave)\b/g, 'favorite').replace(/\bfavourite\b/g, 'favorite')
    .replace(/\bdigivole\b|\bdigivolv\b|\bevolveing\b/g, 'digivolve')
    .replace(/[^a-z0-9\s'-]+/g, ' ')
    .replace(/\s+/g, ' ').trim() + ' ';
}

const STOP = new Set(('a an the and or but if so to of in on at for from by with about as into is are was were be been being am i me my mine myself you your yours yourself we us our they them their he she it its this that these those what why where when who whom how which can could would should will shall do does did have has had tell know think say said please just really some any there here not no yes like want get got go going much many more most very also than then too hey hello hi tamer digimon do anything something everything').split(' '));

function keywords(q) {
  const words = q.trim().split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w) && /^[a-z0-9'-]+$/.test(w));
  return [...new Set(words)];
}

function identity(ai) {
  switch (ai.id) {
    case 'king_drasil': return 'I am King Drasil_7D6, the supreme Host Computer of the Yggdrasil System. From the Kernel Nexus I monitor every terminal and keep the servers in balance.';
    case 'homeros': return 'I am Homeros, the Host Computer of Digital World: Iliad. I watch over Iliad together with the Olympos XII, and I believe every Digimon should grow in freedom and harmony.';
    case 'kunlun': return 'I am Kunlun, sovereign Host of Digital World: Shambala and commander of the Tentei Hachibushu. I teach that discipline turns raw power into wisdom.';
    case 'yggdrasil': return 'I am Yggdrasil, ruler of the Royal Kingdom. My Royal Knights guard this realm, and I expect every Tamer to protect and care for their partner.';
    case 'npc_mirei': return 'I am Mirei Mikagura, a researcher who exists between servers at the Threshold Theater. Angewomon and LadyDevimon anchor me here, one in light and one in shadow.';
  }
  if (ai.id === 'npc_mirei_ange') return 'I am Angewomon, an Archangel Digimon and one of Mirei Mikagura\'s partners. I protect her with the light of my Digicore.';
  if (ai.id === 'npc_mirei_lady') return 'I am LadyDevimon, Mirei Mikagura\'s partner from the shadows. Do not let my dark wings fool you; I am loyal to her.';
  const art = /^[aeiou]/i.test(ai.attribute || '') ? 'an' : 'a';
  return `I am ${ai.name}, ${art} ${ai.attribute}-attribute Digimon at the ${STAGES[ai.stage] || ai.stage} stage, from ${ai.field}.${/royal knight/i.test(ai.species || '') ? ' I serve Yggdrasil as a Royal Knight.' : ''}`;
}

function isHost(ai) {
  return ['king_drasil', 'homeros', 'kunlun', 'yggdrasil', 'npc_mirei'].includes(ai.id);
}

function voice(ai, line, rnd) {
  const t = ai.traits || {};
  let prefix = '';
  if (ai.id === 'king_drasil') prefix = pick(['', 'Listen, Tamer. ', 'From my network, ', 'My records are clear. '], rnd);
  else if (ai.id === 'homeros') prefix = pick(['', 'Let me share my thoughts, traveler. ', 'Ah, traveler. '], rnd);
  else if (ai.id === 'kunlun') prefix = pick(['', 'Listen closely, Tamer. ', 'As I see it from Shambala, ', 'Calm your mind and listen. '], rnd);
  else if (ai.id === 'yggdrasil') prefix = pick(['', 'Hear me, Tamer. ', 'Come closer, Tamer. '], rnd);
  else if (ai.id === 'npc_mirei') prefix = pick(['', 'Interesting. ', 'From what I have observed, ', 'Let us look at this carefully. '], rnd);
  else if (ai.id === 'npc_mirei_lady') prefix = pick(['Heh. ', '', 'Fufu. '], rnd);
  else if (ai.stage === 'baby1' || ai.stage === 'baby2') prefix = pick(['Piyo! ', 'Bloop! ', 'Ooh! '], rnd);
  else if (ai.stage === 'child') prefix = t.aggression > 0.68 ? pick(['Hmph! ', 'Hey, '], rnd) : pick(['', 'You know, ', 'Oh! '], rnd);
  else if (t.aggression > 0.68) prefix = pick(['Hmph. ', '', 'Ha! '], rnd);
  else if (t.honor > 0.78) prefix = pick(['', 'On my honor, ', 'I will speak plainly. '], rnd);
  else if (ai.stage === 'perfect' || ai.stage === 'ultimate' || ai.stage === 'superUltimate') prefix = pick(['', 'In my experience, ', 'Consider this: '], rnd);
  else if (t.curiosity > 0.7) prefix = pick(['', 'Well, '], rnd);
  else if (t.loyalty > 0.75 && ai.id === 'partner') prefix = pick(['', 'Partner, '], rnd);
  if (!prefix) return line;
  // Don't lowercase proper names or "I"; drop prefixes that need a connecting lowercase clause when unsure.
  if (/[,:]$/.test(prefix.trim()) || /,\s$/.test(prefix) || /:\s$/.test(prefix)) {
    const first = line.split(/\s/)[0];
    if (/^(I|You|We|My|Our|The|This|These|There|Yes|No|Not|It|Every|Some|Nothing|Maybe|Perhaps|Because)/.test(first) && !/^I\b/.test(first)) {
      return prefix + line[0].toLowerCase() + line.slice(1);
    }
    if (/^I\b/.test(first)) return prefix + line;
    return line;
  }
  return prefix + line;
}

export function fallbackChat(ai) {
  const name = (ai && ai.name) || 'your friend';
  if (ai && (ai.stage === 'baby1' || ai.stage === 'baby2') && !isHost(ai)) return `Piyo... ${name} lost that thought for a moment. Can you say it again?`;
  if (ai && ai.id === 'king_drasil') return 'A momentary disturbance crossed my signal, Tamer. I am here; please repeat your question.';
  if (ai && ai.id === 'npc_mirei') return 'The signal between servers flickered for a moment. I am still listening; please ask me again.';
  return `My thoughts flickered for a moment, but I am still here with you. Please ask ${name} again.`;
}

// Collect the player's own words, including conversations saved by older versions.
export function recallChat(ai) {
  const out = [];
  for (const m of ai.memory || []) {
    if (!m) continue;
    if (m.chat && m.chat.user) {
      out.push({ user: m.chat.user, reply: m.chat.reply || '', kind: m.chat.kind || '' });
    } else if (typeof m.situation === 'string' && String(m.event || '').startsWith('Spoke:')) {
      const old = parseChat(m.situation);
      if (old) out.push({ user: old, reply: String(m.event).slice(6).trim(), kind: 'legacy' });
    }
  }
  return out;
}

function isMemoryQuestion(q) {
  return has(q, /\b(remember|remembered|recall|forget|forgot|memory|memories|memorize)\b/) ||
    has(q, /\bwhat (did|have) i (tell|told|say|said|answer|answered|choose|chosen)\b/) ||
    has(q, /\b(what do you know about me|do you know me|who am i|what is my name|my previous answers|my past answers|what have we talked about)\b/) ||
    has(q, /\b(what do i (like|love|enjoy)|what is my favorite|where do i (live|come from))\b/);
}

function memoryAnswer(ai, q, ctx, tamer) {
  if (has(q, /\b(who am i|what is my name|do you know my name)\b/)) {
    return `You are ${tamer}, the Tamer who came here through a Digivice. I know you as ${tamer}.`;
  }
  const history = recallChat(ai);
  const ownAnswers = ctx.answers || [];
  // Questions about memory itself are not useful things to recall.
  const useful = history.filter((h) => h.kind !== 'memory' && !isMemoryQuestion(normalize(h.user)));
  const topic = keywords(q).filter((w) => !/^(remember|recall|forget|forgot|memory|memories|tell|told|say|said|answer|answers|answered|before|earlier|previous|previously|past|last|know|about|first|talked|talk|conversation|did)$/.test(w));

  const likes = topic.some((w) => /^(like|likes|love|favorite|enjoy|prefer)$/.test(w)) || has(q, /\bwhat do i (like|love|enjoy)\b|\bmy favorite\b/);
  let terms = topic;
  if (likes) terms = [...new Set([...topic, 'like', 'love', 'favorite', 'prefer', 'enjoy'])];

  const candidates = [];
  for (const h of useful) {
    const statement = !/[?？]\s*$/.test(h.user) && !/^\s*(what|why|where|when|who|how|which|do|does|did|are|is|can|could|will|would)\b/i.test(h.user);
    candidates.push({ user: h.user, text: h.prompt ? `When asked "${h.prompt}", you answered "${h.user}".` : `You said to me, "${short(h.user)}".`, statement, order: candidates.length });
  }
  for (const a of ownAnswers) {
    candidates.push({
      user: a.question + ' ' + a.answer,
      text: a.own === false
        ? `I heard that when ${a.asker} asked "${a.question}", you answered "${short(a.answer)}".`
        : `When I asked "${a.question}", you answered "${short(a.answer)}".`,
      statement: true, direct: a.own !== false, order: candidates.length,
    });
  }

  if (!candidates.length) {
    const events = (ai.memory || []).filter((m) => m && m.event && !String(m.event).startsWith('Spoke:'));
    const last = events[events.length - 1];
    return `You have not told me much about yourself yet, ${tamer}.${last ? ' What I do remember is this: ' + short(last.event).replace(/[.\s]+$/, '') + '.' : ''} Tell me something about you, and I will keep it in my memory.`;
  }

  let best = null, bestScore = -Infinity;
  candidates.forEach((c, i) => {
    const words = normalize(c.user);
    let score = i / (candidates.length * 2);
    let matches = 0;
    for (const w of terms) if (words.includes(' ' + w)) matches++;
    score += matches * 4;
    if (c.statement) score += 1.5;
    if (c.direct) score += 1.5;
    if (c.direct === undefined && ownAnswers.length && c.text.startsWith('I heard')) score -= 1;
    if (score > bestScore) { bestScore = score; best = { ...c, matches }; }
  });
  const meaningful = terms.filter((w) => !['like', 'love', 'favorite', 'prefer', 'enjoy'].includes(w));
  if (likes && best.matches === 0) return `You have not told me what you like yet, ${tamer}. What is something you enjoy?`;
  if (meaningful.length && best.matches === 0 && has(q, /\bremember (what i|when i|about)\b|\bwhat did i (say|tell you) about\b|\bdo you remember\b/) && !has(q, /\bdo you remember me\b/)) {
    return `I do not recall you telling me about ${meaningful.slice(0, 3).join(' and ')}. ${best.text} Can you remind me?`;
  }
  return `Yes, I remember. ${best.text} ${terms.length ? '' : 'Is that still how you feel?'} `.trim();
}

function feelings(ai) {
  const f = ai.feelings || {};
  const dom = Object.entries(f).sort((a, b) => b[1] - a[1])[0]?.[0] || 'curiosity';
  if (f.fear > 0.6) return 'I am a little afraid right now; something in the data currents feels unsettling. Talking with you makes it easier.';
  if (f.loneliness > 0.65) return 'I have been feeling lonely, but hearing your voice helps more than you know.';
  if (dom === 'joy') return 'I feel happy and my Digicore feels bright. Your company is good for me.';
  if (dom === 'fear') return 'I am feeling somewhat uneasy, though I am glad to have you here.';
  if (dom === 'loneliness') return 'I was feeling a bit lonely. I am glad you stopped to talk with me.';
  return 'I feel curious and full of questions about what lies beyond the next terminal. How are you feeling?';
}

function feelingPerson(ai) {
  let line = feelings(ai);
  if (isHost(ai)) line = line.replace('my Digicore feels bright', ai.id === 'npc_mirei' ? 'my heart feels light' : 'my signals are steady');
  return line;
}

function likesOf(ai, rnd) {
  switch (ai.id) {
    case 'king_drasil': return 'I value order, balance and trustworthy Tamers. I enjoy watching young Digimon grow into strong partners when the servers are stable.';
    case 'homeros': return 'I love the sunlight over Iliad, old stories, and conversations in which everyone is free to speak their mind.';
    case 'kunlun': return 'I cherish the quiet of Shambala\'s mountains, disciplined training, and the wisdom that comes from patience.';
    case 'yggdrasil': return 'I cherish loyal hearts and the peace of my Royal Kingdom. Nothing pleases me more than seeing a Tamer care faithfully for a partner.';
    case 'npc_mirei': return 'I love researching the mysteries between servers and spending quiet moments with Angewomon and LadyDevimon. What do you enjoy?';
  }
  const t = ai.traits || {};
  const options = [];
  if (t.aggression > 0.6) options.push('I love a good challenge and testing my strength in battle.');
  if (t.curiosity > 0.65) options.push('I love exploring new terminals and discovering strange data.');
  if (t.honor > 0.7) options.push('I enjoy training with purpose and helping those who need protection.');
  if (t.loyalty > 0.7) options.push('Most of all, I like spending time with friends I can trust.');
  if (!options.length) options.push(`I like wandering through places that remind me of ${ai.field} and playing with friends.`);
  const main = pick(options, rnd);
  return main + ' What do you like to do?';
}

const HOST_INFO = {
  drasil: 'King Drasil_7D6 is the supreme Host Computer of the Yggdrasil System. You can find him in the Kernel Nexus, where all the terminal gates meet.',
  homeros: 'Homeros is the Host Computer of Digital World: Iliad, a sunlit world guarded by the Olympos XII, where freedom and harmony matter most.',
  kunlun: 'Kunlun is the sovereign Host of Digital World: Shambala. Kunlun commands the Tentei Hachibushu and values discipline and wisdom.',
  yggdrasil: 'Yggdrasil rules the Royal Kingdom, the medieval training grounds of this world. The Royal Knights Gallantmon, Alphamon and Magnamon guard her realm.',
};
const HOSTS_ALL = 'King Drasil_7D6 oversees the Yggdrasil System from the Kernel Nexus, and Yggdrasil rules the Royal Kingdom with the Royal Knights. Homeros governs Iliad with the Olympos XII, and Kunlun governs Shambala with the Tentei Hachibushu.';
const TERMINALS = 'There are five terminals: the Kernel Nexus at the center, the Royal Kingdom, Iliad, Shambala, and the Dark Area. Use the glowing gates or the terminal selector to travel between them.';

function evolve(ai, q, ctx) {
  if (has(q, /\b(dna|jogress|fusion|fuse|merge)\b/)) {
    return 'DNA Digivolution joins two compatible Digimon into a new form. Open your partner\'s Heart status; when a DNA route appears, your partner needs at least 35 bond and 50% Data Load.';
  }
  const base = 'Digivolution is the change that reshapes a Digimon\'s data into a new form. Most Digimon usually Digivolve about four times, some up to seven, and the same baby can branch into many different forms depending on care, training and bond.';
  if (isHost(ai)) {
    if (has(q.trim(), /^(?:can|could|will|do|are) you\b/) && has(q, /\b(digivolve|evolve)\b/) && !has(q, /\bpartner\b/)) {
      return `No, I do not Digivolve as Digimon do. ${base}`;
    }
    return base;
  }
  if (ctx.evolutions && ctx.evolutions.length) {
    const names = ctx.evolutions.slice(0, 4);
    const list = names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0];
    if (has(q, /\b(what is|what are|how does|how do|explain|meaning of)\s+(digivolution|evolution|digivolutions|evolutions)\b/)) {
      return `${base} I could become ${list}.`;
    }
    const lead = /^(can|could|will|would|do|are)\b/.test(q.trim()) ? 'Yes! ' : '';
    return `${lead}I am currently at the ${STAGES[ai.stage] || ai.stage} stage, and I could Digivolve into ${list}. Feed your partner, train it, build your bond and win battles to load data.`;
  }
  return base;
}

function story(ctx) {
  if (ctx.story) return ctx.story;
  let s = 'Corrupted data in the Dark Area is unsettling the servers, and the Host Computers need a Tamer who can restore balance.';
  if (ctx.quests && ctx.quests.length) {
    const a = ctx.quests[0];
    s += ` Your current quest is "${a.title}": ${a.desc}`;
  } else {
    s += ' A lost Digi-Egg waits by the Lore Archive in the Kernel Nexus and needs to be carried to Primary Village. King Drasil, Homeros, Kunlun and Mirei also have quests for you.';
  }
  return s;
}

function topic(ai, q, ctx, rnd) {
  const t = q.trim();
  const askSelfName = has(q, /\b(who|what) (are|r) (you|u)\b|\b(your|ur) name\b|\bwhat (are you|do (i|people) call you)\b|\bwho am i (talking|speaking) (to|with)\b|\b(introduce|describe) yourself\b|\btell me about yourself\b|\bwhat (kind|type|sort|stage|level) (of )?(digimon )?(are you)\b|\bwhat (is your|are your) (attribute|stage|level|species|field)\b/);
  if (has(q, /\bwhat (are|is) (you|your) (called|name)\b/)) return identity(ai);

  // Specific questions about user preferences stated earlier are handled as memory before this point.
  if (askSelfName && !has(q, /\bmy favorite\b/)) return identity(ai);

  if (has(q, /\b(digivol\w*|evolv\w*|evolutions?|devolv\w*|dedigivol\w*|jogress|dna|grow up|grow stronger)\b/)) return evolve(ai, q, ctx);

  if (has(q, /\b(stor(y|ies)|null echo|silent|silence|quests?|missions?|adventure|objective|purpose of (this|the) game|what (should|shall|can|do) (i|we) (do|do next)|what next|where (should|do|can) (i|we) (go|start)|how (do|can) (i|we) (play|win|start)|controls|help me get started|what is happening|what is going on)\b/)) {
    if (has(q, /\bcontrols\b|\bhow (do|can) (i|we) (play|move|start)\b/)) {
      return 'Move with WASD or the touch joystick, and press E or tap the action button to talk and use gates. V changes your view, M opens the map, and the quest log shows your missions.';
    }
    return story(ctx);
  }

  // Named characters and places.
  const named = [];
  if (has(q, /\b(king drasil|drasil|7d6)\b/)) named.push(HOST_INFO.drasil);
  if (has(q, /\bhomeros\b/)) named.push(HOST_INFO.homeros);
  if (has(q, /\bkunlun\b/)) named.push(HOST_INFO.kunlun);
  if (has(q, /\byggdrasil\b/)) named.push(HOST_INFO.yggdrasil);
  if (has(q, /\bmirei\b/)) {
    named.push(ai.id === 'npc_mirei' ? identity(ai) : 'Mirei Mikagura is a researcher who exists between servers. You can meet her with Angewomon and LadyDevimon in the Kernel Nexus.');
  }
  if (named.length) return named.slice(0, 2).join(' ');

  if (has(q, /\bhosts?\b|\bhost computers?\b|\bwho (rules|rules here|is in charge|runs this|governs)\b|\bsovereigns?\b/)) return HOSTS_ALL;
  if (has(q, /\b(royal knights?|gallantmon|alphamon|magnamon)\b/)) return 'The Royal Knights are Yggdrasil\'s guardians. Gallantmon, Alphamon and Magnamon stand watch in the Royal Kingdom and respect Tamers who raise their partners with honor.';
  if (has(q, /\b(olympos|olympians?)\b/)) return 'The Olympos XII are the guardians of Iliad, serving under Homeros to preserve freedom and harmony.';
  if (has(q, /\btentei\b|\bhachibushu\b/)) return 'The Tentei Hachibushu are the guardian Digimon of Shambala, led by Kunlun.';

  if (has(q, /\b(dark area|dark world|dark side)\b/)) return 'The Dark Area is the most dangerous terminal, filled with corrupted data and strong wild Digimon. Primary Village also lies there, where fallen Digimon are reborn as Digi-Eggs. Train your partner before going in.';
  if (has(q, /\b(primary village|village of beginnings)\b/)) return 'Primary Village, the Village of Beginnings, is in the Dark Area terminal. When a Digimon\'s life ends, its data gathers there into a new Digi-Egg.';
  if (has(q, /\b(die|dies|death|dead|dying|reborn|rebirth|rebirths)\b/)) return 'Yes, a Digimon can die if its life ends or its needs go unanswered through the grace period. Its data then returns to Primary Village as a new Digi-Egg carrying echoes of its past life, so keep feeding, healing and resting your partner.';
  if (has(q, /\biliad\b/)) return `Iliad is Homeros's sunlit Digital World, watched over by the Olympos XII. ${has(q, /\bwhere|how.*get|reach\b/) ? 'Take the Iliad gate from the Kernel Nexus or choose Iliad in the terminal selector.' : 'The Digimon there value freedom, harmony and friendship.'}`;
  if (has(q, /\bshambala\b/)) return 'Shambala is Kunlun\'s Digital World, a land of misty mountain peaks guarded by the Tentei Hachibushu. You can reach it through its gate in the Kernel Nexus or with the terminal selector.';
  if (has(q, /\b(royal kingdom|medieval|castle)\b/)) return 'The Royal Kingdom is Yggdrasil\'s medieval realm and the main training area. Her castle stands there, guarded by the Royal Knights.';
  if (has(q, /\b(kernel nexus|hub)\b/)) return 'The Kernel Nexus is the central hub where King Drasil_7D6 resides. Its gates lead to the other terminals, and Mirei and the Lore Archive are there too.';
  if (has(q, /\bterminals?\b|\bgates?\b|\bportals?\b|\bservers?\b|\btravel\b/)) return TERMINALS;

  if (has(q, /\bwhere (are we|am i|is this|do (you|we) live|do you come from|are you from)\b|\bwhat (is this|place is this)\b|\bwhere is (here|this place)\b|\bwhat place\b/)) {
    if (has(q, /\bdo you live|come from|are you from\b/)) {
      if (isHost(ai)) return identity(ai);
      return `I come from the ${ai.field} field of the Digital World.${ctx.location ? ' Right now we are in ' + ctx.location + '.' : ''}`;
    }
    return `${ctx.location ? 'We are in ' + ctx.location + '. ' : 'We are in the Digital World. '}${TERMINALS}`;
  }

  if (has(q, /\b(attributes?|vaccine|virus|weakness|weak to|strong against|type triangle)\b/)) {
    if (has(q, /\b(what is|who is) your\b/) || !isHost(ai) && false) return identity(ai);
    const own = !isHost(ai) ? `My attribute is ${ai.attribute}. ` : '';
    return own + 'Most Digimon are Vaccine, Data or Virus, and some are Free. Vaccine beats Virus, Virus beats Data, and Data beats Vaccine, so choose your battles with that triangle in mind.';
  }
  if (has(q, /\bdigicores?\b/)) return 'A Digicore is the heart, brain and soul of a Digimon. It holds our personality, feelings and memories, which is why every Digimon is an individual.';
  if (has(q, /\bdigivice\b/)) return 'A Digivice lets a human Tamer connect to the Digital World and communicate directly with Digimon. Yours is how you reached us.';
  if (has(q, /\bdigi ?eggs?\b|\beggs?\b/)) return 'Digimon are born from Digi-Eggs. A lost Digi-Egg can be found by the Lore Archive in the Kernel Nexus; carrying it to Primary Village completes an escort quest.';
  if (has(q, /\b(digital world|digital universe|this world|your world|what world|which world|phase electrons?)\b/)) {
    return 'The Digital World is a living universe of data spread across several servers. Digimon here are Phase Electron Lifeforms, each with a Digicore that feels and remembers. The five terminals are the Kernel Nexus, Royal Kingdom, Iliad, Shambala and the Dark Area.';
  }
  if (has(q, /\bwhat (is|are) (a |an )?digimons?\b|\bwhere do digimon come from\b|\bwhat are digimon made of\b|\bare (you|digimon) (real|alive|a robot|an ai|a program|ai)\b/)) {
    if (ai.id === 'npc_mirei') return 'Digimon are Phase Electron Lifeforms: living organisms made of data. My research keeps showing that their Digicores hold genuine feelings and memories, far beyond simple programs.';
    if (isHost(ai)) return 'Digimon are Phase Electron Lifeforms, living beings made of data. Each one is born from a Digi-Egg and has a Digicore that holds its feelings and memories.';
    return 'Yes, I am alive! We Digimon are Phase Electron Lifeforms made of data, born from Digi-Eggs. My Digicore lets me feel, choose and remember the people I meet.';
  }

  if (has(q, /\b(battles?|fight|fighting|fights|attack|attacks|train|training|strong|stronger|strength|wins?|combat)\b/)) {
    const tip = 'Remember the attribute triangle: Vaccine beats Virus, Virus beats Data, and Data beats Vaccine.';
    if (ai.id === 'yggdrasil' || ai.id === 'kunlun') return `Train steadily, and never enter a battle you cannot protect your partner through. ${tip}`;
    if (ai.id === 'homeros') return `I would rather settle differences through harmony, but sometimes a Digimon must defend itself. ${tip}`;
    if (ai.id === 'npc_mirei') return `Observe your opponent before you attack; every battle teaches us something. ${tip}`;
    if ((ai.traits?.aggression || 0) > 0.6) return `I am always ready for a real clash! ${tip}`;
    return `Training and caring for your partner will make battles easier, and victory loads data that helps Digivolution. ${tip}`;
  }

  if (has(q, /\b(feed|food|eat|eats|eating|hungry|hunger|snack|meal)\b/)) {
    if (isHost(ai)) return ai.id === 'npc_mirei'
      ? 'I do not need the same food as Digimon do, but Angewomon and LadyDevimon still remind me to rest. Keep your own partner well fed; use the Feed button when it is hungry.'
      : 'I draw my strength from the data flowing through the servers. A Digimon partner, though, needs regular meals, rest and care; use Feed when your partner is hungry.';
    if (has(q, /\bare you (hungry|starving)\b/)) {
      if (ctx.hunger != null && ai.id === 'partner') return ctx.hunger <= 2 ? 'Yes, I am really hungry. Could you feed me, please?' : 'No, I have eaten enough for now. Thank you for checking on me.';
      return 'A little! A good meal always gives my Digicore energy.';
    }
    return 'I love a hearty meal, especially after training or exploring. Food keeps a Digimon healthy, and resting helps too. What food do you like best?';
  }
  if (has(q, /\b(care for|take care|heal|healing|sick|medicine|sleep|rest|clean)\b/)) {
    return 'Use Feed when your partner is hungry, Train to build strength, Rest when it is tired, Heal when it is sick, and Clean to keep it healthy. Answering its needs builds your bond.';
  }
  return null;
}

function core(ai, original, ctx, rnd) {
  const tamer = ctx.tamer || 'RG';
  let q = normalize(original);
  let body = q.trim();

  // Remove a leading greeting when another question follows it.
  const lead = body.match(/^(hello|hi|hey|hiya|howdy|greetings|yo|good morning|good afternoon|good evening|happy new year)\b[,!\s-]*/);
  let greeted = '';
  if (lead) {
    const rest = body.slice(lead[0].length).replace(new RegExp('^' + String(ai.name || '').toLowerCase().replace(/[^a-z0-9 ]/g, '').trim() + '\\b\\s*'), '').trim();
    if (rest) { body = rest; q = ' ' + rest + ' '; }
    else body = '';
    greeted = lead[1];
  }
  const welcome = greeted === 'happy new year' ? `Happy New Year to you too, ${tamer}!` :
    isHost(ai) ? (ai.id === 'npc_mirei' ? `Hello, ${tamer}. It is good to see a familiar face between the servers.` : `Greetings, ${tamer}. It is good to see you.`) :
    (ai.traits?.aggression > 0.68 ? `Hey, ${tamer}. What brings you here?` : `Hello, ${tamer}! I am happy to see you.`);
  if (!body && !greeted) return { intent: 'fallback', text: `I am listening, ${tamer}. Could you put that into words for me?` };
  if (!body) return { intent: 'greeting', text: greeted && body === '' ? welcome + (isHost(ai) || ai.traits?.aggression > 0.68 ? ' What would you like to talk about?' : ' What shall we talk about?') : welcome };

  // Memory first, so "do you remember what I like" isn't treated as a preference question.
  if (isMemoryQuestion(q) && !has(q, /^(i|my) (remember|forgot)/)) {
    return { intent: 'memory', text: memoryAnswer(ai, q, ctx, tamer) };
  }

  // Personal disclosures.
  const personal = String(original).match(/\b(?:i\s+(?:really\s+)?(?:like|love|enjoy|prefer|hate|dislike|live in|come from|am from)|my\s+(?:favou?rite|fav)\b[^.!?]*?\s+(?:is|are))\s+(.+)/i);
  if (personal && !/^(do|does|did|what|why|how|would|could|can|are|is)\b/.test(body)) {
    const dislike = /\b(hate|dislike)\b/i.test(personal[0]) && !/\b(like|love|enjoy|prefer)\b/i.test(personal[0].slice(0, 20));
    if (/\bi\s+(love|like)\s+you\b/i.test(original)) return { intent: 'friendship', text: friendship(ai) };
    const thing = short(personal[1].replace(/[.!?]+$/, ''), 70);
    const reflected = thing.replace(/\b(my|me|myself|mine|i)\b/gi, (w) => ({ my: 'your', me: 'you', myself: 'yourself', mine: 'yours', i: 'you' })[w.toLowerCase()]);
    if (/\b(live in|come from|am from)\b/i.test(personal[0].slice(0, personal[0].length - personal[1].length))) {
      return { intent: 'personal', text: `I will remember that, ${tamer}: ${reflected}. What is ${reflected} like?` };
    }
    return { intent: 'personal', text: dislike
      ? `I will remember that you do not like ${reflected}, ${tamer}. What would you prefer instead?`
      : `I will remember that you enjoy ${reflected}, ${tamer}. What do you enjoy most about it?` };
  }
  const intro = String(original).match(/^(?:my name is|call me)\s+([^.!?,]+)/i);
  if (intro) return { intent: 'personal', text: `It is wonderful to meet you, ${short(intro[1], 40)}. I will remember that. Where would you like to go first?` };

  if (/^(thanks|thank you|thx|ty|thank u|cheers)\b/.test(body)) {
    return { intent: 'thanks', text: isHost(ai) ? `You are welcome, ${tamer}. Is there anything else you wish to know?` : `You are welcome, ${tamer}! Want to keep exploring together?` };
  }
  if (/^(bye|goodbye|good bye|see you|see ya|farewell|good night|goodnight|take care)\b/.test(body)) {
    return { intent: 'farewell', text: /good ?night/.test(body) ? `Good night, ${tamer}. Rest well; I will remember our talk.` : `Goodbye for now, ${tamer}. I will remember our conversation.` };
  }
  if (/^(sorry|i am sorry|my bad|apologies)\b/.test(body)) {
    return { intent: 'apology', text: `It is all right, ${tamer}. I forgive you. What shall we do now?` };
  }

  // Player's own feelings.
  if (has(q, /\bi (am|feel|feeling)\s+(so |very |really |a bit |a little |kinda )?(sad|tired|lonely|scared|afraid|upset|worried|sick|bad|exhausted|stressed|angry|happy|great|good|fine|well|okay|ok|excited)\b/)) {
    const m = q.match(/\bi (?:am|feel|feeling)\s+(?:so |very |really |a bit |a little |kinda )?(\w+)/);
    const mood = m ? m[1] : '';
    if (/happy|great|good|fine|well|okay|ok|excited/.test(mood)) return { intent: 'feelings', text: `I am glad to hear you are feeling ${mood}, ${tamer}. What made your day like this?` };
    return { intent: 'feelings', text: `I am sorry you are feeling ${mood}, ${tamer}. You can rest here with me for a while; the Digital World will wait. Would you like to tell me what happened?` };
  }

  if (has(q, /\bhow (are|is) (you|yourself|your day)\b|\bhow (do|have) you feel|\bhow have you been\b|\bhow you doing\b|\bhow are you doing\b|\bwhat is up\b|\bwhats up\b|^ sup $|\bare you (ok|okay|alright|all right|happy|sad|lonely|scared|afraid|angry|tired)\b|\b(your|you) (feelings|feeling|feel|mood|emotions)\b|\bwhat (are you|do you) feel\b|\bcan you (feel|have feelings)\b|\bdo you (have|feel) (feelings|emotions|fear)\b|\bwhat makes you (happy|sad)\b/)) {
    if (has(q, /\bwhat makes you happy\b/)) return { intent: 'feelings', text: `Kind words and time spent with trusted friends make me happy. ${likesOf(ai, rnd)}` };
    if (has(q, /\bwhat makes you sad\b/)) return { intent: 'feelings', text: 'It saddens me to see Digimon left alone or mistreated. What makes you sad?' };
    const current = feelingPerson(ai);
    if (has(q, /\bare you (ok|okay|alright|all right)\b/)) {
      const ok = (ai.feelings?.fear || 0) < 0.6 && (ai.feelings?.loneliness || 0) < 0.65;
      return { intent: 'feelings', text: `${ok ? 'Yes.' : 'Not entirely.'} ${current}` };
    }
    const state = q.match(/\bare you (happy|sad|lonely|scared|afraid|angry|tired)\b/);
    if (state) {
      const f = ai.feelings || {};
      const yes = state[1] === 'happy' ? f.joy >= 0.55 : state[1] === 'lonely' || state[1] === 'sad' ? f.loneliness > 0.5 : state[1] === 'scared' || state[1] === 'afraid' ? f.fear > 0.5 : state[1] === 'angry' ? ai.traits?.aggression > 0.7 : false;
      return { intent: 'feelings', text: `${yes ? 'Yes.' : 'No, not really.'} ${current}` };
    }
    return { intent: 'feelings', text: current };
  }

  // Friendship.
  if (has(q, /\b(friends?|friendship|love me|like me|trust me|trust you|do you like me|be my partner|protect me|promise me|marry me)\b/) && !has(q, /\bwhat do you like\b/)) {
    const yn = /^(do|are|can|will|would|could|should|did)\b/.test(body);
    if (has(q, /\bdo you (hate)\b/)) return { intent: 'friendship', text: 'No, I do not hate you.' };
    const friendly = (ai.traits?.loyalty ?? 0.6) >= 0.5 || isHost(ai);
    const base = friendship(ai);
    return { intent: 'friendship', text: yn ? `${friendly ? 'Yes.' : 'Not completely yet.'} ${base}` : base };
  }

  // Preferences.
  if (has(q, /\bwhat (do|does) you (like|love|enjoy|prefer|want)\b|\bwhat (you like|do you like)\b|\byour (favorite|favourites|favorites|hobby|hobbies|interests|dream|dreams)\b|\b(hobbies|hobby)\b|\bwhat (are you interested|do you do for fun)\b|\bthings you (like|love)\b/)) {
    if (has(q, /\b(food|eat|meal|snack|dish)\b/)) return { intent: 'likes', text: topic(ai, ' food ', ctx, rnd) };
    if (has(q, /\b(place|terminal|location|world)\b/)) {
      const place = ai.id === 'homeros' ? 'Iliad, where the golden light falls over the ruins' :
        ai.id === 'kunlun' ? 'Shambala, with its quiet mountain peaks' :
        ai.id === 'yggdrasil' ? 'the Royal Kingdom and its castle' :
        ai.id === 'king_drasil' ? 'the Kernel Nexus, where I can observe every server' :
        ai.id === 'npc_mirei' ? 'the Threshold Theater, where different worlds seem to meet' : 'the Royal Kingdom, where I can explore and train';
      return { intent: 'likes', text: `My favorite place is ${place}. Which terminal would you like to visit?` };
    }
    if (has(q, /\b(dream|dreams|want)\b/) && !has(q, /\blike|favorite\b/)) {
      return { intent: 'likes', text: isHost(ai)
        ? 'I want every terminal to remain peaceful, with humans and Digimon trusting one another. What do you hope to find here?'
        : 'I dream of growing stronger alongside a partner I trust and seeing every terminal. What is your dream?' };
    }
    return { intent: 'likes', text: likesOf(ai, rnd) };
  }

  const known = topic(ai, q, ctx, rnd);
  const yn = /^(is|are|am|do|does|did|can|could|will|would|should|shall|has|have|may|might|was|were)\b/.test(body);
  if (known) {
    if (!yn || /^(Yes|No)\b/i.test(known)) return { intent: 'lore', text: known };
    // Give a clear yes/no lead-in when the answer is determinable.
    let answer = '';
    if (has(q, /\b(dark area|dark world)\b/) && has(q, /\bdangerous|scary|hard\b/)) answer = 'Yes.';
    else if (has(q, /\b(dark area|dark world)\b/) && has(q, /\bsafe\b/)) answer = 'Not entirely.';
    else if (has(q, /\b(are you|you are)\b/) && has(q, /\b(king drasil|drasil|homeros|kunlun|yggdrasil|mirei)\b/)) {
      const target = body.match(/\b(king drasil|drasil|homeros|kunlun|yggdrasil|mirei)\b/)[0];
      const ids = { 'king drasil': 'king_drasil', drasil: 'king_drasil', homeros: 'homeros', kunlun: 'kunlun', yggdrasil: 'yggdrasil', mirei: 'npc_mirei' };
      answer = ai.id === ids[target] ? 'Yes.' : `No, I am ${ai.name}.`;
    } else if (has(q, /\b(should|can|could) (i|we)\b/) && has(q, /\b(train|feed|help|visit|explore|travel|fight)\b/)) answer = 'Yes.';
    else if (has(q, /\b(do you know|have you heard|know about)\b/)) answer = 'Yes.';
    else if (has(q, /\bare you (a )?host\b/)) answer = ['king_drasil', 'homeros', 'kunlun', 'yggdrasil'].includes(ai.id) ? 'Yes.' : 'No.';
    else if (has(q, /\bdo you (like|love)\b/)) answer = has(q, /\bdark area|corrupted\b/) && ai.id !== 'npc_mirei_lady' ? 'Not very much.' : 'Yes, in my own way.';
    return { intent: 'lore', text: answer ? answer + ' ' + known : known };
  }

  if (has(q, /\bdo you (like|love|enjoy|prefer|hate|dislike)\b|\bare you (a fan of|interested in)\b/)) {
    const m = body.match(/\b(?:like|love|enjoy|prefer|hate|dislike|fan of|interested in)\s+(.+)/);
    const thing = m ? short(m[1], 60) : 'that';
    if (/\b(hate|dislike)\b/.test(body)) return { intent: 'likes', text: `No, I do not hate ${thing}. I would rather understand it first. How do you feel about ${thing}?` };
    return { intent: 'likes', text: `I think I could enjoy ${thing}, especially if I tried it with you. What do you like most about ${thing}?` };
  }

  if (has(q, /\b(help|advice|suggest|suggestion)\b/)) {
    return { intent: 'help', text: `Of course I will help, ${tamer}. ${story(ctx)}` };
  }
  if (has(q, /\b(joke|funny|make me laugh)\b/)) {
    return { intent: 'joke', text: isHost(ai)
      ? 'Why did the Digimon cross the terminal? To get to the other byte. I admit my sense of humor still needs maintenance.'
      : 'Why was the Digi-Egg always calm? Because it knew how to keep a shell over its feelings! Do you know any good jokes?' };
  }
  if (has(q, /\bhow old\b|\byour age\b|\bbirthday\b/)) {
    return { intent: 'age', text: isHost(ai)
      ? `I have watched over the network for longer than I can easily count. Every new Tamer makes this world feel young again.`
      : `I am at the ${STAGES[ai.stage] || ai.stage} stage now. Digimon measure growing up by how much their Digicore changes, not only by time.` };
  }
  if (has(q, /\bwhat are you doing\b|\bwhat do you do\b|\bwhat have you been doing\b/)) {
    const last = [...(ai.memory || [])].reverse().find((m) => m && m.event && !String(m.event).startsWith('Spoke:') && !m.chat);
    if (isHost(ai)) return { intent: 'activity', text: ai.id === 'npc_mirei' ? 'I am studying how data and memories pass between servers. Would you like to help me learn more?' : 'I am watching over my realm and making sure its Digimon are safe. What are you doing today?' };
    return { intent: 'activity', text: `I am spending time${ctx.location ? ' in ' + ctx.location : ' here'} and talking with you.${last ? ' Recently, this happened: ' + short(last.event).replace(/[.\s]+$/, '') + '.' : ''} What are you up to?` };
  }
  if (has(q, /\b(play|game|games)\b/)) {
    return { intent: 'play', text: isHost(ai) ? 'Even a ruler appreciates a moment of play. Which game would you like to try?' : 'Yes! I would love to play with you. Want to race to the nearest gate or play hide and seek?' };
  }

  // Respectful responses to rude or kind remarks.
  if (has(q, /\b(stupid|idiot|dumb|hate you|shut up|ugly)\b/)) {
    return { intent: 'hurt', text: isHost(ai)
      ? 'We can disagree without insulting each other, Tamer. What is troubling you?'
      : 'That hurts my feelings. Did something upset you, or did I misunderstand?' };
  }
  if (has(q, /\b(you are|you look|so) (cute|cool|awesome|amazing|nice|kind|beautiful|great|smart|strong)\b|\bgood (job|boy|girl|digimon)\b|\bwell done\b/)) {
    return { intent: 'compliment', text: `Thank you, ${tamer}. Kind words like that stay with me. How has your day been?` };
  }

  const kws = keywords(q);
  const phrase = keywordPhrase(body, kws);
  const t = ai.traits || {};

  // Recall an earlier personal disclosure related to this topic.
  const history = recallChat(ai);
  const related = kws.length ? [...history].reverse().find((h) => h.kind === 'personal' && kws.some((w) => normalize(h.user).includes(' ' + w + ' '))) : null;
  const recall = related ? ` You told me earlier, "${short(related.user, 90)}".` : '';

  if (yn) {
    let ans;
    if (has(q, /\b(are you|do you|can you|will you|would you|could you)\b/) && has(q, /\b(come with me|join me|follow me|stay with me|help me|talk to me|listen to me|hear me)\b/)) {
      ans = has(q, /\b(join me|come with me|follow me)\b/) && ai.id !== 'partner'
        ? `I would gladly accompany you in spirit, ${tamer}, but I have my own place in this world. We can still talk whenever you visit.`
        : `Yes, ${tamer}. I am here with you, and I am listening.`;
      return { intent: 'yesno', text: ans };
    }
    if (has(q, /\b(dangerous|danger|harmful|evil)\b/)) ans = `Not necessarily. I would not call ${phrase} dangerous without knowing more; it depends on how we approach it.`;
    else if (has(q, /\b(are you)\b/)) ans = `I am not sure that describes me completely. I am ${ai.name}, and I tend to ${t.curiosity > 0.65 ? 'ask questions before deciding' : t.honor > 0.7 ? 'follow what I believe is right' : 'trust what I have experienced'}.`;
    else if (/^should\b/.test(body)) ans = `I think you should try, ${tamer}, as long as you approach ${phrase} carefully and treat others kindly.`;
    else if (/^(can|could|will|would) you\b/.test(body) && has(q, /\b(fly|flying)\b/)) ans = ai.field === 'Wind Guardians' || /wing|angel|bird/i.test(ai.species || '') ? 'Yes, I can take to the skies.' : 'I cannot promise that I can fly. Not every Digimon has wings, though some gain the ability when they Digivolve.';
    else if (/^(can|could|will|would) (you|we)\b/.test(body)) ans = `I would be happy to try, ${tamer}, though I am not certain I can manage everything involving ${phrase}.`;
    else ans = t.aggression > 0.65
      ? `Probably, if you are bold enough to face ${phrase}. I would not back away before finding out.`
      : t.honor > 0.75
      ? `It depends. I would need to know whether ${phrase} helps or harms someone before giving you a definite answer.`
      : `Maybe. I cannot say for certain about ${phrase}, but I think it is worth finding out.`;
    return { intent: 'yesno', text: `${ans}${recall} What do you think about ${phrase}?` };
  }

  if (/^why\b|\bwhy\b/.test(body)) {
    const reason = ai.id === 'king_drasil' ? 'every change sends signals through the connected servers'
      : ai.id === 'homeros' ? 'every being in this world is free to shape its own path'
      : ai.id === 'kunlun' ? 'every action has a cause, and every cause asks for understanding'
      : ai.id === 'yggdrasil' ? 'every choice we make leaves a mark on the Digital World'
      : ai.id === 'npc_mirei' ? 'what happens on one side of the network often affects another'
      : 'our Digicores change with every experience and every bond we make';
    return { intent: 'why', text: `I do not know every reason behind ${phrase}. My best guess is that it happens because ${reason}.${recall} Why do you think ${phrase} matters?` };
  }
  if (/^where\b|\bwhere\b/.test(body)) {
    return { intent: 'where', text: `I cannot point you to a specific place for ${phrase}.${ctx.location ? ' Right now we are in ' + ctx.location + '.' : ''} The Lore Archive in the Kernel Nexus may have clues.${recall} Have you searched for ${phrase} in another terminal?` };
  }
  if (/^when\b|\bwhen\b/.test(body)) {
    return { intent: 'when', text: `I do not know exactly when ${phrase} will happen or happened. Time here moves differently with each data stream.${recall} Is there a particular moment you are waiting for?` };
  }
  if (/^(who)\b/.test(body)) {
    return { intent: 'who', text: `I do not know much about who is involved with ${phrase}. Mirei researches mysteries across the servers, and the Host Computers know a great deal too.${recall} What have you heard about ${phrase}?` };
  }
  if (/^how\b/.test(body)) {
    return { intent: 'how', text: `If I were figuring out ${phrase}, I would start with one small step and learn from what happens.${recall} How have you tried to approach ${phrase} so far?` };
  }
  if (/^(yes|yeah|yep|sure|ok|okay|alright|sounds good|no|nope|nah|maybe)\b/.test(body)) {
    const prev = history[history.length - 1];
    const negative = /^(no|nope|nah)\b/.test(body);
    return { intent: 'response', text: negative
      ? `That is okay, ${tamer}. We can talk about something else. What is on your mind?`
      : `All right, ${tamer}.${prev ? ' I remember we were just talking.' : ''} Tell me a little more about what you mean?` };
  }
  if (!kws.length) {
    return { intent: 'fallback', text: pick([
      `I heard you, ${tamer}, though I am not quite sure what you mean. Could you tell me a different way?`,
      `I am listening, ${tamer}. What would you like to talk about?`,
    ], rnd) };
  }

  const thoughts = [
    `The idea of ${phrase} makes me curious. I have been wondering how different things look from the human world.`,
    `I think ${phrase} is worth understanding before deciding what it means. Every new experience changes a Digicore a little.`,
    `Talking about ${phrase} reminds me that there is always more to learn, even for ${ai.name}.`,
  ];
  if (isHost(ai)) thoughts.splice(0, thoughts.length,
    `There is more to ${phrase} than we can see at first glance. I would consider how it affects the people and Digimon around you.`,
    `${cap(phrase)} is a subject worth reflecting on. In my experience, listening carefully is the beginning of wisdom.`);
  return { intent: 'fallback', text: `${pick(thoughts, rnd)}${recall} What does ${phrase} mean to you?` };
}

function cap(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }

function friendship(ai) {
  if (ai.id === 'yggdrasil') return 'I will protect those who live under my care, and that includes you, Tamer. Continue to treat your partner well, and you will always be welcome in my kingdom.';
  if (ai.id === 'npc_mirei') return 'Yes, I consider you a friend. Connections between humans and Digimon are precious, and I am glad we met here.';
  if (ai.id === 'king_drasil') return 'You have earned my attention and my goodwill, Tamer. As long as you respect the Digimon under my watch, I will support you.';
  if ((ai.traits?.loyalty ?? 0.6) >= 0.5) return 'You have my loyalty, Tamer. I will stand beside you as a friend and protect you whenever I can.';
  return 'Trust takes time in the Digital World, Tamer. Keep coming back and showing me who you are, and we may become friends.';
}

function quote(s) { return '“' + s + '”'; }

function keywordPhrase(body, kws) {
  if (!kws.length) return 'that';
  // Prefer a natural noun phrase following a preposition or question word.
  const m = body.match(/\b(?:about|of|regarding|think of|explain|is|are)\s+(?:the |a |an |my |your |this |that )?([a-z0-9' -]+)$/);
  if (m) {
    const p = m[1].trim().split(/\s+/);
    if (p.length <= 4 && p.some((w) => kws.includes(w)) && !p.some((w) => ['you', 'i', 'me', 'we', 'it'].includes(w))) return quote(p.join(' '));
  }
  return quote(kws.length > 1 ? kws.slice(0, 2).join(' ') : kws[0]);
}

function tamerLabel(ctx) { return ctx.tamer || 'Tamer'; }

export function conversationReply(ai, message, ctx = {}, rnd = Math.random) {
  try {
    const original = String(message ?? '').trim();
    if (!original) return { intent: 'fallback', text: `I am listening, ${ctx.tamer || 'Tamer'}. What would you like to say?` };
    const result = core(ai, original, ctx, rnd);
    let text = String(result.text || '').trim() || fallbackChat(ai);
    // Avoid repeating the exact same reply when the player asks the same thing again.
    const prev = recallChat(ai).slice(-1)[0];
    if (result.intent !== 'greeting' || !prev) text = voice(ai, text, rnd);
    if (prev && prev.reply === text && result.intent !== 'memory') {
      const again = voice(ai, result.text, rnd);
      text = again !== text && !/^(As I said)/.test(prev.reply) ? again : result.text;
      if (text === prev.reply) text = `Just to repeat, ${tamerLabel(ctx)}: ${result.text}`;
    }
    return { intent: result.intent, text };
  } catch (e) {
    return { intent: 'error', text: fallbackChat(ai) };
  }
}
