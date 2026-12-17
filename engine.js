
/* Digimon raiser engine - pure game logic, no DOM. Works in browser (window.DigimonEngine) and Node (require). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.DigimonEngine = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var SAVE_VERSION = 1;
  var STAT_KEYS = ["hp", "attack", "defence", "speed", "brains"];

  function createEngine(rules, options) {
    options = options || {};
    var rng = options.rng || Math.random;
    var state = null;
    var listeners = [];

    // ---------- helpers ----------
    function stageIndex(id) {
      for (var i = 0; i < rules.stages.length; i++) if (rules.stages[i].id === id) return i;
      return -1;
    }
    function stageName(id) {
      var i = stageIndex(id);
      return i >= 0 ? rules.stages[i].name : id;
    }
    function sp(id) { return rules.species[id]; }
    function cur() { return sp(state.species); }
    function stageAtLeast(stageId, minId) { return stageIndex(stageId) >= stageIndex(minId); }
    function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
    function inRange(v, r) {
      if (!r) return true;
      if (r[0] != null && v < r[0]) return false;
      if (r[1] != null && v > r[1]) return false;
      return true;
    }
    function hourOfDay() { return Math.floor(state.clock / 60) % 24; }
    function emit(type, data) {
      var ev = Object.assign({ type: type }, data || {});
      state.events.push(ev);
      for (var i = 0; i < listeners.length; i++) { try { listeners[i](ev); } catch (e) {} }
      return ev;
    }
    function log(msg) {
      state.log.push({ t: state.ageMinutes, msg: msg });
      if (state.log.length > 60) state.log.shift();
    }
    function addBond(n) {
      var b = rules.bond;
      state.bond = clamp(state.bond + n, b.min, b.max);
    }
    function fmtDur(min) {
      var h = Math.floor(min / 60), m = Math.round(min % 60);
      return h > 0 ? h + "h " + m + "m" : m + "m";
    }

    // ---------- lifecycle ----------
    function newGame(eggId, nowMs) {
      var egg = null;
      for (var i = 0; i < rules.eggs.length; i++) if (rules.eggs[i].id === eggId) egg = rules.eggs[i];
      if (!egg) throw new Error("Unknown egg: " + eggId);
      var speed = state && state.speed ? state.speed : rules.time.defaultSpeed;
      var s0 = rules.startingStats.baby1;
      state = {
        saveVersion: SAVE_VERSION,
        eggId: eggId,
        version: egg.version,
        species: eggId,
        alive: true,
        dead: false,
        deathCause: null,
        ageMinutes: 0,
        stageMinutes: 0,
        clock: rules.time.startClockHour * 60,
        hunger: rules.care.maxHearts,
        strength: rules.care.maxHearts,
        hungerTimer: 0, strengthTimer: 0, poopTimer: 0,
        weight: 5,
        poops: 0,
        sick: false, sickCount: 0, sickMinutes: 0,
        injured: false, injuredMinutes: 0,
        sleeping: false, lightsOff: false,
        careMistakes: 0, training: 0, overfeed: 0, sleepDisturbances: 0,
        overfeedLocked: false, vitaminOverdose: 0,
        battles: 0, battlesByStage: {},
        winScore: 0,
        bond: rules.bond.start,
        stats: Object.assign({}, s0),
        call: null,
        emptyHungerMinutes: 0, emptyStrengthMinutes: 0,
        danger: {},
        lastPraise: -99999,
        speed: speed,
        lastRealMs: nowMs != null ? nowMs : Date.now(),
        partner: null,
        history: [eggId],
        log: [],
        events: []
      };
      log(sp(eggId).name + " hatched!");
      emit("hatch", { species: eggId });
      return getState();
    }

    // ---------- conditions ----------
    function metrics() {
      return {
        careMistakes: state.careMistakes,
        training: state.training,
        overfeed: state.overfeed,
        sleepDisturbances: state.sleepDisturbances,
        battles: state.battlesByStage.child || 0,
        battlesTotal: state.battles,
        winScore: state.winScore,
        bond: state.bond,
        weight: state.weight,
        ageHours: state.ageMinutes / 60
      };
    }
    function checkSet(set, m) {
      var total = 0, met = 0, details = [];
      Object.keys(set || {}).forEach(function (k) {
        if (k === "stats") {
          Object.keys(set.stats).forEach(function (sk) {
            var ok = inRange(state.stats[sk] || 0, set.stats[sk]);
            total++; if (ok) met++;
            details.push({ label: statLabel(sk) + " " + rangeText(set.stats[sk]), met: ok, value: state.stats[sk] || 0 });
          });
          return;
        }
        if (k === "partnerBond") return; // handled by DNA
        var ok2 = inRange(m[k] != null ? m[k] : 0, set[k]);
        total++; if (ok2) met++;
        details.push({ label: metricLabel(k) + " " + rangeText(set[k]), met: ok2, value: m[k] });
      });
      return { ok: total === 0 || met === total, total: total, met: met, details: details };
    }
    function metricLabel(k) {
      return { careMistakes: "Care mistakes", training: "Training", overfeed: "Overfeeds", sleepDisturbances: "Sleep disturbances",
        battles: "Battles (as Child)", battlesTotal: "Battles (total)", winScore: "Win score", bond: "Bond", weight: "Weight", ageHours: "Age (h)" }[k] || k;
    }
    function statLabel(k) { return { hp: "HP", attack: "Attack", defence: "Defence", speed: "Speed", brains: "Brains" }[k] || k; }
    function rangeText(r) {
      if (!r) return "";
      var a = r[0], b = r[1];
      if (a != null && b != null) return a === b ? "= " + a : a + "-" + b;
      if (a != null) return a + "+";
      if (b != null) return "0-" + b;
      return "any";
    }

    // Evaluate one evolution entry against current state.
    function evaluateEntry(entry, partner) {
      var m = metrics();
      var baseResults = (entry.anyOf && entry.anyOf.length ? entry.anyOf : [{}]).map(function (s) { return checkSet(s, m); });
      var baseOk = baseResults.some(function (r) { return r.ok; });
      var baseMetAny = baseResults.some(function (r) { return r.met > 0; });
      var bonusRes = entry.bonus ? checkSet(entry.bonus, m) : null;
      var bonusOk = false;
      if (bonusRes && bonusRes.total > 0 && bonusRes.ok) {
        if (!rules.evolutionRules.bonusRequiresBase) bonusOk = true;
        else {
          // the backbone condition is care mistakes: the bonus route only opens if the
          // entry's care-mistake condition is met (or the entry has none)
          var sets = entry.anyOf && entry.anyOf.length ? entry.anyOf : [{}];
          var withCM = sets.filter(function (st) { return st.careMistakes; });
          bonusOk = withCM.length ? withCM.some(function (st) { return inRange(m.careMistakes, st.careMistakes); }) : baseOk;
        }
      }
      var partnerOk = true, partnerDetails = [];
      if (entry.kind === "dna") {
        var pr = entry.partner || {};
        if (!partner) { partnerOk = false; partnerDetails.push({ label: "Partner in partner slot", met: false }); }
        else {
          if (pr.species && pr.species.length) {
            var okS = pr.species.indexOf(partner.species) >= 0;
            partnerOk = partnerOk && okS;
            partnerDetails.push({ label: "Partner is " + pr.species.map(function (x) { return sp(x) ? sp(x).name : x; }).join(" / "), met: okS });
          }
          if (pr.stage) {
            var okT = sp(partner.species) && sp(partner.species).stage === pr.stage;
            partnerOk = partnerOk && okT;
            partnerDetails.push({ label: "Partner stage " + stageName(pr.stage), met: !!okT });
          }
          if (pr.minBond != null) {
            var okB = (partner.bond || 0) >= pr.minBond;
            partnerOk = partnerOk && okB;
            partnerDetails.push({ label: "Partner bond " + pr.minBond + "+", met: okB });
          }
        }
      }
      // best base alternative for display
      var best = baseResults.slice().sort(function (a, b) { return (b.met - b.total) - (a.met - a.total) || b.met - a.met; })[0];
      return {
        entry: entry,
        to: entry.to,
        name: sp(entry.to) ? sp(entry.to).name : entry.to,
        kind: entry.kind || "normal",
        example: !!entry.example,
        fallback: !!entry.fallback,
        baseOk: baseOk,
        bonusOk: bonusOk,
        partnerOk: partnerOk,
        qualifies: (baseOk || bonusOk) && partnerOk,
        via: baseOk ? "vpet" : bonusOk ? "bonus" : null,
        requirements: best.details,
        alternatives: baseResults.length,
        bonus: bonusRes ? bonusRes.details : [],
        partner: partnerDetails
      };
    }

    function timedEntries() {
      return rules.evolutions.filter(function (e) { return e.from === state.species && e.kind !== "dna"; });
    }
    function dnaEntries() {
      return rules.evolutions.filter(function (e) { return e.from === state.species && e.kind === "dna"; });
    }

    function possibleEvolutions() {
      if (!state) return [];
      return timedEntries().map(function (e) { return evaluateEntry(e); });
    }
    function possibleDna() {
      if (!state) return [];
      return dnaEntries().map(function (e) { return evaluateEntry(e, state.partner); });
    }

    function affinity(entry) {
      if (entry.fallback) return -1;
      var hasBond = false;
      (entry.anyOf || []).forEach(function (s) { if (s.bond) hasBond = true; });
      if (entry.bonus && entry.bonus.bond) hasBond = true;
      return hasBond ? 1 : 0;
    }
    function pickRandom(evals) {
      if (evals.length === 1) return evals[0];
      var weights = evals.map(function (ev) {
        if (!rules.evolutionRules.bondWeighting) return 1;
        return Math.max(0.05, 1 + (state.bond / 100) * affinity(ev.entry));
      });
      var sum = weights.reduce(function (a, b) { return a + b; }, 0);
      var r = rng() * sum;
      for (var i = 0; i < evals.length; i++) { r -= weights[i]; if (r <= 0) return evals[i]; }
      return evals[evals.length - 1];
    }

    function transform(to, reason) {
      var from = state.species;
      state.species = to;
      state.stageMinutes = 0;
      state.history.push(to);
      (rules.evolutionRules.resetOnEvolve || []).forEach(function (k) { state[k] = 0; });
      state.overfeedLocked = false;
      state.call = null;
      state.danger = {};
      log(sp(from).name + " evolved into " + sp(to).name + "!" + (reason ? " (" + reason + ")" : ""));
      emit("evolve", { from: from, to: to, reason: reason || "time" });
    }

    function tryEvolve() {
      var entries = timedEntries();
      if (!entries.length) return false;
      var evals = entries.map(function (e) { return evaluateEntry(e); });
      var normal = evals.filter(function (e) { return e.qualifies && !e.fallback; });
      var pool = normal.length ? normal : evals.filter(function (e) { return e.qualifies && e.fallback; });
      if (!pool.length) {
        // Nothing qualifies. If a fallback entry exists, use it (V-Pet "other conditions" path).
        var fb = evals.filter(function (e) { return e.fallback; });
        var isAdult = cur().stage === "adult";
        if (fb.length && !isAdult) pool = fb;
        else {
          if (!isAdult) log("No evolution matched; staying as " + cur().name + ".");
          return false;
        }
      }
      var chosen = pickRandom(pool);
      transform(chosen.to, pool.length > 1 ? "random pick of " + pool.length + " qualifying" : null);
      return true;
    }

    // ---------- care ----------
    function isNight() {
      var c = cur();
      if (c.awakeFrom == null) return false;
      var h = hourOfDay();
      return h < c.awakeFrom || h >= c.awakeTo;
    }
    function startCall(type) {
      if (state.call) return;
      state.call = { type: type, minutes: 0 };
      emit("call", { call: type });
    }
    function clearCall(type) {
      if (state.call && (!type || state.call.type === type)) state.call = null;
    }
    function careMistake(why) {
      if (!stageAtLeast(cur().stage, rules.care.minStageForCareMistakes)) return;
      state.careMistakes++;
      addBond(rules.bond.careMistake);
      log("Care mistake: " + why + ".");
      emit("careMistake", { why: why });
    }
    function wakeUp(disturbed) {
      if (!state.sleeping) return;
      state.sleeping = false;
      if (disturbed) {
        state.sleepDisturbances++;
        log("Sleep disturbed (" + state.sleepDisturbances + ").");
      }
    }
    function becomeSick(why) {
      if (state.sick) return;
      state.sick = true;
      state.sickMinutes = 0;
      state.sickCount++;
      log("Got sick: " + why + ".");
      emit("sick", { why: why });
    }

    function die(cause) {
      state.alive = false;
      state.dead = true;
      state.deathCause = cause;
      state.call = null;
      log(cur().name + " died (" + cause + "). An egg is left behind.");
      emit("death", { cause: cause, species: state.species });
    }

    // danger tracking with grace period
    function dangerCheck(key, active, graceHours, cause) {
      var d = state.danger;
      if (active) {
        if (d[key] == null) {
          d[key] = 0;
          log("Warning: " + cause + "! You have " + graceHours + " game hours to save it.");
          emit("warning", { key: key, cause: cause });
        } else {
          d[key] += 1;
          if (d[key] >= graceHours * 60) { die(cause); return; }
        }
      } else if (d[key] != null) {
        delete d[key];
        log("Recovered from danger: " + cause + ".");
        emit("recovered", { key: key });
      }
    }

    function minuteTick() {
      if (!state.alive) return;
      var care = rules.care, death = rules.death;
      state.ageMinutes++;
      state.stageMinutes++;
      state.clock++;
      var c = cur();
      var prevNight = state._night;
      var night = isNight();
      state._night = night;

      // sleep schedule
      if (c.awakeFrom != null) {
        if (night && !prevNight && !state.sleeping) {
          if (state.lightsOff) { state.sleeping = true; }
          else startCall("bedtime");
        }
        if (!night && prevNight) {
          clearCall("bedtime");
          if (state.sleeping) { state.sleeping = false; state.lightsOff = false; log(c.name + " woke up."); }
        }
        if (night && !state.sleeping && state.lightsOff) { state.sleeping = true; clearCall("bedtime"); }
      }

      if (!state.sleeping) {
        // hearts drain
        if (stageAtLeast(c.stage, care.hungerCallFromStage)) {
          state.hungerTimer++;
          if (state.hungerTimer >= care.hungerLossEveryHours * 60) {
            state.hungerTimer = 0;
            if (state.hunger > 0) { state.hunger--; if (state.hunger < care.maxHearts) state.overfeedLocked = false; }
            if (state.hunger === 0) startCall("hunger");
          }
          state.strengthTimer++;
          if (state.strengthTimer >= care.strengthLossEveryHours * 60) {
            state.strengthTimer = 0;
            if (state.strength > 0) state.strength--;
            if (state.strength === 0) startCall("strength");
          }
        }
        state.poopTimer++;
        if (state.poopTimer >= care.poopEveryHours * 60) {
          state.poopTimer = 0;
          state.poops++;
        }
        // sickness from poop piles (checked hourly)
        if (state.ageMinutes % 60 === 0 && state.poops >= care.sickFromPoops && !state.sick) {
          if (rng() < care.poopSicknessChancePerHour) becomeSick("too much poop");
        }
      }

      // empty hearts timers
      state.emptyHungerMinutes = state.hunger === 0 ? state.emptyHungerMinutes + 1 : 0;
      state.emptyStrengthMinutes = state.strength === 0 ? state.emptyStrengthMinutes + 1 : 0;

      // calls
      if (state.call) {
        state.call.minutes++;
        var win = state.call.type === "bedtime" ? care.callWindowMinutes : care.callWindowMinutes;
        if (state.call.minutes >= win) {
          var t = state.call.type;
          state.call = null;
          if (t === "bedtime") {
            careMistake("didn't put it to bed in time");
            state.sleeping = true; state.lightsOff = true;
          } else {
            careMistake(t + " call was ignored");
          }
        }
      }
      if (state.call && state.call.type === "hunger" && state.hunger > 0) clearCall("hunger");
      if (state.call && state.call.type === "strength" && state.strength > 0) clearCall("strength");

      // sickness / injury timers
      if (state.sick) state.sickMinutes++;
      if (state.injured) state.injuredMinutes++;

      // death dangers (each has a grace period once triggered)
      dangerCheck("hunger", state.emptyHungerMinutes >= death.emptyHeartsHours * 60, death.graceHours, "starving (hunger empty too long)");
      if (!state.alive) return;
      dangerCheck("strength", state.emptyStrengthMinutes >= death.emptyHeartsHours * 60, death.graceHours, "exhausted (strength empty too long)");
      if (!state.alive) return;
      dangerCheck("injured", state.injured && state.injuredMinutes >= death.injuredHours * 60, death.graceHours, "injured too long");
      if (!state.alive) return;
      dangerCheck("sick", state.sickCount >= death.sickCountLimit, death.graceHours, "sick too many times");
      if (!state.alive) return;

      // evolution time
      var life = c.lifespanHours * 60;
      if (state.stageMinutes >= life) {
        var hasNext = timedEntries().length > 0;
        if (hasNext) {
          var evolved = tryEvolve();
          if (evolved) return;
        }
        // past lifespan without evolving: old-age death if too many care mistakes
        dangerCheck("oldage", state.careMistakes >= death.oldAgeCareMistakes, death.oldAgeGraceHours, "old age with too many care mistakes");
      }
    }

    function advanceGameMinutes(mins) {
      mins = Math.max(0, Math.floor(mins));
      for (var i = 0; i < mins && state && state.alive; i++) minuteTick();
      return getState();
    }

    // Advance by real elapsed time using current speed. speed = game minutes per real minute.
    function advanceReal(ms) {
      if (!state) return getState();
      var gameMin = (ms / 60000) * state.speed;
      state._frac = (state._frac || 0) + gameMin;
      var whole = Math.floor(state._frac);
      state._frac -= whole;
      if (whole > 0) advanceGameMinutes(whole);
      return getState();
    }

    // Call regularly (e.g. every second) and on page load. Uses wall clock.
    function syncTime(nowMs) {
      if (!state) return { caughtUpGameMinutes: 0 };
      nowMs = nowMs != null ? nowMs : Date.now();
      var elapsed = Math.max(0, nowMs - (state.lastRealMs || nowMs));
      var gameMin = (elapsed / 60000) * state.speed;
      var cap = rules.time.maxCatchUpGameHours * 60;
      var skipped = 0;
      if (gameMin > cap) { skipped = gameMin - cap; gameMin = cap; }
      state._frac = (state._frac || 0) + gameMin;
      var whole = Math.floor(state._frac);
      state._frac -= whole;
      if (whole > 0) advanceGameMinutes(whole);
      state.lastRealMs = nowMs;
      if (skipped > 0) log("Catch-up capped: " + fmtDur(skipped) + " of game time skipped.");
      return { caughtUpGameMinutes: whole, skippedGameMinutes: Math.round(skipped) };
    }

    function setSpeed(v) {
      v = Number(v);
      if (!(v > 0)) return false;
      state.speed = v;
      return true;
    }

    // ---------- actions ----------
    function result(ok, msg, extra) { return Object.assign({ ok: ok, message: msg }, extra || {}); }
    function guard() {
      if (!state) return result(false, "No game.");
      if (!state.alive) return result(false, "It has died. Start a new egg.");
      return null;
    }
    function disturbIfSleeping() {
      if (state.sleeping) { wakeUp(true); state.lightsOff = false; return true; }
      return false;
    }

    var actions = {
      feedMeat: function () {
        var g = guard(); if (g) return g;
        disturbIfSleeping();
        var max = rules.care.maxHearts;
        if (state.hunger >= max) {
          if (stageAtLeast(cur().stage, rules.care.overfeedMinStage) && !state.overfeedLocked) {
            state.overfeed++;
            state.overfeedLocked = true;
            log("Overfed (" + state.overfeed + ").");
            return result(true, "It's full but ate anyway. Overfeed " + state.overfeed + ".");
          }
          return result(false, "It refuses to eat more.");
        }
        state.hunger++;
        state.weight += rules.care.meatWeight;
        if (state.call && state.call.type === "hunger") { addBond(rules.bond.feedOnTime); clearCall("hunger"); }
        else if (state.hunger >= max - 1) addBond(1);
        return result(true, "Ate meat.");
      },
      feedVitamin: function () {
        var g = guard(); if (g) return g;
        disturbIfSleeping();
        var max = rules.care.maxHearts;
        state.weight += rules.care.vitaminWeight;
        var wasFull = state.strength >= max;
        if (state.strength < max) state.strength = Math.min(max, state.strength + rules.care.vitaminStrength);
        if (state.call && state.call.type === "strength") { addBond(rules.bond.feedOnTime); clearCall("strength"); }
        if (wasFull) state.vitaminOverdose++;
        if (state.vitaminOverdose >= rules.care.vitaminOverdoseForSickness) {
          state.vitaminOverdose = 0;
          becomeSick("too many vitamins");
          return result(true, "Too many vitamins... it got sick.");
        }
        return result(true, "Gave a vitamin.");
      },
      train: function (p) {
        var g = guard(); if (g) return g;
        var stat = (p && p.stat) || "attack";
        if (STAT_KEYS.indexOf(stat) < 0) return result(false, "Unknown training type.");
        disturbIfSleeping();
        if (state.strength <= 0) return result(false, "No strength left to train. Give a vitamin.");
        if (state.strength < rules.care.maxHearts) state.strength = Math.min(rules.care.maxHearts, state.strength + (rules.care.trainingRestoresStrength || 0));
        if (state.strength > 0) clearCall("strength");
        state.weight = Math.max(1, state.weight - rules.care.trainingWeightLoss);
        var success = rng() < rules.care.trainingSuccessChance;
        var counts = success || (rules.care.failedTrainingCountsVersions || []).indexOf(state.version) >= 0;
        if (counts) state.training++;
        if (success) {
          var gains = rules.care.trainingGains[stat] || {};
          Object.keys(gains).forEach(function (k) { state.stats[k] = (state.stats[k] || 0) + gains[k]; });
          state.stats[stat] = state.stats[stat] || 0;
        }
        emit("train", { stat: stat, success: success });
        return result(true, success ? "Training success! " + statLabel(stat) + " up." : "Training failed." + (counts ? " (still counts)" : ""), { success: success });
      },
      clean: function () {
        var g = guard(); if (g) return g;
        if (state.poops === 0) return result(false, "Nothing to clean.");
        state.poops = 0;
        addBond(rules.bond.clean);
        return result(true, "Cleaned up.");
      },
      lights: function () {
        var g = guard(); if (g) return g;
        if (state.sleeping) {
          wakeUp(true); state.lightsOff = false;
          return result(true, "Lights on. It woke up.");
        }
        state.lightsOff = !state.lightsOff;
        if (state.lightsOff && isNight()) {
          state.sleeping = true;
          var onTime = state.call && state.call.type === "bedtime";
          clearCall("bedtime");
          if (onTime) addBond(rules.bond.feedOnTime);
          log("Went to sleep.");
          return result(true, "Lights off. Good night!");
        }
        if (!state.lightsOff && state.call && state.call.type === "bedtime") { /* still awake */ }
        return result(true, state.lightsOff ? "Lights off." : "Lights on.");
      },
      medicine: function () {
        var g = guard(); if (g) return g;
        if (!state.sick && !state.injured) return result(false, "It isn't sick or injured.");
        state.sick = false; state.sickMinutes = 0;
        state.injured = false; state.injuredMinutes = 0;
        addBond(rules.bond.medicine);
        return result(true, "Gave medicine. All better!");
      },
      praise: function () {
        var g = guard(); if (g) return g;
        if (state.ageMinutes - state.lastPraise < rules.bond.praiseCooldownMinutes) return result(false, "It's still happy from the last praise.");
        state.lastPraise = state.ageMinutes;
        addBond(rules.bond.praise);
        return result(true, "Praised! Bond up.");
      },
      scold: function () {
        var g = guard(); if (g) return g;
        var fair = state.poops > 0 || state.sick || (state.call && state.call.type === "bedtime");
        if (fair) { addBond(rules.bond.fairScold); return result(true, "Scolded it for misbehaving."); }
        addBond(rules.bond.unfairScold);
        log("Scolded unfairly. Bond down.");
        return result(true, "Scolded unfairly... bond down.");
      },
      play: function () {
        var g = guard(); if (g) return g;
        disturbIfSleeping();
        addBond(rules.bond.play);
        return result(true, "Played together! Bond up.");
      },
      battle: function (p) {
        var g = guard(); if (g) return g;
        var b = rules.battle;
        if (!stageAtLeast(cur().stage, b.minStage)) return result(false, "Too young to battle.");
        disturbIfSleeping();
        if (state.sick || state.injured) return result(false, "It's not well enough to battle.");
        if (state.strength < b.strengthCost) return result(false, "Too tired to battle.");
        state.strength -= b.strengthCost;
        var myStage = cur().stage;
        var pool = Object.keys(rules.species).filter(function (id) { return sp(id).stage === myStage && id !== "omegamon"; });
        var oppId = pool[Math.floor(rng() * pool.length)] || state.species;
        // Optional: a specific opponent (e.g. a wild Digimon in the 3D world) and a power multiplier.
        if (p && p.opponent && sp(p.opponent)) oppId = p.opponent;
        var stageIdx = stageIndex(sp(oppId).stage);
        var baseTable = b.opponentBaseByStage || {};
        var oppBase = (baseTable[sp(oppId).stage] || (6 + stageIdx * 9)) * (p && p.power ? Number(p.power) || 1 : 1);
        function power(stats) {
          var w = b.weights, t = 0;
          STAT_KEYS.forEach(function (k) { t += (stats[k] || 0) * (w[k] || 0); });
          return t;
        }
        var mine = power(state.stats) * (1 + (rng() * 2 - 1) * b.randomness);
        var oppStats = {};
        STAT_KEYS.forEach(function (k) { oppStats[k] = oppBase * (0.8 + rng() * 0.4) * (k === "hp" ? 2 : 1); });
        var theirs = power(oppStats) * (1 + (rng() * 2 - 1) * b.randomness);
        var win = mine >= theirs;
        state.battles++;
        var st = cur().stage;
        state.battlesByStage[st] = (state.battlesByStage[st] || 0) + 1;
        if (win) {
          state.winScore = Math.min(b.winScoreMax, state.winScore + 1);
          addBond(rules.bond.win);
          Object.keys(b.winStatGain || {}).forEach(function (k) { state.stats[k] = (state.stats[k] || 0) + b.winStatGain[k]; });
        } else {
          state.winScore = Math.max(b.winScoreMin, state.winScore - 1);
          if (rng() < b.injuryChanceOnLoss) { state.injured = true; state.injuredMinutes = 0; log("Injured in battle."); }
        }
        var res = { win: win, opponent: oppId, opponentName: sp(oppId).name, opponentSprite: sp(oppId).sprite, myPower: Math.round(mine), oppPower: Math.round(theirs) };
        log((win ? "Won" : "Lost") + " a battle against " + res.opponentName + ".");
        emit("battle", res);
        return result(true, (win ? "You won" : "You lost") + " against " + res.opponentName + "!", res);
      },
      setPartner: function (p) {
        var g = guard(); if (g) return g;
        if (!p || !sp(p.species)) return result(false, "Unknown partner species.");
        state.partner = { species: p.species, bond: p.bond != null ? p.bond : 50, source: p.source || "slot" };
        return result(true, "Partner slot: " + sp(p.species).name + ".");
      },
      storeSelfAsPartner: function () {
        var g = guard(); if (g) return g;
        state.partner = { species: state.species, bond: state.bond, source: "stored" };
        return result(true, "Stored " + cur().name + " in the partner slot.");
      },
      adjustBond: function (p) {
        // Small bond nudges from outside the core care loop (dialogue answers, events). Clamped to +/-5 per call.
        var g = guard(); if (g) return g;
        var n = Math.max(-5, Math.min(5, Number(p && p.amount) || 0));
        addBond(n);
        if (p && p.reason) log("Bond " + (n >= 0 ? "+" : "") + n + ": " + p.reason);
        return result(true, "Bond " + (n >= 0 ? "+" : "") + n + ".");
      },
      clearPartner: function () {
        if (!state) return result(false, "No game.");
        state.partner = null;
        return result(true, "Partner slot cleared.");
      },
      dna: function () {
        var g = guard(); if (g) return g;
        if (!rules.dna || !rules.dna.enabled) return result(false, "DNA digivolution is disabled.");
        var evals = possibleDna();
        if (!evals.length) return result(false, cur().name + " has no DNA digivolution.");
        var ok = evals.filter(function (e) { return e.qualifies; });
        if (!ok.length) return result(false, "DNA requirements not met.", { options: evals });
        var chosen = pickRandom(ok);
        var partnerName = state.partner ? sp(state.partner.species).name : "?";
        var consume = !chosen.entry.partner || chosen.entry.partner.consume !== false;
        if (consume) state.partner = null;
        transform(chosen.to, "DNA with " + partnerName);
        return result(true, "DNA digivolution! Became " + sp(chosen.to).name + ".", { to: chosen.to });
      }
    };

    function refreshDangers() {
      if (!state || !state.alive) return;
      var death = rules.death, d = state.danger;
      if (state.hunger > 0) state.emptyHungerMinutes = 0;
      if (state.strength > 0) state.emptyStrengthMinutes = 0;
      var checks = {
        hunger: state.hunger === 0 && state.emptyHungerMinutes >= death.emptyHeartsHours * 60,
        strength: state.strength === 0 && state.emptyStrengthMinutes >= death.emptyHeartsHours * 60,
        injured: state.injured && state.injuredMinutes >= death.injuredHours * 60,
        sick: state.sickCount >= death.sickCountLimit
      };
      Object.keys(checks).forEach(function (k) { if (!checks[k] && d[k] != null) { delete d[k]; log("Recovered from danger."); emit("recovered", { key: k }); } });
    }
    function act(name, payload) {
      if (!actions[name]) return result(false, "Unknown action: " + name);
      var r = actions[name](payload);
      refreshDangers();
      return r;
    }

    // ---------- views / persistence ----------
    function warnings() {
      if (!state || !state.alive) return [];
      var out = [];
      var labels = {
        hunger: "Starving", strength: "Exhausted", injured: "Injured too long", sick: "Sick too many times", oldage: "Old age"
      };
      Object.keys(state.danger).forEach(function (k) {
        var grace = (k === "oldage" ? rules.death.oldAgeGraceHours : rules.death.graceHours) * 60;
        out.push({ key: k, label: labels[k] || k, minutesLeft: Math.max(0, grace - state.danger[k]) });
      });
      if (state.hunger === 0) out.push({ key: "hungerEmpty", label: "Hunger empty", minutesLeft: null, soft: true });
      if (state.strength === 0) out.push({ key: "strengthEmpty", label: "Strength empty", minutesLeft: null, soft: true });
      if (state.sick) out.push({ key: "sickNow", label: "Sick", minutesLeft: null, soft: true });
      if (state.injured) out.push({ key: "injuredNow", label: "Injured", minutesLeft: null, soft: true });
      return out;
    }

    function getStatus() {
      if (!state) return null;
      var c = cur();
      var h = hourOfDay(), mi = state.clock % 60;
      return {
        species: state.species,
        name: c.name,
        stage: c.stage,
        stageName: stageName(c.stage),
        attribute: c.attribute,
        version: state.version,
        sprite: c.sprite,
        alive: state.alive,
        deathCause: state.deathCause,
        ageHours: Math.floor(state.ageMinutes / 60),
        ageDays: Math.floor(state.ageMinutes / 1440),
        stageHours: Math.floor(state.stageMinutes / 60),
        evolveInHours: Math.max(0, Math.ceil((c.lifespanHours * 60 - state.stageMinutes) / 60)),
        hasNextEvolution: timedEntries().length > 0,
        clock: (h < 10 ? "0" : "") + h + ":" + (mi < 10 ? "0" : "") + mi,
        night: isNight(),
        weight: state.weight,
        hunger: state.hunger, strength: state.strength, maxHearts: rules.care.maxHearts,
        poops: state.poops, sick: state.sick, sickCount: state.sickCount, injured: state.injured,
        sleeping: state.sleeping, lightsOff: state.lightsOff,
        call: state.call ? state.call.type : null,
        careMistakes: state.careMistakes, training: state.training, overfeed: state.overfeed, sleepDisturbances: state.sleepDisturbances,
        battles: state.battles, battlesAsChild: state.battlesByStage.child || 0, winScore: state.winScore,
        bond: state.bond, stats: Object.assign({}, state.stats),
        speed: state.speed,
        partner: state.partner ? Object.assign({}, state.partner, { name: sp(state.partner.species).name }) : null,
        warnings: warnings(),
        history: state.history.slice(),
        log: state.log.slice(-12)
      };
    }

    function getState() { return state ? JSON.parse(JSON.stringify(state)) : null; }
    function serialize() { return JSON.stringify({ saveVersion: SAVE_VERSION, state: state }); }
    function load(json) {
      var data = typeof json === "string" ? JSON.parse(json) : json;
      if (!data || !data.state || !sp(data.state.species)) return false;
      state = data.state;
      if (!state.events) state.events = [];
      if (!state.danger) state.danger = {};
      return true;
    }
    function drainEvents() { if (!state) return []; var e = state.events; state.events = []; return e; }
    function on(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }

    return {
      rules: rules,
      newGame: newGame,
      act: act,
      advanceGameMinutes: advanceGameMinutes,
      advanceReal: advanceReal,
      syncTime: syncTime,
      setSpeed: setSpeed,
      getState: getState,
      getStatus: getStatus,
      possibleEvolutions: possibleEvolutions,
      possibleDna: possibleDna,
      serialize: serialize,
      load: load,
      drainEvents: drainEvents,
      on: on,
      hasGame: function () { return !!state; },
      stageName: stageName
    };
  }

  return { createEngine: createEngine, SAVE_VERSION: SAVE_VERSION };
});
