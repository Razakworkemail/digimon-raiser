// Scripted lines for Yggdrasil, the Royal Knights and the partner. Pure data/logic (no DOM), so it can be tested in Node.

const pick = (arr, rnd = Math.random) => arr[Math.floor(rnd() * arr.length)];

// Yggdrasil: calm, regal, wise; protective; strict but caring.
export function yggdrasilLines(st, mem, rnd = Math.random) {
  const out = [];
  if (!st || !st.alive) {
    out.push('A Digimon has returned to data. Grieve, Tamer, then learn. Choose a new egg, and do better by it.');
    return out;
  }
  const n = st.name;
  const danger = (st.warnings || []).filter((w) => !w.soft);
  if (!mem.metYgg) {
    out.push('Welcome to my realm, Tamer. I am Yggdrasil. This world and all its data are under my watch.');
    out.push('You have been entrusted with ' + n + '. Feed it, train it, let it rest, and never let its call go unanswered.');
    return out;
  }
  if (danger.length) {
    out.push('Its data is unravelling: ' + danger[0].label.toLowerCase() + '. Go to it now. I will not watch a partner fade from neglect.');
    return out;
  }
  if (mem.lastSpecies && mem.lastSpecies !== st.species) {
    out.push(n + '... it has changed. Every form is a record of how you cared for it. I see what you have written.');
  }
  if (st.call === 'hunger') out.push('Do you not hear it? ' + n + ' is hungry. A partner\'s hunger is your duty before your glory.');
  else if (st.call === 'strength') out.push(n + ' is drained of strength. A vitamin, Tamer, and gently.');
  else if (st.call === 'bedtime' || (st.night && !st.sleeping)) out.push('It is late. Lights out. Even data must rest, and so must you.');
  if (st.sick) out.push(n + ' is sick. Medicine first, then rest. Battles can wait.');
  if (st.poops >= 3) out.push('This place is filthy. Clean up after it; sickness grows from neglect.');
  if (st.careMistakes >= 4) out.push('I have counted ' + st.careMistakes + ' lapses in your care. Strictness is not cruelty, Tamer. Do better, and I will see that too.');
  else if (st.careMistakes > 0 && rnd() < 0.5) out.push(st.careMistakes + ' mistake' + (st.careMistakes > 1 ? 's' : '') + ' so far. Small cracks become great faults. Mind them.');
  if (st.bond >= 80) out.push('The bond between you shines brightly. This is how Digimon truly grow strong.');
  else if (st.bond < 20) out.push('It does not yet trust you. Trust is earned meal by meal, word by word.');
  if (st.stage === 'baby1' || st.stage === 'baby2') out.push('A young life. Keep it fed, warm and clean, and it will grow.');
  if ((st.stage === 'child' || st.stage === 'adult') && st.battlesAsChild < 15) {
    out.push('Those who seek the Perfect stage must be tested: fifteen battles while still a Child, and a strong record of wins.');
  }
  if (st.stage === 'perfect') out.push('A Perfect-stage partner. Few Tamers reach this far. My Knights have taken notice.');
  const ans = mem.answers || {};
  if (ans.q_why === 0 && rnd() < 0.4) out.push('You told me you raise it to protect it and grow together. Hold to those words.');
  if (ans.q_why === 1 && rnd() < 0.4) out.push('You said you wish to be the strongest. Strength without care is hollow. I am watching.');
  if (!out.length) out.push(pick([
    'The Digital World remembers every kindness and every neglect.',
    'Wild Digimon roam beyond these walls. Some fight among themselves; not all of this world is gentle.',
    'The peaks to the north are dangerous. Stronger Digimon gather there, and dragons circle above.',
    'Rest when it rests. Train when it is strong. Praise it when it earns it.',
    'I rule this world, but a partner is ruled by nothing but the bond you build.',
  ], rnd));
  return out.slice(0, 3);
}

export const YGG_QUESTIONS = [
  { id: 'q_why', text: 'Tell me, Tamer: why do you raise this Digimon?', answers: [
    { t: 'To protect it and grow together', bond: 2, reply: 'A worthy answer. Hold to it.' },
    { t: 'To become the strongest', bond: 0, reply: 'Strength without care is hollow. We shall see.' } ] },
  { id: 'q_ill', text: 'If your partner fell ill while you were busy, what would you do?', answers: [
    { t: 'Drop everything and help it', bond: 2, reply: 'Good. A partner is never an afterthought.' },
    { t: 'Finish my work first', bond: -1, reply: 'Then you may return to find it gone. Choose your priorities wisely.' } ] },
  { id: 'q_weak', text: 'A wild Digimon bullies a weaker one. Do you step in?', answers: [
    { t: 'Yes, we step in', bond: 1, reply: 'Courage tempered by care. Do not throw your partner into fights it cannot win.' },
    { t: 'Not our fight', bond: 0, reply: 'Caution is not cowardice. But remember what you chose.' } ] },
  { id: 'q_rest', text: 'Does your partner rest enough?', answers: [
    { t: 'I turn off the lights on time', bond: 1, reply: 'Then it will grow well.' },
    { t: 'It sleeps whenever it likes', bond: 0, reply: 'Rest has rules too. Mind its bedtime.' } ] },
  { id: 'q_talk', text: 'Do you speak to your partner, or only command it?', answers: [
    { t: 'I talk to it and praise it', bond: 2, reply: 'Words are care too. It hears every one.' },
    { t: 'I give it orders', bond: -1, reply: 'A partner is not a tool. Learn the difference.' } ] },
  { id: 'q_knights', text: 'My Royal Knights guard this realm. Would you one day stand among the worthy?', answers: [
    { t: 'One day, yes', bond: 1, reply: 'Then raise your partner as a Knight would: with discipline and heart.' },
    { t: 'I just want a quiet life', bond: 1, reply: 'A quiet life, well lived, is worthy too.' } ] },
];
export function nextYggQuestion(mem, rnd = Math.random) {
  const ans = mem.answers || {};
  const open = YGG_QUESTIONS.filter((q) => ans[q.id] === undefined);
  return open.length ? open[0] : null; // each question is asked once, in order
}

export const KNIGHTS = [
  { name: 'Gallantmon', colour: '#c8322b', cape: '#e8e8f0' },
  { name: 'Alphamon', colour: '#2a2a3a', cape: '#5a3a8a' },
  { name: 'Magnamon', colour: '#e0b020', cape: '#3060c0' },
];
export function knightLine(knight, st, rnd = Math.random) {
  if (st && st.alive && st.stage === 'perfect') return pick(['A Perfect-stage partner... Perhaps, one day, you will be ready to face us.', 'Your partner has grown strong. Yggdrasil has spoken of you.'], rnd);
  return pick([
    'Only the worthy may challenge us.',
    'Yggdrasil\'s will is absolute. Tread carefully, Tamer.',
    'Return when your partner has reached its Perfect form.',
    'We guard this gate. Speak with Yggdrasil if you seek counsel.',
  ], rnd);
}

// Partner's own questions. Each returns { text, answers:[{t, action?, bond?, reply}] } or null.
export function partnerQuestion(st, rnd = Math.random) {
  if (!st || !st.alive || st.sleeping) return null;
  const n = st.name;
  if (st.hunger <= 1) return { mood: 'hungry', text: n + ' tugs at you: "I\'m hungry..."', answers: [
    { t: '🍖 Feed it', action: 'feedMeat', reply: '"Yum! Thank you!"' }, { t: 'Later', reply: '"...okay."' } ] };
  if (st.strength <= 1) return { mood: 'weak', text: n + ': "I feel so weak..."', answers: [
    { t: '💊 Vitamin', action: 'feedVitamin', reply: '"I feel stronger!"' }, { t: 'Later', reply: '"...okay."' } ] };
  if (st.night) return { mood: 'sleepy', text: n + ' yawns: "I\'m sleepy..."', answers: [
    { t: '💡 Lights off', action: 'lights', reply: '"Good night..."' }, { t: 'Stay up a bit', reply: '"Just a little longer then."' } ] };
  const qs = [
    { text: n + ': "Wanna play?"', answers: [ { t: '🎾 Play', action: 'play', reply: '"Yay!"' }, { t: 'Not now', reply: '"Aww."' } ] },
    { text: n + ': "Tamer, what is that big castle?"', answers: [
      { t: 'Yggdrasil\'s home', bond: 1, reply: '"She looks scary... but kind?"' },
      { t: 'A place for the worthy', bond: 1, reply: '"I want to be worthy!"' } ] },
    { text: n + ': "Do you like me?"', answers: [
      { t: 'Of course!', bond: 1, reply: '"Hehe!"' }, { t: 'Hmm...', bond: -1, reply: '"..."' } ] },
    { text: n + ': "Where do Digimon come from?"', answers: [
      { t: 'From the Digital World', bond: 1, reply: '"So this is home!"' },
      { t: 'From eggs, like you', bond: 1, reply: '"I remember being an egg!"' } ] },
    { text: n + ': "What do you do when you\'re not here?"', answers: [
      { t: 'Work and look after my kids', bond: 1, reply: '"You must be tired. I\'ll be good!"' },
      { t: 'Think about you', bond: 1, reply: '"Really?!"' } ] },
    { text: n + ': "Are the Digimon in the mountains strong?"', answers: [
      { t: 'Very. Let\'s train first', bond: 1, reply: '"Okay! Training!"' },
      { t: 'We can take them', bond: 0, reply: '"I hope so..."' } ] },
  ];
  return pick(qs, rnd);
}
