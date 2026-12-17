
const E = require("../engine.js"); const rules = require("../rules.json");
const assert = (c, m) => { if (!c) { console.log("FAIL:", m); process.exitCode = 1; } else console.log("ok:", m); };

// 1. evolution resolver: set state directly
let g = E.createEngine(rules, { rng: () => 0.5 });
g.newGame("botamon", 0);
let s = g.getState(); s.species = "agumon"; g.load({ state: s });
function setStats(o){ const st = g.getState(); Object.assign(st, o.s || {}); Object.assign(st.stats, o.stats || {}); g.load({ state: st }); }
function quals(){ return g.possibleEvolutions().filter(e => e.qualifies).map(e => e.to + (e.via === "bonus" ? "*" : "")); }

setStats({ s: { careMistakes: 0, training: 40 } });
assert(JSON.stringify(quals()) === '["greymon"]', "Agumon good care + training -> Greymon only: " + quals());
setStats({ s: { careMistakes: 0, training: 10 } });
assert(JSON.stringify(quals()) === '["devimon"]', "Agumon low training -> Devimon: " + quals());
setStats({ s: { careMistakes: 0, training: 10, bond: 80 }, stats: { attack: 35 } });
assert(quals().includes("greymon*") && quals().includes("devimon"), "bond/stats bonus opens Greymon alongside Devimon: " + quals());
setStats({ s: { careMistakes: 5, training: 10, overfeed: 3, sleepDisturbances: 2 } });
assert(JSON.stringify(quals()) === '["tyrannomon"]', "Agumon CM5 train10 overfeed3 -> Tyrannomon: " + quals());
setStats({ s: { careMistakes: 5, training: 2, overfeed: 3, sleepDisturbances: 2 } });
assert(JSON.stringify(quals()) === '["numemon"]', "Agumon CM5 low training -> Numemon fallback: " + quals());
setStats({ s: { careMistakes: 5, training: 20, overfeed: 3, sleepDisturbances: 8 } });
assert(JSON.stringify(quals()) === '["numemon"]', "Agumon CM5 many sleep disturbances -> Numemon: " + quals());
setStats({ s: { species: "betamon", careMistakes: 5, training: 20, overfeed: 1, sleepDisturbances: 10 } });
assert(JSON.stringify(quals()) === '["airdramon"]', "Betamon -> Airdramon: " + quals());
setStats({ s: { species: "betamon", careMistakes: 5, training: 20, overfeed: 5, sleepDisturbances: 2 } });
assert(JSON.stringify(quals()) === '["seadramon"]', "Betamon -> Seadramon: " + quals());
setStats({ s: { species: "elecmon", careMistakes: 5, training: 20, overfeed: 0, sleepDisturbances: 2 } });
assert(JSON.stringify(quals()) === '["vegiemon"]', "Elecmon CM5 train20 low overfeed few sleep -> Vegiemon: " + quals());
setStats({ s: { species: "elecmon", careMistakes: 5, training: 20, overfeed: 0, sleepDisturbances: 6 } });
assert(JSON.stringify(quals()) === '["frigimon"]', "Elecmon -> Frigimon: " + quals());

// random pick distribution when two qualify
let picks = {};
for (let i = 0; i < 400; i++) {
  const gg = E.createEngine(rules); gg.newGame("botamon", 0);
  const st = gg.getState(); Object.assign(st, { species: "agumon", careMistakes: 0, training: 10, bond: 80 }); st.stats.attack = 35; gg.load({ state: st });
  gg.advanceGameMinutes(0);
  const s2 = gg.getState(); s2.stageMinutes = 76 * 60 - 1; gg.load({ state: s2 });
  gg.advanceGameMinutes(1);
  const n = gg.getStatus().species; picks[n] = (picks[n] || 0) + 1;
}
console.log("random picks:", picks);
assert(picks.greymon > 0 && picks.devimon > 0, "both qualifying evolutions occur (random)");

// 2. DNA
g = E.createEngine(rules); g.newGame("botamon", 0);
s = g.getState(); s.species = "metalgreymon"; s.bond = 60; g.load({ state: s });
assert(!g.act("dna").ok, "DNA fails without partner");
g.act("setPartner", { species: "metalmamemon" });
let r = g.act("dna");
assert(r.ok && g.getStatus().species === "omegamon" && g.getStatus().partner === null, "DNA MetalGreymon + MetalMamemon -> Omegamon, partner consumed");
assert(g.getStatus().stageName === "Ultimate", "stage list is data-driven (Ultimate): " + g.getStatus().stageName);

// 3. save/load + catch-up cap
g = E.createEngine(rules); g.newGame("punimon", 1000);
g.advanceGameMinutes(120);
const saved = g.serialize();
const g2 = E.createEngine(rules); assert(g2.load(saved), "load save");
assert(g2.getStatus().ageHours === g.getStatus().ageHours, "age preserved");
const before = g2.getStatus().ageHours;
const res = g2.syncTime(1000 + 1000 * 3600 * 24 * 30); // ~30 days later
assert(res.caughtUpGameMinutes <= rules.time.maxCatchUpGameHours * 60 && res.skippedGameMinutes > 0, "catch-up capped at " + rules.time.maxCatchUpGameHours + " game h: " + JSON.stringify(res));

// 4. speed
g2.setSpeed(300); assert(g2.getStatus().speed === 300, "speed set");

// 5. death grace
g = E.createEngine(rules); g.newGame("botamon", 0);
let died = null, warn = null, firstEmpty = null;
for (let m = 0; m < 60 * 24 * 5 && !died; m++) {
  g.advanceGameMinutes(1);
  const st = g.getStatus();
  if (firstEmpty == null && st.hunger === 0) firstEmpty = st.ageHours;
  const ev = g.drainEvents();
  ev.forEach(e => { if (e.type === "warning" && !warn) warn = { age: st.ageHours, cause: e.cause }; if (e.type === "death") died = st.ageHours; });
}
console.log("neglect: first empty hunger at", firstEmpty, "h; warning", warn, "; death at", died, "h");
assert(died != null && warn != null && died - warn.age >= 5, "death comes after a warning and grace period");

// 6. saving from danger
g = E.createEngine(rules); g.newGame("botamon", 0);
let savedOk = false;
for (let m = 0; m < 60 * 24 * 5; m++) {
  g.advanceGameMinutes(1);
  const st = g.getStatus();
  const d = st.warnings.find(w => !w.soft);
  if (d) { g.act("feedMeat"); g.act("feedVitamin"); g.act("feedMeat"); g.act("feedVitamin"); g.act("feedMeat"); g.act("feedVitamin"); g.act("feedMeat"); g.act("feedVitamin"); g.advanceGameMinutes(1);
    const after = g.getStatus(); savedOk = after.alive && !after.warnings.some(w => !w.soft); break; }
}
assert(savedOk, "feeding during the grace period clears the danger");
