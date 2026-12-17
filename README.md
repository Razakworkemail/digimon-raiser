# Digimon Raiser (2D prototype)

Private prototype for RG. Nothing here is on GitHub.

## Files
- `digimon-raiser.html` is the game. Double-click it to play offline. It works on a phone too. The rules and the engine are embedded inside it.
- `engine.js` is the game logic: rules, evolution, care, bond, stats, battles, DNA, save/load and time. It has no DOM code, so the planned 3D world can reuse it.
- `rules.json` holds all the tunable data: species, stages, evolutions, care, bond, death, battle and time.
- `src/` has build helpers. `build-rules.js` regenerates `rules.json`, and `build-html.js` rebuilds the HTML from `src/template.html`, `engine.js` and `rules.json`. After editing `rules.json` or `engine.js`, run `node src/build-html.js` to update the embedded copies. `logic-check.js` and `sim.js` are quick Node sanity checks.

## Engine API (for the future 3D world)
```js
const engine = DigimonEngine.createEngine(rules, { rng });  // rules = parsed rules.json
engine.newGame("botamon" | "punimon", nowMs?)
engine.act(name, payload)        // feedMeat, feedVitamin, train {stat}, clean, lights, medicine,
                                // praise, scold, play, battle, setPartner {species}, storeSelfAsPartner,
                                // clearPartner, dna   -> { ok, message, ... }
engine.syncTime(nowMs?)         // advance by real elapsed time x speed (catch-up capped)
engine.advanceGameMinutes(n)    // advance directly in game minutes
engine.setSpeed(multiplier)     // game minutes per real minute: 1, 60, 300
engine.getStatus()              // display-ready snapshot (hearts, bond, stats, warnings, partner...)
engine.getState()               // raw state copy
engine.possibleEvolutions()     // each option with requirements and met/unmet flags
engine.possibleDna()
engine.serialize() / engine.load(json)
engine.drainEvents()            // queued events: hatch, evolve, death, warning, call, battle, train...
engine.on(listener)             // event callback
```

## How evolution works
1. Each evolution entry has `anyOf`, a list of V-Pet condition sets. The entry matches if **any** set is fully met. This is how the guide's multi-bullet "other conditions" lists are stored.
2. An entry can also have a `bonus` route based on bond and/or stats. It qualifies through the bonus only if its care-mistake condition is also met, which keeps care as the backbone. Change this with `evolutionRules.bonusRequiresBase`.
3. When the stage timer (the lifespan in game hours) runs out, the engine collects every entry that qualifies. Fallback entries (Numemon, Vegiemon) are only considered if nothing else qualifies.
4. If several qualify, **one is picked at random**. If `evolutionRules.bondWeighting` is true, bond shifts the odds a little. Entries with a bond requirement get weight `1 + bond/100`, fallback entries get `1 - bond/100`, and the rest get 1. So the result stays random, and high bond makes good forms more likely.
5. Child to Adult always evolves. For Adult to Perfect, the V-Pet needs 15+ battles (counted while a Child) and a win score of 9+, and this prototype also requires bond 40+. If that fails, it stays an Adult.
6. DNA entries (`kind: "dna"`) are never triggered by the timer. The player triggers them with the partner slot.

Requirements use ranges written as `[min, max]`, and `null` means no limit. For example, `"training": [32, null]` means 32 or more, and `"careMistakes": [0, 3]` means 0 to 3.

## Tweaking
- Evolution conditions: edit `evolutions` in `rules.json`.
- Add a stage: add it to `stages`. Stages are only names in a list, and nothing caps how many there are. Ultimate and Super Ultimate are already listed.
- Add a Digimon: add it to `species` with a `stage`, `lifespanHours`, awake hours and a `sprite` (`shape` and `color`), then add its `evolutions` entries.
- Time speed: `time.defaultSpeed` and `time.speeds`. The catch-up limit is `time.maxCatchUpGameHours` (72).
- Care pacing: `care.hungerLossEveryHours`, `strengthLossEveryHours`, `poopEveryHours` and `callWindowMinutes`.
- Bond changes: the `bond` section.
- Death windows: `death.emptyHeartsHours`, `graceHours` and `oldAgeGraceHours`.
- Then run `node src/build-html.js`.

## Prototype notes
- The bond and stat requirements are my own prototype values, not from the V-Pet guide. Adjust them freely.
- The drawn placeholder shapes are only used as a fallback (and for Omegamon); the game uses the V-Pet sprites below.

## Sprites
- `sprites/` contains the 28 V-Pet dot sprites (36x36 GIF) for the Version 1 and Version 2 Digimon, downloaded from https://humulos.com/digimon/dm/ (`images/dot/dm/`). They are embedded in the built HTML as data URIs, so the single-file version still works offline. Omegamon (the DNA example) has no sprite on that page, so it keeps the drawn placeholder. The drawn placeholder is also the fallback if a sprite fails to load.
- `sprites-png/` holds transparent versions made by `python3 src/make-transparent.py`: an edge flood fill turns the outer white background transparent, while white inside the sprite (eyes, highlights) stays white. Both the 2D page and the 3D world use these.
- `node src/build-html.js` rebuilds `digimon-raiser.html` with the sprites embedded. Copy it to `index.html` for GitHub Pages.


## 3D Digital World (world/)
Live at `world/` (https://razakworkemail.github.io/digimon-raiser/world/). It is a single self-contained file, `world/index.html`, built from `world-src/`. The terrain, castle, villages, trees, sky and dragons come from RG's medieval Three.js world.

- **Edit** the modules in `world-src/js/`. The Digimon parts are in `world-src/js/digi/`: `game.js` (partner, HUD, care, battles, save), `wild.js` (wild Digimon), `dialogue.js` (Yggdrasil, Royal Knight and partner lines) and `billboards.js` (sprites).
- **Build:** `cd world-src && npm install && node tools/build.mjs`. This writes `world/index.html` with Three.js, `engine.js`, `rules.json`, the sprites and Yggdrasil's image all inlined.
- **Check:** `node tools/smoke.mjs` runs a quick Node test with a fake page (no browser or WebGL needed).
- The game logic is the same `engine.js` and `rules.json` as the 2D page. The save is kept separately in localStorage (`digimon-world-save-v1`).
- Wild battle strength per stage is `battle.opponentBaseByStage` in `rules.json`. Wild Digimon at the dragon peaks fight at 1.5x.
- Royal Knights are drawn placeholder figures, not official art.

## Credits
- Digimon sprites © Bandai, sourced via humulos.com. This is a fan project, not for commercial use.
- Yggdrasil image supplied by RG.
- Three.js (MIT). The world base is RG's own medieval world project.
